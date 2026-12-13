"""Backend form layout and bounded, text-only section templates."""
from copy import deepcopy
import re
from django.core.exceptions import ValidationError

TOKEN = re.compile(r'{{\s*([a-z][a-z0-9_]*)\s*}}')


def default_layout(_unused=None):
    # A new base starts neutral; administrators add fields and text explicitly.
    return {'financial_title': 'شرایط مالی', 'sections': []}


def validate_layout(layout):
    if not isinstance(layout, dict) or not {'financial_title','sections'} <= set(layout) or set(layout)-{'financial_title','sections','document','shared_articles'}:
        raise ValidationError({'rules':'ساختار فرم قرارداد معتبر نیست.'})
    if not isinstance(layout['financial_title'], str) or not 1 <= len(layout['financial_title']) <= 100:
        raise ValidationError({'rules':'عنوان مالی معتبر نیست.'})
    shared = layout.get('shared_articles')
    if shared is not None:
        from .contract_rich_text import validate_contract_document, document_text
        if not isinstance(shared, dict) or set(shared) != {'parties', 'subject', 'financial'}:
            raise ValidationError({'rules':'سه ماده مشترک قرارداد معتبر نیستند.'})
        for article in shared.values():
            if not isinstance(article, dict) or set(article)-{'title','body','body_document'} or not {'title','body'} <= set(article):
                raise ValidationError({'rules':'عنوان و توضیح ماده مشترک معتبر نیست.'})
            if not isinstance(article['title'], str) or not 1 <= len(article['title'].strip()) <= 100 or not isinstance(article['body'], str) or len(article['body']) > 20000:
                raise ValidationError({'rules':'عنوان یا توضیح ماده مشترک معتبر نیست.'})
            doc = validate_contract_document(article.get('body_document', {}))
            if doc and document_text(doc) != article['body']:
                raise ValidationError({'rules':'متن توضیح با محتوای ادیتور یکسان نیست.'})
    document = layout.get('document')
    if document is not None:
        if not isinstance(document,dict) or (not {'title','party_title','witness_statement','source_sha256'} <= set(document) or set(document)-{'title','party_title','witness_statement','source_sha256','expert_title','witness_count'}) or any(not isinstance(document[key],str) or len(document[key])>2000 for key in document):
            raise ValidationError({'rules':'عنوان و گواهی قالب چاپ معتبر نیست.'})
    if document and document.get('witness_count','2') not in ('1','2','3','4','5','6'):
        raise ValidationError({'rules':'تعداد جایگاه گواهان معتبر نیست.'})
    if document and any(not document[key].strip() for key in ('title','party_title')):
        raise ValidationError({'rules':'عنوان قرارداد و طرفین خالی نباشد.'})
    sections = layout['sections']
    if not isinstance(sections, list) or not 0 <= len(sections) <= 32:
        raise ValidationError({'rules':'تعداد بخش‌های قرارداد معتبر نیست.'})
    if shared is not None:
        placed = {item.get('placement'): item for item in sections if isinstance(item, dict) and item.get('placement')}
        if not document or not isinstance(sections[0], dict) or sections[0].get('placement') != 'subject' or set(placed) != {'subject','financial'}:
            raise ValidationError({'rules':'موضوع و بخش مالی مشترک قرارداد باید مشخص باشند.'})
        if document['party_title'] != shared['parties']['title'] or layout['financial_title'] != shared['financial']['title'] or any(placed[key]['title'] != shared[key]['title'] for key in ('subject','financial')):
            raise ValidationError({'rules':'عنوان ماده مشترک با عنوان فرم یکسان نیست.'})
    seen, fields_seen, placements = set(), set(), set()
    reserved = {'info','parties','subject','financial','general','documents','review','property','amenities','transaction','dates','witnesses'}
    for section in sections:
        if not isinstance(section, dict) or set(section) - {'key','title','fields','template','placement','template_document'} or not {'key','title','fields','template'} <= section.keys():
            raise ValidationError({'rules':'تعریف بخش قرارداد معتبر نیست.'})
        key = section['key']
        if not isinstance(key,str) or not re.fullmatch(r'[a-z][a-z0-9_]{0,49}',key) or key in seen or key in reserved:
            raise ValidationError({'rules':'شناسه بخش قرارداد نامعتبر یا تکراری است.'})
        seen.add(key)
        if document and section.get('placement'):
            if section['placement'] in placements:
                raise ValidationError({'rules':'محل نمایش بخش تکراری است.'})
            placements.add(section['placement'])
        if section.get('placement') not in (None,'subject','financial'):
            raise ValidationError({'rules':'محل نمایش بخش معتبر نیست.'})
        if not isinstance(section['title'],str) or not 1 <= len(section['title']) <= 100 or not isinstance(section['fields'],list) or len(section['fields']) > 40:
            raise ValidationError({'rules':'عنوان یا فیلدهای بخش قرارداد معتبر نیست.'})
        for item in section['fields']:
            if not isinstance(item,dict) or not {'key','label','type'} <= item.keys():
                raise ValidationError({'rules':'تعریف فیلد قرارداد معتبر نیست.'})
            if 'value_source' in item:
                from .sale_source_contract import SOURCE_BINDINGS
                if not isinstance(item['value_source'],str) or item['value_source'] not in SOURCE_BINDINGS:
                    raise ValidationError({'rules':'منبع اطلاعات فیلد معتبر نیست.'})
            field_key = item['key']
            if not isinstance(field_key,str) or not re.fullmatch(r'[a-z][a-z0-9_]{0,49}',field_key) or field_key in fields_seen:
                raise ValidationError({'rules':'شناسه فیلد قرارداد نامعتبر یا تکراری است.'})
            fields_seen.add(field_key)
            if 'required' in item and not isinstance(item['required'],bool):
                raise ValidationError({'rules':'وضعیت الزامی فیلد باید درست یا نادرست باشد.'})
            if item['type'] not in ('text','textarea','date','integer','decimal','postal','select') or not isinstance(item['label'],str) or not 1 <= len(item['label']) <= 200:
                raise ValidationError({'rules':'نوع یا عنوان فیلد قرارداد معتبر نیست.'})
            if item['type'] == 'select':
                options = item.get('options')
                if not isinstance(options,dict) or not 1 <= len(options) <= 100 or any(not isinstance(k,str) or not k or len(k)>200 or not isinstance(v,str) or not v or len(v)>200 for k,v in options.items()):
                    raise ValidationError({'rules':'فهرست گزینه‌های انتخابی معتبر نیست.'})
            for bound in ('min','max'):
                if bound in item and (not isinstance(item[bound],(int,float)) or isinstance(item[bound],bool)):
                    raise ValidationError({'rules':'بازه عددی فیلد معتبر نیست.'})
        validate_template(section['template'], section)
        if 'template_document' in section:
            from .contract_rich_text import validate_contract_document, document_text
            doc = validate_contract_document(section['template_document'])
            if doc and document_text(doc) != section['template']:
                raise ValidationError({'rules':'متن بخش با محتوای ادیتور یکسان نیست.'})
    return deepcopy(layout)


def layout_for_version(version):
    config = getattr(version, 'contract_configuration', None)
    return validate_layout(config.layout if config else (version.rules or {}).get('contract_layout') or default_layout())


def validate_template(text, section):
    if not isinstance(text,str) or len(text) > 20000:
        raise ValidationError({'section_templates':'متن بخش حداکثر ۲۰ هزار نویسه باشد.'})
    keys = {item['key'] for item in section['fields']} | {'company_name','company_city','company_guild_id'}
    if any(token not in keys for token in TOKEN.findall(text)) or '{{' in TOKEN.sub('',text) or '}}' in TOKEN.sub('',text):
        raise ValidationError({'section_templates':'جای‌خالی متن باید از فیلدهای همان بخش باشد.'})
    return text


def validate_section_templates(_unused, templates, layout=None):
    if not isinstance(templates,dict):
        raise ValidationError({'section_templates':'ساختار متن بخش‌ها معتبر نیست.'})
    sections = {item['key']:item for item in (layout or default_layout())['sections']}
    if set(templates)-set(sections):
        raise ValidationError({'section_templates':'متن برای بخش ناشناخته ثبت شده است.'})
    return {key:validate_template(text,sections[key]) for key,text in templates.items()}


def render_section(section, details):
    fields = {item['key']:item for item in section['fields']}
    def replace(match):
        if match[1] in ('company_name','company_city','company_guild_id'):
            from .company_contract_text import resolve_company_name
            return resolve_company_name(match[0])
        item = fields[match[1]]
        value = details.get(match[1], '')
        if value in ('',None):
            return '[' + item['label'] + ': ثبت نشده]'
        if item.get("type") == "select":
            return item.get("options", {}).get(str(value), str(value))
        if item.get("unit") == "تومان":
            return f"{value} تومان"
        return str(value)
    return TOKEN.sub(replace, section['template'])
