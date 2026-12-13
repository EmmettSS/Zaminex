"""Versioned role budgets. A role's budget never depends on its member count."""
from apps.accounts.names import staff_display_name
from decimal import Decimal, InvalidOperation, ROUND_DOWN

from django.core.exceptions import PermissionDenied, ValidationError
from apps.accounts.models import Role, User, UserRole, group_name_for_role
from apps.accounts.permissions import user_is_general_manager


def role_options():
    roles = {item.code: item.name for item in Role.objects.all()}
    for code, label in UserRole.choices:
        roles.setdefault(code, label)
    return [{'code': code, 'name': label} for code, label in roles.items()]


def validate_role_rules(parameters):
    rules = parameters.get('role_shares', [])
    if not isinstance(rules, list) or len(rules) > 100:
        raise ValidationError({'parameters': 'سهم نقش‌ها باید فهرستی با حداکثر ۱۰۰ مورد باشد.'})
    if not rules:
        return []
    valid_roles = {item['code'] for item in role_options()}
    seen, result = set(), []
    for rule in rules:
        if not isinstance(rule, dict) or rule.get('role') not in valid_roles:
            raise ValidationError({'parameters': 'نقش ذی‌نفع معتبر نیست.'})
        role = rule['role']
        if role in seen:
            raise ValidationError({'parameters': 'هر نقش فقط یک سهم جمعی در سیاست دارد.'})
        seen.add(role)
        try:
            percent = Decimal(str(rule.get('percent', '')))
        except (InvalidOperation, ValueError, TypeError):
            raise ValidationError({'parameters': 'درصد سهم نقش معتبر نیست.'})
        if not percent.is_finite() or percent <= 0 or percent > 100 or percent.as_tuple().exponent < -2:
            raise ValidationError({'parameters': 'درصد هر نقش باید بیشتر از صفر، حداکثر ۱۰۰ و با حداکثر دو رقم اعشار باشد.'})
        result.append({'role': role, 'percent': str(percent)})
    if sum((Decimal(item['percent']) for item in result), Decimal('0')) > 100:
        raise ValidationError({'parameters': 'جمع سهم نقش‌ها نمی‌تواند بیشتر از ۱۰۰ درصد باشد.'})
    return result


def beneficiary_options(user):
    users = User.objects.filter(is_active=True).prefetch_related('groups').order_by('first_name', 'last_name', 'pk')
    if not user_is_general_manager(user) and user.role != UserRole.FINANCE:
        from . import scope_team_ids
        users = users.filter(pk__in=scope_team_ids(user))
    return [
        {'id': member.pk, 'name': staff_display_name(member),
         'roles': [group.name for group in member.groups.all()] + ([member.role] if member.role else [])}
        for member in users
    ]


def role_budgets(parameters, beneficiaries, amount, user):
    from ..models import CommissionShare
    rules = validate_role_rules(parameters)
    if not isinstance(beneficiaries, list) or len(beneficiaries) > 500:
        raise ValidationError({'beneficiaries': 'فهرست ذی‌نفع‌ها معتبر نیست.'})
    rule_codes = {rule['role'] for rule in rules}
    members = {item['id']: item for item in beneficiary_options(user)}
    selected = {role: [] for role in rule_codes}
    seen = set()
    for item in beneficiaries:
        if not isinstance(item, dict) or item.get('role') not in rule_codes:
            raise ValidationError({'beneficiaries': 'نقش انتخابی در سیاست این مطالبه تعریف نشده است.'})
        member = members.get(item.get('user'))
        if member is None:
            raise PermissionDenied('ذی‌نفع باید کاربر فعال در حوزه مجاز شما باشد.')
        role = item['role']
        if role not in member['roles'] and group_name_for_role(role) not in member['roles']:
            raise ValidationError({'beneficiaries': 'نقش فرد انتخاب‌شده با نقش سهم یکسان نیست.'})
        key = (role, member['id'])
        if key in seen:
            raise ValidationError({'beneficiaries': 'یک فرد را در سهم یک نقش دوبار انتخاب نکنید.'})
        seen.add(key)
        selected[role].append({'id': member['id'], 'name': member['name']})
    labels = {item['code']: item['name'] for item in role_options()}
    pools, snapshots = [], []
    for rule in rules:
        role = rule['role']
        pools.append({
            'beneficiary_type': CommissionShare.BeneficiaryType.ROLE,
            'beneficiary_role': role, 'share_percent': Decimal(rule['percent']),
            'amount': (amount * Decimal(rule['percent']) / 100).quantize(Decimal('1'), rounding=ROUND_DOWN),
        })
        snapshots.append({'role': role, 'name': labels.get(role, role), 'members': selected[role]})
    return pools, snapshots


def validate_policy_shares_and_limits(parameters):
    if not isinstance(parameters, dict):
        raise ValidationError({"parameters": "پارامترهای سیاست معتبر نیست."})
    validate_role_rules(parameters)
    limits = {}
    for key in ("min_amount", "max_amount"):
        if parameters.get(key) not in (None, ""):
            try:
                value = Decimal(str(parameters[key]))
            except (InvalidOperation, ValueError, TypeError):
                raise ValidationError({"parameters": "کف و سقف مبلغ باید عدد معتبر باشند."})
            if not value.is_finite() or value <= 0:
                raise ValidationError({"parameters": "کف و سقف مبلغ باید مثبت و متناهی باشند."})
            limits[key] = value
    if "min_amount" in limits and "max_amount" in limits and limits["min_amount"] > limits["max_amount"]:
        raise ValidationError({"parameters": "کف مبلغ نمی‌تواند از سقف مبلغ بیشتر باشد."})


def allocate_debtors(debtors, parties, amount, *, mode="shared_total"):
    """Allocate whole tomans with deterministic remainders and retain every role origin."""
    def fail():
        raise ValidationError({'commission': 'درصد و اشخاص بدهکار کمیسیون باید کامل و مجموع سهم‌ها صد درصد باشد.'})

    def percent(raw):
        try:
            value = Decimal(str(raw))
        except (InvalidOperation, ValueError, TypeError):
            fail()
        if not value.is_finite() or value <= 0 or value > 100 or value.as_tuple().exponent < -2:
            fail()
        return value

    def split(total, weights):
        exact = [total * weight / sum(weights) for weight in weights]
        parts = [value.quantize(Decimal('1'), rounding=ROUND_DOWN) for value in exact]
        remaining = int(total - sum(parts))
        order = sorted(range(len(parts)), key=lambda i: (-(exact[i] - parts[i]), i))
        for index in order[:remaining]:
            parts[index] += 1
        return parts

    if not amount.is_finite() or amount <= 0 or amount != amount.to_integral_value() or amount > Decimal('999999999999999999'):
        fail()
    if not isinstance(debtors, list) or not debtors or not isinstance(parties, list):
        fail()
    if mode not in {"shared_total", "per_role"}:
        fail()
    roles, weights = set(), []
    for rule in debtors:
        if not isinstance(rule, dict) or rule.get('role') in roles or not isinstance(rule.get('role'), str) or rule.get('split') not in ({'equal', 'full', 'explicit'} if mode == 'per_role' else {'equal', 'explicit'}):
            fail()
        roles.add(rule['role'])
        if mode == 'per_role' and 'percent' in rule:
            fail()
        weights.append(percent(rule.get('percent')) if mode == 'shared_total' else Decimal(1))
    if mode == 'shared_total' and sum(weights) != 100:
        fail()
    assignments = set()
    for row in parties:
        if not isinstance(row, dict) or type(row.get('contact')) is not int or type(row.get('id')) is not int:
            fail()
        identity = (row['contact'], row.get('role'))
        if identity in assignments:
            fail()
        assignments.add(identity)
    result = {}
    for rule, role_amount in zip(debtors, split(amount, weights) if mode == "shared_total" else [amount] * len(debtors)):
        members = sorted((p for p in parties if p.get('role') == rule['role']), key=lambda p: (p['contact'], p['id']))
        if not members:
            fail()
        member_weights = [percent(p.get('percent')) for p in members] if rule['split'] == 'explicit' else [Decimal(1)] * len(members)
        if rule['split'] == 'explicit' and sum(member_weights) != 100:
            fail()
        for member, member_amount in zip(members, [role_amount] * len(members) if rule["split"] == "full" else split(role_amount, member_weights)):
            row = result.setdefault(member['contact'], {'contact': member['contact'], 'amount': Decimal(0), 'sources': []})
            row['amount'] += member_amount
            row['sources'].append({'role': rule['role'], 'party': member['id'], 'role_percent': str(rule['percent']) if mode == 'shared_total' else None,
                                   'allocation_mode': mode, 'split': rule['split'],
                                   'member_percent': str(member.get('percent')) if rule['split'] == 'explicit' else None,
                                   'amount': str(member_amount)})
    if any(row['amount'] > Decimal('999999999999999999') for row in result.values()):
        fail()
    return [{**row, 'amount': str(row['amount'])} for _, row in sorted(result.items())]
