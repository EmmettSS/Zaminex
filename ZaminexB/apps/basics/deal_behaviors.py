"""Validated, versioned commercial policy. Titles and database IDs never imply behavior."""
from copy import deepcopy
from decimal import Decimal, InvalidOperation
from django.core.exceptions import ValidationError

STAGES = {'negotiation': 0, 'contract': 1, 'signature': 2, 'finalize': 3}
FINANCIAL_TARGETS = {'sale_price', 'deposit', 'monthly_rent', 'down_payment', 'owner_share', 'commission_base'}


def invalid(message):
    raise ValidationError({'policy': message})


def validate_behavior(payload, *, terms_schema=None, check_roles=False):
    if not isinstance(payload, dict):
        invalid('ساختار تنظیم رفتار معتبر نیست.')
    policy = deepcopy(payload)
    roles = policy.get('roles')
    if not isinstance(roles, list) or not 1 <= len(roles) <= 100:
        invalid('بین یک تا صد نقش برای طرفین انتخاب کنید.')
    seen = set()
    for role in roles:
        if not isinstance(role, dict) or not isinstance(role.get('code'), str) or not role['code'] or role['code'] in seen:
            invalid('نقش نامعتبر یا تکراری است.')
        seen.add(role['code'])
        if not isinstance(role.get('label'), str) or not role['label'].strip():
            invalid('عنوان نقش الزامی است.')
        if role.get('group') not in {'supplier', 'applicant', 'independent'} or role.get('source') not in {'owners', 'inquiry', 'manual'}:
            invalid('گروه یا منبع پیشنهاد نقش معتبر نیست.')
        low, high = role.get('minimum', 0), role.get('maximum')
        if type(low) is not int or not 0 <= low <= 100 or high is not None and (type(high) is not int or not low <= high <= 100):
            invalid('حداقل و حداکثر هر نقش باید بین صفر و صد باشد.')
        if role.get('required_at', 'signature') not in {'negotiation', 'contract', 'signature'} or not isinstance(role.get('signature', True), bool):
            invalid('مرحله الزام یا نیاز به امضا معتبر نیست.')
        role.setdefault('minimum', 0)
        role.setdefault('maximum', None)
        role.setdefault('required_at', 'signature')
        role.setdefault('signature', True)
        role.setdefault('locked', role['source'] == 'owners')
        role.setdefault('allow_multiple_groups', False)
        role.setdefault('required_fields', [])
        if type(role['locked']) is not bool or type(role['allow_multiple_groups']) is not bool:
            invalid('قفل اتصال و اجازه چند گروه باید بله یا خیر باشند.')
        if not isinstance(role['required_fields'], list) or any(not isinstance(key, str) for key in role['required_fields']):
            invalid('فهرست مدارک و مشخصات نقش معتبر نیست.')
    if sum(role['minimum'] for role in roles) > 100:
        invalid('مجموع حداقل نقش‌ها از سقف صد انتساب بیشتر است.')
    if check_roles:
        from .models import DealPartyRole
        available = {r.code: r for r in DealPartyRole.objects.filter(code__in=seen, is_active=True)}
        if set(available) != seen:
            invalid('یکی از نقش‌ها غیرفعال یا نامعتبر است.')
        for role in roles:
            role['label'] = available[role['code']].display_name
    ownership = policy.setdefault('ownership', {'enabled': False, 'from_roles': [], 'to_roles': [], 'require_positive': True})
    if not isinstance(ownership, dict) or type(ownership.get('enabled')) is not bool:
        invalid('تنظیم انتقال مالکیت معتبر نیست.')
    for key in ('from_roles', 'to_roles'):
        ownership.setdefault(key, [])
        if not isinstance(ownership.get(key, []), list) or any(not isinstance(v, str) for v in ownership.get(key, [])) or len(set(ownership.get(key, []))) != len(ownership.get(key, [])) or not set(ownership.get(key, [])) <= seen:
            invalid('نقش انتقال‌دهنده یا گیرنده معتبر نیست.')
    if ownership['enabled'] and (not ownership.get('from_roles') or not ownership.get('to_roles')):
        invalid('برای انتقال، نقش انتقال‌دهنده و گیرنده انتخاب کنید.')
    ownership.setdefault('require_positive', True)
    if type(ownership['require_positive']) is not bool:
        invalid('الزام سهم مثبت معتبر نیست.')
    positive = ownership.setdefault('positive_roles', list(ownership.get('to_roles', [])) if ownership['require_positive'] else [])
    if not isinstance(positive, list) or any(not isinstance(v, str) for v in positive) or not set(positive) <= set(ownership.get('to_roles', [])):
        invalid('نقش‌های گیرنده نیازمند سهم مثبت معتبر نیستند.')
    if policy.setdefault('supply', 'keep') not in {'keep', 'stop_linked', 'stop_all', 'end_period'}:
        invalid('اثر عرضه معتبر نیست.')
    if ownership['enabled']:
        policy['supply'] = 'end_period'
    if policy.setdefault('parallel', 'keep') not in {'keep', 'same_behavior', 'incompatible'} or policy.setdefault('inquiry', 'keep') not in {'keep', 'complete'}:
        invalid('اثر مذاکره موازی یا متقاضی معتبر نیست.')
    if not isinstance(policy.setdefault('conflict_groups', []), list) or any(not isinstance(v, str) or not v.strip() for v in policy['conflict_groups']):
        invalid('گروه‌های تعارض معتبر نیستند.')
    mapping = policy.setdefault('financial_mapping', {})
    if not isinstance(mapping, dict) or not set(mapping) <= FINANCIAL_TARGETS or any(not isinstance(v, str) for v in mapping.values()) or len(set(value for key, value in mapping.items() if key != 'commission_base')) != len([key for key in mapping if key != 'commission_base']):
        invalid('نگاشت مالی تکراری یا نامعتبر است.')
    duration = policy.setdefault('duration', {})
    if not isinstance(duration, dict) or set(duration) - {'start', 'end'} or any(not isinstance(v, str) for v in duration.values()):
        invalid('نگاشت مدت معتبر نیست.')
    if terms_schema is not None:
        fields = {f['key']: f for f in terms_schema.get('fields', [])}
        for target, key in mapping.items():
            field = fields.get(key)
            unit = 'درصد' if target == 'owner_share' else 'تومان'
            if not field or field.get('type') not in {'integer', 'decimal'} or field.get('unit') != unit:
                invalid('نگاشت مالی باید به فیلد عددی با واحد سازگار وصل باشد.')
        duration = policy.setdefault('duration', {})
        if not isinstance(duration, dict) or set(duration) - {'start', 'end'} or any(key not in fields or fields[key]['type'] != 'date' for key in duration.values()):
            invalid('تاریخ شروع و پایان باید به فیلد تاریخ وصل باشند.')
    commission = policy.setdefault('commission', {'enabled': False, 'debtors': []})
    validate_commission_config(commission, seen)
    if check_roles:
        from .models import Attribute
        keys = set(mapping.values()) | set(policy.get('duration', {}).values())
        definitions = Attribute.objects.filter(name__in=keys, entity='deal_term', is_active=True)
        validate_behavior(policy, terms_schema={'fields': [{'key': f.name, 'type': f.data_type, 'unit': f.unit} for f in definitions]})
        if commission['enabled']:
            from apps.crm.models import CommissionPolicyVersion
            if not CommissionPolicyVersion.objects.filter(pk=commission['policy_version'], status='PUBLISHED').exists():
                invalid('سیاست کمیسیون انتخاب‌شده منتشر نشده است.')
    return policy


def policy_for_version(version):
    if version is None or not getattr(version, 'behavior_snapshot', None):
        raise ValidationError({'deal_type_version': 'نسخه دارای تنظیم رفتار معتبر انتخاب نشده است.'})
    return validate_behavior(version.behavior_snapshot, terms_schema=version.terms_schema if getattr(version, 'status', 'PUBLISHED') == 'PUBLISHED' and hasattr(version, 'terms_schema') else None)


def validate_party_counts(policy, parties, stage):
    policy = validate_behavior(policy)
    rows = list(parties)
    if len(rows) > 100:
        invalid('حداکثر صد انتساب نقش مجاز است.')
    roles = {r['code']: r for r in policy['roles']}
    for row in rows:
        if row['role'] not in roles:
            invalid('نقش طرف خارج از نسخه معامله است.')
    for role in roles.values():
        contacts = {row['contact'] for row in rows if row['role'] == role['code']}
        if role['maximum'] is not None and len(contacts) > role['maximum'] or STAGES[stage] >= STAGES[role['required_at']] and len(contacts) < role['minimum']:
            invalid(f"تعداد مخاطبان نقش «{role['label']}» با حداقل/حداکثر تنظیم‌شده سازگار نیست.")
    for contact in {row['contact'] for row in rows}:
        assigned = [roles[row['role']] for row in rows if row['contact'] == contact]
        groups = {r['group'] for r in assigned}
        if STAGES[stage] >= STAGES['contract'] and {'supplier', 'applicant'} <= groups and not all(r.get('allow_multiple_groups') for r in assigned):
            if not policy['ownership']['enabled']:
                invalid('یک مخاطب نمی‌تواند هم‌زمان در دو گروه متضاد باشد.')
    return True


def mapped_terms(version, terms):
    return {target: terms.get(key) for target, key in policy_for_version(version)['financial_mapping'].items()}


def conflicts(left, right):
    return bool(set(left.get('conflict_groups', [])) & set(right.get('conflict_groups', [])))


def validate_commission_config(config, role_codes, *, check_policy=False):
    if not isinstance(config, dict) or type(config.get('enabled')) is not bool or not isinstance(config.get('debtors', []), list):
        invalid('تنظیم کمیسیون معتبر نیست.')
    if not config['enabled']:
        return config
    mode = config.get('allocation_mode', 'shared_total')
    if mode not in {'shared_total', 'per_role'}:
        invalid('روش تخصیص کمیسیون معتبر نیست.')
    if type(config.get('policy_version')) is not int or type(config.get('due_days', 30)) is not int or not 0 <= config.get('due_days', 30) <= 3650:
        invalid('سیاست منتشرشده و مهلت پرداخت کمیسیون را تعیین کنید.')
    debtors = config.get('debtors', [])
    try:
        if not debtors or len({d['role'] for d in debtors}) != len(debtors) or any(d['role'] not in role_codes or d.get('split') not in ({'equal', 'full', 'explicit'} if mode == 'per_role' else {'equal', 'explicit'}) for d in debtors):
            invalid('نقش پرداخت‌کننده و روش تقسیم معتبر انتخاب کنید.')
        if mode == 'per_role':
            if any('percent' in d for d in debtors):
                invalid('نرخ پرداخت هر نقش از سیاست می‌آید؛ درصد جدا وارد نکنید.')
        elif any(not Decimal(str(d['percent'])).is_finite() or not 0 < Decimal(str(d['percent'])) <= 100 for d in debtors) or sum(Decimal(str(d['percent'])) for d in debtors) != 100:
            invalid('سهم بدهکاران کمیسیون باید معتبر و مجموع آن صد درصد باشد.')
    except (KeyError, TypeError, InvalidOperation):
        invalid('تقسیم بدهی کمیسیون معتبر نیست.')
    if check_policy:
        from apps.crm.models import CommissionPolicyVersion
        if not CommissionPolicyVersion.objects.filter(pk=config['policy_version'], status='PUBLISHED').exists():
            invalid('سیاست کمیسیون انتخاب‌شده منتشر نشده است.')
    return config


def commission_for_version(version):
    """Read live base configuration before signing; legacy snapshots remain the fallback."""
    from .models import DealBehavior
    policy = policy_for_version(version)
    revision_id = getattr(version, 'behavior_revision_id', None)
    base = DealBehavior.objects.filter(revisions__pk=revision_id).first() if revision_id else None
    config = deepcopy(base.commission_config if base and base.commission_config is not None else policy['commission'])
    return validate_commission_config(config, {r['code'] for r in policy['roles']})
