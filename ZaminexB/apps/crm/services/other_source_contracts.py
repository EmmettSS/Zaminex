"""Editable source-derived forms for the three remaining company contract families."""
import json
import re
from copy import deepcopy
from pathlib import Path
from .contract_details import field
from .company_contract_text import bind_company_name
from .contract_layout import validate_layout

FILES = {'RENT': 'rent', 'PRE_SALE': 'presale', 'PARTNERSHIP': 'partnership'}
TITLES = {'RENT': 'اجاره‌نامه', 'PRE_SALE': 'پیش‌نویس پیش‌فروش', 'PARTNERSHIP': 'قرارداد مشارکت در ساخت'}
WITNESS = {'RENT': 62, 'PRE_SALE': 76, 'PARTNERSHIP': 166}
# The source has repeated article 17, and skips article numbers 11/12.
# Keep source numbering and consolidate the exact repeated 17 block, without losing clauses.
HEADINGS = {'RENT': [19,21,23,26,29,50,56], 'PRE_SALE': [19,22,28,31,34,58,60,62,65,70],
            'PARTNERSHIP': [19,23,28,30,33,42,50,60,73,92,95,99,101,106,112,114,116,118,120,125,127,129,132,156,160]}
FINANCIAL = {'RENT':23, 'PRE_SALE':28, 'PARTNERSHIP':23}
# Human-labelled blanks in source order. Types are inferred only for explicit date/amount keys.
BLANKS = {
 'RENT': {
 20: [('property_kind','نوع ملک','property_property_type'),('property_address','نشانی ملک','property_address'),('postal_code','کدپستی ملک'),('sub_plate','پلاک فرعی','registry_sub_plate'),('main_plate','پلاک اصلی','registry_main_plate'),('registry_section','بخش ثبتی','registry_section'),('registry_area','حوزه ثبتی','property_registry_area'),('property_side','ضلع ملک'),('property_area','مساحت ملک','property_area'),('title_serial','شماره سریال سند','property_title_number'),('title_series','سری سند','property_title_series'),('title_date','تاریخ سند'),('amenities','متعلقات و امکانات'),('building_side','جهت ساختمان'),('tenant_name','نام مستأجر','counterparty_name')],
 22:[('rent_months','مدت اجاره (ماه)'),('rent_start','شروع اجاره'),('rent_end','پایان اجاره')],
 24:[('monthly_rial','اجاره ماهانه (ریال)','rent_monthly_rial'),('total_rial','جمع اجاره (ریال)','rent_total_rial'),('total_toman','جمع اجاره (تومان)','rent_total_toman'),('payment_account','کارت دریافت اجاره')],
 25:[('deposit_rial','ودیعه (ریال)','rent_deposit_rial'),('deposit_toman','ودیعه (تومان)','rent_deposit_toman'),('deposit_account','شبای ودیعه'),('deposit_bank','بانک ودیعه'),('deposit_branch','شعبه بانک'),('deposit_date','تاریخ پرداخت ودیعه')],
 27:[('handover_date','تاریخ تحویل')],28:[('permitted_use','نوع استفاده'),('resident_count','تعداد استفاده‌کنندگان')],
 36:[('late_rent_rial','خسارت روزانه تأخیر اجاره (ریال)'),('late_deposit_rial','خسارت روزانه استرداد ودیعه (ریال)')],
 37:[('evacuation_penalty_rial','خسارت روزانه تأخیر تخلیه (ریال)')],
 57:[('sale_effective_date','تاریخ تنظیم قرارداد')],
 },
 'PRE_SALE': {
 20:[('sub_plate','پلاک فرعی','registry_sub_plate'),('main_plate','پلاک اصلی','registry_main_plate'),('registry_section','بخش ثبتی','registry_section'),('registry_area','حوزه ثبتی','property_registry_area'),('property_area','مساحت ملک','property_area'),('title_unique','شناسه یکتای سند','property_title_unique'),('title_number','شماره چاپی سند','property_title_number'),('title_series','سری سند','property_title_series'),('title_year','سال سند','property_title_year'),('property_address','نشانی ملک','property_address'),('linked_contract','شماره قرارداد مرتبط'),('linked_date','تاریخ قرارداد مرتبط'),('linked_office','دفتر تنظیم‌کننده قرارداد مرتبط')],
 24:[('land_area','مساحت عرصه'),('floor','طبقه'),('unit','شماره واحد'),('side','ضلع واحد'),('unit_area','مساحت مفید واحد'),('parking_area','مساحت پارکینگ'),('parking_number','شماره پارکینگ'),('storage_area','مساحت انباری'),('storage_number','شماره انباری'),('total_area','مساحت کل مورد معامله')],
 26:[('project_land_area','مساحت کل عرصه پروژه'),('floor_area','زیربنای هر طبقه'),('floor_count','تعداد طبقات'),('unit_count','تعداد واحدهای پروژه')],
 29:[('sale_unit_price_rial','قیمت هر مترمربع (ریال)'),('unit_toman','قیمت هر مترمربع (تومان)','presale_unit_toman'),('price_rial','قیمت کل (ریال)','presale_price_rial'),('price_toman','قیمت کل (تومان)','presale_price_toman'),('payment_contract','شماره قرارداد پرداخت غیرنقدی'),('payment_contract_date','تاریخ قرارداد پرداخت غیرنقدی'),('payment_office','دفتر قرارداد پرداخت غیرنقدی')],
 32:[('handover_date','تاریخ تحویل'),('handover_months','مدت تحویل (ماه)')],
 33:[('transfer_date','تاریخ تنظیم سند'),('notary_number','شماره دفترخانه'),('notary_city','شهر دفترخانه'),('notary_name','نام سردفتر'),('notary_address','نشانی دفترخانه')],
 35:[('permit_number','شماره مجوز ساخت'),('permit_unique','شناسه یکتای مجوز'),('linked_sale','شماره مبایعه‌نامه مرتبط'),('linked_sale_date','تاریخ مبایعه‌نامه مرتبط')],
 57:[('document_months','مدت قرارداد تا تنظیم سند (ماه)')],
 59:[('arbitrator_1','نام داور اول'),('arbitrator_2','نام داور دوم'),('arbitrator_address','نشانی داوران'),('arbitrator_phone_1','تماس داور اول'),('arbitrator_phone_2','تماس داور دوم')],
 71:[('article_count','تعداد ماده‌ها'),('note_count','تعداد تبصره‌ها'),('sale_effective_date','تاریخ تنظیم قرارداد')],
 },
 'PARTNERSHIP': {56:[('notary_number','شماره دفترخانه')],100:[('builder_arbitrator','نام داور سازنده'),('agreed_arbitrator','نام داور مرضی‌الطرفین')],36:[('payment_date_1','سررسید بلاعوض اول','payment_1_date'),('payment_account_1','شبای بلاعوض اول','payment_1_account')],37:[('payment_date_2','سررسید بلاعوض دوم','payment_2_date'),('payment_account_2','شبای بلاعوض دوم','payment_2_account')],38:[('payment_date_3','سررسید بلاعوض سوم','payment_3_date'),('payment_account_3','شبای بلاعوض سوم','payment_3_account')]},
}


def source_data(template_key):
    return json.loads((Path(__file__).resolve().parent.parent / 'data' / f'{FILES[template_key]}-source-2026-11-08.json').read_text())


def source_layout(template_key):
    data = source_data(template_key)
    rows = {item['index']: item['text'] for item in data['paragraphs']}
    if template_key == 'PARTNERSHIP' and [rows[i] for i in range(106,109)] != [rows[i] for i in range(109,112)]:
        raise ValueError('Repeated article 17 differs; review the source before installing')
    sections = []
    prefix = FILES[template_key]
    # Each source-specific sample value is replaced before installing the reusable form.
    for position, start in enumerate(HEADINGS[template_key]):
        end = HEADINGS[template_key][position+1] if position+1 < len(HEADINGS[template_key]) else WITNESS[template_key]
        fields, parts = [], []
        def add(key, label, source=None, kind=None):
            actual = key if key in ('sale_effective_date','sale_unit_price_rial','presale_total_price','grant_amount','rent_start','rent_end','rent_months') else f'{prefix}_{key}'
            if not any(item['key'] == actual for item in fields):
                kind = kind or ('date' if ('date' in key or key in ('rent_start','rent_end')) else 'integer' if key in ('rent_months','sale_unit_price_rial') else 'text')
                item = field(actual, label, kind)
                if key == 'rent_months':item.update(min=1,max=1200)
                if key == 'presale_total_price':item['min']=1
                if source: item['value_source'] = source
                if actual in ('sale_effective_date','rent_start','rent_end','rent_months','presale_total_price','partnership_owner_contribution','partnership_project_design'):item['required']=True
                fields.append(item)
            return '{{'+actual+'}}'
        for index in range(start+1, end):
            text = rows[index]
            if template_key == 'PARTNERSHIP' and 109 <= index <= 111:
                continue  # Identical duplicated source heading and clauses.
            if template_key == 'PARTNERSHIP' and 137 <= index <= 155:
                if index == 137:
                    text = 'جدول توافق تقسیم طبقات، سهم مالک و سازنده: '+add('allocation_table','تقسیم طبقات و واحدها مطابق توافق طرفین',kind='textarea')
                else: continue
            definitions = BLANKS[template_key].get(index, [])
            blanks = list(re.finditer(r'\.{4,}', text))
            if len(blanks) != len(definitions):
                # Unspecified blanks remain explicit editable inputs, never unexplained dots.
                if definitions: raise ValueError(f'{template_key} paragraph {index}: {len(blanks)} blanks, {len(definitions)} labels')
                definitions = [(f'p{index}_v{i+1}',f'تکمیل بند {index}، مورد {i+1}') for i in range(len(blanks))]
            definitions = iter(definitions)
            def replace(match):
                key, label, *binding = next(definitions)
                return add(key,label,binding[0] if binding else None)
            text = re.sub(r'\.{4,}',replace,text)
            for old in ('هلدینگ گروه سرمایه گذاری کلان فردا','گروه سرمایه گذاری کلان فردا','گروه مشاورین عمارت','دفتر املاک عدالت'):
                text = text.replace(old,'{{company_name}}')
            text = bind_company_name(text)
            text = re.sub(r'کد صنفی\s+(?:3110|1310)\s+ساری','کد صنفی {{company_guild_id}} {{company_city}}',text)
            if template_key == 'PARTNERSHIP':
                if index == 20:
                    text = '1- موضوع مشارکت: '+add('subject_description','مشخصات ملک موضوع مشارکت','subject_text')+'\nطرح و مشخصات پروژه: '+add('project_design','طرح، کاربری، تعداد طبقات و زیربنای پروژه',kind='textarea')+'\nشرایط حقوقی و اداری ملک: '+add('legal_land_conditions','شرایط حقوقی زمین و سهم وقفی، در صورت وجود',kind='textarea')
                if index == 21: text = '2- مختصات ملک: '+add('coordinates','مختصات جغرافیایی ملک','property_coordinates')+'؛ مورد تأیید سازنده است.'
                if index == 24: text = 'الف) آورده مالک: '+add('owner_contribution','شرح و ارزش آورده مالک',kind='textarea')
                if index == 25: text = 'ب) آورده سازنده: '+add('builder_contribution','شرح آورده و تعهدات سازنده','partnership_contribution')
                if index == 29: text = 'وضعیت و شرایط موجود ملک: '+add('existing_conditions','بنا، تأسیسات، وضعیت موجود و شرایط ملک',kind='textarea')
                if index == 56:text = text.replace('ساری',add('notary_city','شهر دفترخانه'))
                if index == 100:text = text.replace('سعدی صالحی نیا',add('owner_arbitrator','نام داور مالک'))
                if index == 32: text = '2- این قرارداد در دفتر {{company_name}} در شهر {{company_city}} تنظیم گردیده است.'
                if index == 34:
                    text = re.sub(r'540 هزار مترمربع',add('project_area','زیربنای مفید پروژه'),text)
                if index == 35: text = text.replace('150 میلیارد تومان',add('grant_total','بلاعوض کل (تومان)','partnership_grant_toman'))
                if index in (36,37,38): text = re.sub(r'(80|35) میلیارد تومان',add('grant_payment_'+str(index-35),'مبلغ بلاعوض '+str(index-35)+' (تومان)','payment_'+str(index-35)+'_amount_toman'),text)
                for old,label in [('70 ماه','کل مدت قرارداد (ماه)'),('10 ماه','مدت رفع موانع (ماه)'),('60 ماه','مدت اجرای ساختمان (ماه)'),('6 ماه','مدت انجام تعهد مقدماتی (ماه)'),('2 ماه','مهلت اقدام (ماه)'),('3 ماه','مدت توقف مجاز (ماه)'),('1 ماه','مهلت تحویل (ماه)')]:
                    if old in text:text = text.replace(old,add(f'p{index}_months_{old.split()[0]}',label)+' ماه')
                for old,source,label in [('12%','partnership_owner_share','درصد سهم مالک'),('88%','partnership_builder_share','درصد سهم سازنده')]:
                    if old in text:text = text.replace(old,add(f'p{index}_{source}',label,source))
                text = re.sub(r'(\d+)%',lambda m:add(f'p{index}_percent_{m[1]}','درصد توافق‌شده در بند '+(re.match(r'^(?:تبصره\s*)?(\d+)',text).group(1) if re.match(r'^(?:تبصره\s*)?(\d+)',text) else 'همین ماده')),text)
                text = text.replace('سه دانگ و410 مثقال',add(f'p{index}_waqf_share','سهم وقف، در صورت وجود')).replace('سه دانگ و 410 مثقال',add(f'p{index}_waqf_share','سهم وقف، در صورت وجود')) if '410 مثقال' in text else text
                if index == 162: text = text.replace('01/08/1404',add('sale_effective_date','تاریخ تنظیم قرارداد'))
            if template_key == 'RENT' and index == 51:
                text = text.replace('۳/۱',add('commission_rate','مبنای حق‌الزحمه هر طرف'))
            if template_key == 'PRE_SALE':
                if index == 20: text = text.replace('آدرس استان مازندران شهر','نشانی')
                if index == 29:
                    first = text.split('و مبلغ فوق الذکر')[0]
                    rest = text[text.index('لذا مطابق ماده 35'):]
                    text = first+'؛\nپیش‌پرداخت: '+add('down_payment','پیش‌پرداخت (تومان)','presale_down_payment_toman')+' تومان\nشرح اقساط: '+add('installments','شرح اقساط','presale_installments')+'\nنحوه پرداخت مطابق برنامه پرداخت‌های همین قرارداد است. '+rest
                    fields[:] = [item for item in fields if not item['key'].startswith('presale_payment_')]
                    add('presale_total_price','قیمت کل پیش‌فروش (تومان)',kind='integer')
                if 'جویبار' in text:text = text.replace('جویبار',add(f'p{index}_property_city','شهر ملک','property_city') if index in (35,40) else '{{company_city}}')
                text = text.replace('یک میلیون تومان',add(f'p{index}_daily_penalty','خسارت روزانه تأخیر (تومان)')) if index == 45 else text
                if index == 24:text = text.replace('3/1',add('parking_share','سهم پارکینگ')).replace('2/1',add('storage_share','سهم انباری'))
                if index == 40:text = text.replace('10%',add('area_tolerance','درصد اختلاف مساحت مورد توافق'))
            parts.append(text)
        section = {'key':f'{prefix}_article_{start}', 'title':rows[start], 'fields':fields,'template':'\n'.join(parts)}
        if position == 0:section['placement']='subject'
        if start == FINANCIAL[template_key]:section['placement']='financial'
        sections.append(section)
    financial = next(section for section in sections if section.get('placement') == 'financial')
    # Additional financial inputs build the same article and are saved with its text.
    if template_key == 'PARTNERSHIP': financial['fields'].append(field('grant_amount','بلاعوض کل (تومان)','integer',unit='تومان'))
    layout = {'financial_title':financial['title'], 'document':{'title':TITLES[template_key], 'party_title':rows[0], 'witness_statement':rows[WITNESS[template_key]],'source_sha256':data['sha256'],'expert_title':'امضای کارشناس فنی و حقوقی','witness_count':str({'RENT':2,'PRE_SALE':4,'PARTNERSHIP':3}[template_key])},
              'shared_articles':{'parties':{'title':rows[0],'body':''},'subject':{'title':sections[0]['title'],'body':''},'financial':{'title':financial['title'],'body':''}},'sections':sections}
    return validate_layout(deepcopy(layout))
