"""Exact supplied sale wording with reversible, audited variable substitutions."""
import json
import re
from copy import deepcopy
from pathlib import Path
from .contract_details import field

SOURCE_PATH = Path(__file__).resolve().parent.parent / 'data' / 'sale-source-2026-11-07.json'
SOURCE_BINDINGS = {
    'sale_price_toman', 'sale_price_rial', 'registry_sub_plate', 'registry_main_plate',
    'registry_separated_from', 'registry_partition_piece', 'registry_section',
    'notary_number', 'effective_date',
    'rent_monthly_rial','rent_deposit_rial','rent_deposit_toman','rent_total_rial','rent_total_toman',
    'presale_price_rial','presale_price_toman','presale_unit_toman','presale_down_payment_toman','presale_installments',
    'partnership_contribution','partnership_owner_share','partnership_builder_share','partnership_grant_toman',
    'subject_text','counterparty_name',
    *(f'property_{key}' for key in ('property_type','address','postal_code','registry_area','area','title_number','city','title_unique','title_series','title_year','coordinates')),
    *(f'payment_{i}_amount_toman' for i in range(1,4)),
    *(f'payment_{i}_{key}' for i in range(1, 4) for key in ('amount_rial', 'account', 'bank', 'date')),
}
# Every replacement is explicit and can be reversed to compare with the supplied file.
PARAGRAPH_FIELDS = {
    37: [('property_type','نوع واحد'),('sale_sub_plate','پلاک فرعی','registry_sub_plate'),('sale_main_plate','پلاک اصلی','registry_main_plate'),('sale_separated_from','مفروز و مجزی از','registry_separated_from'),('sale_partition_piece','قطعه','registry_partition_piece'),('sale_registry_section','بخش ثبتی','registry_section'),('sale_registry_office','حوزه ثبتی'),('area','مساحت بنا'),('floor','طبقه'),('sale_unit_side','ضلع واحد'),('sale_parking_number','شماره پارکینگ'),('sale_parking_area','مساحت پارکینگ'),('sale_storage_number','شماره انباری'),('sale_storage_area','مساحت انباری'),('sale_title_printed','شماره چاپی سند'),('sale_title_series','سری سند'),('sale_title_year','سال سند'),('title_number','شناسه یکتای سند'),('address','نشانی ملک'),('sale_coordinates','مختصات جغرافیایی')],
    38: [('sale_terrace_side','ضلع تراس')],
    41: [('sale_unit_price_rial','قیمت هر مترمربع (ریال)'),('sale_total_rial','ثمن کل (ریال)','sale_price_rial'),('sale_total_toman','ثمن کل (تومان)','sale_price_toman')],
    42: [('sale_payment_1_amount','مبلغ پرداخت اول (ریال)','payment_1_amount_rial'),('sale_payment_1_account','کارت پرداخت اول','payment_1_account'),('sale_payment_1_date','تاریخ پرداخت اول','payment_1_date')],
    43: [('sale_payment_2_amount','مبلغ پرداخت دوم (ریال)','payment_2_amount_rial'),('sale_payment_2_account','شبای پرداخت دوم','payment_2_account'),('sale_payment_2_bank','بانک پرداخت دوم','payment_2_bank'),('sale_payment_2_date','تاریخ پرداخت دوم','payment_2_date')],
    44: [('sale_payment_3_amount','مبلغ چک دفترخانه (ریال)','payment_3_amount_rial'),('sale_payment_notary','دفترخانه پرداخت سوم','notary_number'),('sale_payment_3_date','تاریخ پرداخت سوم','payment_3_date')],
    48: [('transfer_date','تاریخ حضور در دفترخانه'),('notary_number','شماره دفترخانه'),('sale_notary_name','نام سردفتر'),('sale_notary_city','شهر دفترخانه')],
    55: [('handover_date','تاریخ تحویل ملک')],
    64: [('seller_daily_penalty','وجه التزام روزانه فروشنده (تومان)')],
    89: [('sale_effective_date','تاریخ تنظیم قرارداد')],
}
ARTICLE_RANGES = [(36,40),(40,47),(47,54),(54,60),(60,83),(83,88),(88,92)]


def source_data():
    return json.loads(SOURCE_PATH.read_text(encoding='utf-8'))


def sale_source_layout():
    data = source_data()
    paragraphs = {row['index']: row['text'] for row in data['paragraphs']}
    sections = []
    for number, (start, end) in enumerate(ARTICLE_RANGES, 2):
        fields, parts = [], []
        for index in range(start + 1, end):
            if index not in paragraphs:
                continue
            text = paragraphs[index]
            definitions = PARAGRAPH_FIELDS.get(index, [])
            blanks = list(re.finditer(r'\.{4,}', text))
            if len(blanks) != len(definitions):
                raise ValueError(f'Source blank mapping differs at paragraph {index}')
            replacements = iter(definitions)
            def replace(match):
                definition = next(replacements)
                key, label, *binding = definition
                kind = 'date' if key in ('transfer_date','handover_date','sale_effective_date') or (binding and binding[0].endswith('_date')) else 'text'
                item = field(key,label,kind)
                if binding:
                    item['value_source'] = binding[0]
                fields.append(item)
                return '{{'+key+'}}'
            text = re.sub(r'\.{4,}', replace, text)
            if index == 37:
                text = text.replace('ششدانگ','{{ownership_share}}').replace('4847170274','{{postal_code}}')
                fields.append(field('ownership_share','سهم مورد معامله / دانگ'))
                fields.append(field('postal_code','کدپستی ملک','postal'))
            if index == 42:
                text = text.replace('بانک مسکن','بانک {{sale_payment_1_bank}}')
                fields.append(field('sale_payment_1_bank','بانک پرداخت اول',value_source='payment_1_bank'))
            from .company_contract_text import bind_company_name
            parts.append(bind_company_name(text))
        section = {'key':f'sale_article_{number}','title':paragraphs[start], 'fields':fields, 'template':'\n'.join(parts)}
        if number == 2: section['placement'] = 'subject'
        if number == 3: section['placement'] = 'financial'
        sections.append(section)
    return deepcopy({'financial_title':paragraphs[40], 'document':{
        'title':'مبایعه نامه', 'party_title':paragraphs[0],
        'witness_statement':paragraphs[92], 'expert_title':paragraphs[99], 'source_sha256':data['sha256'],
    }, 'sections': sections})



def shared_sale_layout(layout):
    """Preserve generated fields and later articles; expose only prose for shared articles."""
    result = deepcopy(layout)
    paragraphs = {row['index']:row['text'] for row in source_data()['paragraphs']}
    if 'shared_articles' not in result:
        result['shared_articles'] = {
            'parties': {'title':result['document']['party_title'], 'body':''},
            'subject': {'title':next(s['title'] for s in result['sections'] if s.get('placement') == 'subject'), 'body':''},
            'financial': {'title':next(s['title'] for s in result['sections'] if s.get('placement') == 'financial'), 'body':paragraphs[45]},
        }
        # The financial explanation belongs to its editor, not twice in print.
        for section in result['sections']:
            if section.get('placement') == 'financial':
                section['template'] = section['template'].replace('\n'+paragraphs[45], '')
    return result
