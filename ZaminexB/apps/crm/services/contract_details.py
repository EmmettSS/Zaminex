"""Backend-owned contract form, separate from published listing/financial schemas."""
from copy import deepcopy
from datetime import date
from decimal import Decimal, InvalidOperation
import re
from django.core.exceptions import ValidationError


def field(key, label, kind='text', **kwargs):
    return {'key': key, 'label': label, 'type': kind, **kwargs}


PROPERTY = [
    field('property_type','نوع ملک'), field('usage','کاربری'),
    field('area','مساحت بنا (متر مربع)','decimal'), field('land_area','مساحت عرصه (متر مربع)','decimal'),
    field('address','نشانی کامل','textarea'), field('postal_code','کدپستی','postal'),
    field('floor','طبقه','integer', min=-20), field('unit','شماره واحد'),
    field('rooms','تعداد اتاق','integer'), field('built_year','سال ساخت','integer'),
    field('ownership_share','سهم مورد قرارداد / دانگ'), field('title_type','نوع سند','select',options={value:value for value in ['عادی','تک برگ','دفترچه‌ای','دستدارمی']}),
    field('title_number','شماره / شناسه سند'), field('title_unique','شماره یکتای سند'), field('title_series','سری سند'), field('title_year','سال سند','integer',min=1200,max=1600), field('registry_area','حوزه ثبتی'), field('legal_status','وضعیت رهن، بازداشت و حقوق اشخاص ثالث','textarea'),
]
AMENITIES = [
    field('parking','شماره، طبقه و وضعیت پارکینگ','textarea'),
    field('storage','شماره و مساحت انباری','textarea'),
    field('utilities','انشعابات و شماره کنتورها','textarea'),
    field('equipment','تجهیزات و اقلام مورد تحویل','textarea'),
    field('shared_rights','مشاعات و حقوق استفاده / ارتفاق','textarea'),
]
SALE = [field('handover_conditions','شرایط تحویل','textarea'),field('transfer_costs','مسئول هزینه‌های انتقال و تسویه بدهی‌ها','textarea'),field('guarantees','تضمین‌ها و خسارت تأخیر','textarea')]
RENT = [field('rent_start','شروع اجاره','date'),field('rent_end','پایان اجاره','date'),field('rent_due_day','روز سررسید ماهانه','integer',min=1,max=31),field('payment_account','حساب دریافت اجاره / صاحب حساب'),field('deposit_return','موعد و شرایط استرداد ودیعه','textarea'),field('permitted_use','نوع استفاده و تعداد ساکنان'),field('repairs_charges','مسئول تعمیرات، شارژ و قبوض','textarea'),field('subletting','شرایط واگذاری به غیر','textarea'),field('evacuation','شرایط تخلیه و خسارت تأخیر','textarea')]
PRESALE = [field('project_name','نام و نشانی پروژه'),field('permit','شماره، تاریخ و مرجع پروانه'),field('future_unit','بلوک، طبقه، واحد و مساحت واحد آینده'),field('project_dimensions','تعداد طبقات، واحدها و زیربنای پروژه'),field('technical_specs','مشخصات فنی، مصالح و تأسیسات','textarea'),field('progress_payments','مراحل ساخت و ارتباط آن با اقساط','textarea'),field('area_adjustment','نحوه تسویه اختلاف مساحت و تغییر مشخصات','textarea'),field('insurance','مشخصات بیمه و تضمین‌ها','textarea'),field('authority_commitments','تعهدات مربوط به مجوزها و مراجع قانونی','textarea')]
EXCHANGE = [field('second_description','نوع، کاربری، مساحت و سهم عوض دوم','textarea'),field('second_address','نشانی و کدپستی عوض دوم','textarea'),field('second_main_plate','پلاک اصلی عوض دوم'),field('second_sub_plate','پلاک فرعی عوض دوم'),field('second_registry_section','بخش ثبتی عوض دوم'),field('second_separated_from','مفروز و مجزی عوض دوم'),field('second_partition_piece','قطعه تفکیکی عوض دوم'),field('second_title','نوع، شناسه سند و وضعیت حقوقی عوض دوم','textarea'),field('second_amenities','متعلقات و تجهیزات عوض دوم','textarea'),field('difference_payer','پرداخت‌کننده مابه‌التفاوت'),field('second_handover_date','تاریخ تحویل عوض دوم','date'),field('second_transfer','موعد و دفترخانه انتقال عوض دوم','textarea'),field('exchange_guarantees','تسویه هزینه‌ها و تضمین تعهدات دو طرف','textarea')]
PARTNERSHIP = [field('owner_contribution','آورده مالک','textarea'),field('builder_contribution','آورده و تعهدات سازنده','textarea'),field('unit_allocation','نحوه تقسیم واحدها، پارکینگ و انباری','textarea'),field('temporary_housing','اسکان موقت مالک و هزینه آن','textarea'),field('permit_responsibility','مسئول اخذ مجوزها و پرداخت هزینه‌ها','textarea'),field('building_specs','مشخصات فنی و مصالح مورد توافق','textarea'),field('construction_start','شروع اجرای پروژه','date'),field('construction_end','پایان اجرای پروژه','date'),field('construction_stages','برنامه مراحل ساخت','textarea'),field('share_transfer','انتقال مرحله‌ای سهم و حدود وکالت','textarea'),field('presale_rights','حدود اختیار پیش‌فروش و واگذاری','textarea'),field('builder_guarantees','تضمین سازنده و شرایط توقف / فسخ','textarea')]
DATES = [field('effective_date','تاریخ اثر قرارداد','date'),field('handover_date','تاریخ تحویل ملک','date'),field('transfer_date','تاریخ انتقال سند','date'),field('notary','شماره و نشانی دفترخانه'),field('deadlines','سایر مهلت‌ها و تعهدات','textarea')]
IDENTITY_FIELDS = [field('person_type','نوع شخص','select',options={'NATURAL':'حقیقی','LEGAL':'حقوقی'}),field('full_name','نام و نام خانوادگی / نام شرکت'),field('national_code','کد ملی / شناسه ملی'),field('email','ایمیل'),field('father_name','نام پدر'),field('birth_date','تاریخ تولد','date'),field('identity_number','شماره شناسنامه / ثبت'),field('address','نشانی','textarea'),field('postal_code','کدپستی','postal'),field('phone','شماره تماس'),field('share','سهم / دانگ شخص'),field('representation_type','نوع اختیار','select',options={'REPRESENTATION':'نمایندگی','WILAYAT':'ولایت','GUARDIANSHIP':'قیمومت','POWER_OF_ATTORNEY':'وکالت'}),field('representative_name','نام نماینده / ولی / قیم'),field('representative_national_code','کد ملی نماینده'),field('representation_document','شماره و مشخصات مدرک نمایندگی','textarea')]
PAYMENT_METHODS = {'CASH':'نقدی','TRANSFER':'واریز بانکی','CHECK':'چک','OTHER':'سایر'}


def contract_details_schema(version=None):
    from apps.basics.deal_roles import version_role_policy
    policy = version_role_policy(version) if version is not None else {'party_roles': {}}
    return deepcopy({'version':2, 'review_fields':['property_type','area','address'], 'sections':[
        {'key':'property','title':'مشخصات ملک و سند','fields':PROPERTY},
        {'key':'amenities','title':'متعلقات و حقوق وابسته','fields':AMENITIES},
        {'key':'dates','title':'تاریخ‌ها و تعهدات','fields':DATES},
    ], 'party_fields': [*IDENTITY_FIELDS, field('commission_percent','سهم مخاطب از بدهی نقش (درصد)','decimal',max=100)], 'payment_methods':PAYMENT_METHODS, **policy})


def schema_for(contract):
    schema = deepcopy(contract.details_schema_snapshot or contract_details_schema(contract.deal_type_version))
    from apps.basics.deal_roles import version_role_policy
    schema.pop('family', None)
    schema.update(version_role_policy(contract.deal_type_version))
    schema['party_fields'] = [item for item in schema.get('party_fields', []) if item.get('key') != 'representation']
    fields = {item['key'] for item in schema.get('party_fields', [])}
    schema['party_fields'] = [*schema.get('party_fields', []), *(deepcopy(item) for item in IDENTITY_FIELDS if item['key'] not in fields)]
    if schema.get('ownership_enabled'):
        for item in schema['party_fields']:
            if item['key'] == 'share':
                item['label'] = 'سهم مورد انتقال (درصد از کل ملک)'
    person_type = next((item for item in schema['party_fields'] if item.get('key') == 'person_type'), None)
    if person_type:
        schema['party_fields'] = [person_type, *(item for item in schema['party_fields'] if item.get('key') != 'person_type')]
    title_field = next(item for item in PROPERTY if item['key'] == 'title_type')
    for section in schema.get('sections', []):
        if section.get('key') != 'property':
            continue
        for index, item in enumerate(section.get('fields', [])):
            if item.get('key') == 'title_type':
                replacement = deepcopy(title_field)
                section['fields'][index] = replacement
    for section in schema.get('sections', []):
        if section.get('key') == 'property':
            keys = {item['key'] for item in section.get('fields', [])}
            section['fields'] += [deepcopy(item) for item in PROPERTY if item['key'] in ('title_unique','title_series','title_year','registry_area') and item['key'] not in keys]
    from .contract_layout import layout_for_version, default_layout, validate_layout
    if schema.get("layout"):
        layout = deepcopy(schema["layout"])
    elif contract.details_schema_snapshot:
        # Legacy snapshots predate the layout key; never retrofit mutable settings.
        version = contract.deal_type_version
        layout = validate_layout((version.rules or {}).get("contract_layout") or default_layout())
    else:
        layout = layout_for_version(contract.deal_type_version)
    schema["layout"] = layout
    existing_keys = {section["key"] for section in schema["sections"]}
    schema["sections"] += [deepcopy(section) for section in layout["sections"] if section["key"] not in existing_keys]
    if schema.get("ownership_enabled"):
        for section in [*schema["sections"], *schema.get("layout", {}).get("sections", [])]:
            for item in section.get("fields", []):
                if item["key"] == "ownership_share":
                    item.update(label="سهم مورد معامله (درصد از کل ملک)", read_only=True)
    return schema


def property_defaults(prop):
    return {key: str(value) for key,value in {
        'property_type':prop.property_type_ref.display_name if prop.property_type_ref_id else prop.get_property_type_display(),
        'usage':prop.property_usage.display_name if prop.property_usage_id else '',
        'area':prop.area,'address':prop.address,'floor':prop.floor,'rooms':prop.rooms,'built_year':prop.built_year,
    }.items() if value is not None and value != ''}


def ascii_number(value):
    return str(value).translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫','01234567890123456789.')).strip()


def validate_fields(fields, raw, name):
    if not isinstance(raw,dict) or set(raw)-{f['key'] for f in fields}:
        raise ValidationError({name:'فیلد ناشناخته یا ساختار نامعتبر است.'})
    result={}
    for f in fields:
        key=f['key']
        if key not in raw: continue
        value=raw[key]
        if not isinstance(value,(str,int,float)) or isinstance(value,bool):
            raise ValidationError({key:'مقدار معتبر نیست.'})
        value=str(value).strip()
        if key == 'representation_type':
            value = {'SELF':'', 'COMPANY_REPRESENTATIVE':'REPRESENTATION'}.get(value, value)
        if len(value) > (10000 if f['type']=='textarea' else 500):
            raise ValidationError({key:'متن بیش از حد طولانی است.'})
        if value and f['type'] in {'integer','decimal'}:
            value=ascii_number(value).replace(',','').replace('٬','')
            try:
                if not re.fullmatch(r'-?[0-9]+(?:\.[0-9]{1,8})?',value): raise ValueError()
                number=Decimal(value)
                valid=number.is_finite() and Decimal(str(f.get('min',0))) <= number <= Decimal(str(f.get('max','999999999999999999')))
                if f['type']=='integer': valid=valid and number==number.to_integral_value()
                if not valid: raise ValueError()
                value=str(int(number)) if f['type']=='integer' else format(number,'f')
            except (InvalidOperation,ValueError):
                raise ValidationError({key:'عدد در بازه مجاز وارد کنید.'})
        elif value and f['type']=='date':
            value=ascii_number(value)
            try: value=date.fromisoformat(value).isoformat()
            except ValueError: raise ValidationError({key:'تاریخ معتبر انتخاب کنید.'})
        elif value and f['type']=='postal':
            value=ascii_number(value)
            if not re.fullmatch(r'\d{10}',value): raise ValidationError({key:'کدپستی باید ۱۰ رقم باشد.'})
        elif value and f['type']=='select' and value not in f.get('options', {}):
            raise ValidationError({key:'یک گزینه معتبر انتخاب کنید.'})
        result[key]=value
    return result


def validate_details(schema, raw):
    result=validate_fields([f for section in schema['sections'] for f in section['fields']],raw,'contract_details')
    return result


def validate_payments(raw):
    if not isinstance(raw,list) or len(raw)>100:
        raise ValidationError({'payment_schedule':'حداکثر ۱۰۰ ردیف پرداخت مجاز است.'})
    fields=[field('title','عنوان'),field('amount','مبلغ','integer',min=1),field('due_date','سررسید','date'),field('method','روش'),field('reference','شماره چک / پیگیری'),field('bank','بانک / شعبه'),field('account','حساب / شبا'),field('payer','پرداخت‌کننده'),field('payee','دریافت‌کننده'),field('condition','شرط پرداخت','textarea')]
    result=[]
    for row in raw:
        value=validate_fields(fields,row,'payment_schedule')
        if any(not value.get(key) for key in ['title','amount','due_date','method']) or value.get('method') not in PAYMENT_METHODS:
            raise ValidationError({'payment_schedule':'عنوان، مبلغ مثبت، سررسید و روش هر پرداخت را تکمیل کنید.'})
        result.append(value)
    return result
