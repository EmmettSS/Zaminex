"""Keep company identity dynamic in contract prose, including legacy source text."""
import re
from difflib import SequenceMatcher

COMPANY_TOKEN = '{{company_name}}'
LEGACY_COMPANY_PATTERN = re.compile(r'(?:هلدینگ\s+)?گروه[\s\u200c]+سرمایه[\s\u200c]+گذاری[\s\u200c]+کلان[\s\u200c]+عمارت[\s\u200c]+فردا')


def map_text(value, transform):
    if isinstance(value, str):
        return transform(value)
    if isinstance(value, list):
        return [map_text(item, transform) for item in value]
    if isinstance(value, dict):
        result = {key: map_text(item, transform) for key, item in value.items()}
        if result.get('type') in ('paragraph', 'heading'):
            leaves = []
            def collect(node):
                if isinstance(node, dict):
                    if node.get('type') == 'text' and isinstance(node.get('text'), str):
                        leaves.append(node)
                    for child in node.get('content', []):
                        collect(child)
            collect(result)
            joined = ''.join(node['text'] for node in leaves)
            changed = transform(joined)
            if joined != changed:
                # Apply replacements across adjacent formatting runs without discarding marks.
                spans, offset = [], 0
                for node in leaves:
                    spans.append((node, offset, offset + len(node['text'])))
                    offset += len(node['text'])
                edits = SequenceMatcher(a=joined, b=changed, autojunk=False).get_opcodes()
                for tag, start, end, new_start, new_end in reversed(edits):
                    if tag == 'equal':
                        continue
                    touched = [(node, left, right) for node, left, right in spans if left < end and right > start]
                    if not touched and tag == 'insert':
                        touched = [(node, left, right) for node, left, right in spans if left <= start <= right][:1]
                    for index, (node, left, right) in enumerate(touched):
                        local_start, local_end = max(0, start-left), min(right-left, end-left)
                        node['text'] = node['text'][:local_start] + (changed[new_start:new_end] if index == 0 else '') + node['text'][local_end:]
        return result
    return value


def company_name():
    from apps.common.models import CompanySettings
    return CompanySettings.get_solo().company_name.strip()


def bind_company_name(value, current_name=None):
    def bind(text):
        text = LEGACY_COMPANY_PATTERN.sub(COMPANY_TOKEN, text)
        if current_name and current_name != COMPANY_TOKEN:
            text = text.replace(current_name, COMPANY_TOKEN)
        return text
    return map_text(value, bind)


def resolve_company_name(value, name=None):
    value = bind_company_name(value)
    # Ordinary schemas without a company reference need no settings query.
    def text_content(item):
        if isinstance(item, str):
            return item
        if isinstance(item, list):
            return ''.join(text_content(child) for child in item)
        if isinstance(item, dict):
            return ''.join(text_content(child) for key, child in item.items() if key not in ('type', 'marks', 'attrs'))
        return ''
    tokens = {'company_name': COMPANY_TOKEN, 'company_city':'{{company_city}}', 'company_guild_id':'{{company_guild_id}}'}
    content = text_content(value)
    if not any(token in content for token in tokens.values()):
        return value
    name = company_name() if name is None else name
    values = {'company_name': name or 'نام شرکت ثبت نشده'}
    if tokens['company_city'] in content or tokens['company_guild_id'] in content:
        from apps.common.models import CompanySettings
        company = CompanySettings.get_solo()
        values.update(company_city=company.city or 'شهر ثبت نشده', company_guild_id=company.guild_id or 'شناسه صنفی ثبت نشده')
    def replace(text):
        for key, resolved in values.items():
            text = text.replace(tokens[key], resolved)
        return text
    return map_text(value, replace)
