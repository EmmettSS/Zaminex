"""The same active range covers both transaction and geography for registrations."""
from django.core.exceptions import ValidationError
from apps.accounts.models import SalesRange
from apps.accounts.permissions import user_is_general_manager
from apps.accounts.scope_memberships import active_memberships
from apps.basics.models import District


def registration_options(user):
    restricted = not user_is_general_manager(user)
    ranges = SalesRange.objects.filter(is_active=True)
    if restricted:
        ranges = ranges.filter(pk__in=active_memberships().filter(user=user, user__is_active=True).values('sales_range_id'))
    eligible_districts = dict(District.objects.filter(is_active=True, city__is_active=True, city__province__is_active=True).values_list('pk', 'city_id'))
    rows = []
    for scope in ranges.prefetch_related('deal_types', 'districts', 'cities').order_by('pk'):
        cities = {city.pk for city in scope.cities.all() if city.is_active}
        explicit = {district.pk for district in scope.districts.all() if district.is_active}
        districts = [pk for pk, city_id in eligible_districts.items() if pk in explicit or city_id in cities]
        rows.append({'id': scope.pk, 'name': scope.name, 'is_active': True,
            'deal_type_ids': [deal.pk for deal in scope.deal_types.all() if deal.is_active],
            'district_ids': sorted(districts)})
    return {'restricted': restricted, 'ranges': rows}


def require_registration_coverage(user, deal_type_id, district_ids, *, _options=None):
    options = registration_options(user) if _options is None else _options
    if not options['restricted']:
        return
    if not district_ids:
        raise ValidationError({'districts': 'حداقل یک محله از رنج‌های خود را انتخاب کنید.'})
    covered = set()
    for scope in options['ranges']:
        if int(deal_type_id) in scope['deal_type_ids']:
            covered.update(scope['district_ids'])
    if not set(map(int, district_ids)) <= covered:
        raise ValidationError({'districts': 'نوع معامله و هر محله باید با هم در یکی از رنج‌های فعال شما پوشش داشته باشند.'})


def require_registration_district(user, district_id):
    options = registration_options(user)
    if options['restricted'] and (district_id is None or not any(int(district_id) in scope['district_ids'] for scope in options['ranges'])):
        raise ValidationError({'district': 'محله ملک باید در پوشش یکی از رنج‌های فعال شما باشد.'})
