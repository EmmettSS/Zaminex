"""Server-owned, editable copy for every automatic follow-up and task."""
import re
from django.core.exceptions import ValidationError

TAGS = {'code': ('شماره درخواست', 'ZF-1206'), 'district': ('محله', 'گلستان'),
        'deal_type': ('نوع معامله', 'فروش'), 'range': ('نام رنج', 'رنج فروش'),
        'listing': ('عنوان ملک', 'آپارتمان در گلستان'), 'reason': ('توضیح اقدام', 'بررسی شرایط مشتری'),
        'followup': ('عنوان پیگیری', 'تماس با متقاضی')}
# key, group, label, channels, title, description
RULES = [
 ('inquiry_review', 'درخواست متقاضی', 'بررسی درخواست تازه', 'ft', 'بررسی درخواست #code# برای #deal_type# در #district#', 'اطلاعات درخواست را بررسی و درباره پذیرش آن تصمیم بگیرید.'),
 ('inquiry_assignment', 'درخواست متقاضی', 'تعیین کارشناس متقاضی', 'ft', 'تعیین کارشناس درخواست #code#؛ #deal_type# در #district#', 'یک کارشناس برای رسیدگی به درخواست متقاضی انتخاب کنید.'),
 ('inquiry_search', 'درخواست متقاضی', 'پیداکردن و معرفی ملک', 'ft', 'پیداکردن ملک برای #code#؛ #deal_type# در #district#', 'ملک‌های مناسب برای #deal_type# در #district# را پیدا و به متقاضی معرفی کنید.'),
 ('supply_assignment', 'فایل‌های عرضه', 'تعیین کارشناس فایل', 'ft', 'تعیین کارشناس برای «#listing#»', 'کارشناس مسئول آماده‌سازی این فایل برای #deal_type# در #district# را مشخص کنید.'),
 ('supply_publish', 'فایل‌های عرضه', 'تکمیل و انتشار فایل', 'ft', 'تکمیل و انتشار «#listing#»', 'اطلاعات و قیمت فایل #deal_type# در #district# را تکمیل و آن را منتشر کنید.'),
 ('introduction_response', 'معرفی ملک و بازدید', 'دریافت نظر متقاضی درباره معرفی', 'ft', 'دریافت نظر #code# درباره «#listing#»', 'با متقاضی تماس بگیرید و نظر او را درباره ملک معرفی‌شده ثبت کنید.'),
 ('intro_coordination', 'معرفی ملک و بازدید', 'هماهنگی با کارشناس ملک', 't', 'هماهنگی بازدید #code# از «#listing#»', 'برای هماهنگی امکان بازدید، با کارشناس متقاضی تماس بگیرید.'),
 ('viewing_schedule', 'معرفی ملک و بازدید', 'ثبت زمان بازدید', 'ft', 'ثبت بازدید #code# از «#listing#»', 'متقاضی به این ملک علاقه‌مند است؛ زمان بازدید را هماهنگ و در پرونده ثبت کنید.'),
 ('viewing_result', 'معرفی ملک و بازدید', 'ثبت نتیجه بازدید', 'ft', 'ثبت نتیجه بازدید #code# از «#listing#»', 'پس از بازدید، نظر متقاضی و نتیجه بازدید را در پرونده ثبت کنید.'),
 ('negotiation_start', 'مذاکره و قرارداد', 'شروع مذاکره پس از بازدید مثبت', 'ft', 'شروع مذاکره #code# برای «#listing#»', 'نتیجه بازدید مثبت بوده است؛ با طرفین هماهنگ و مذاکره را در پرونده ثبت کنید.'),
 ('contract_prep', 'مذاکره و قرارداد', 'آماده‌سازی قرارداد', 't', 'آماده‌سازی قرارداد #code#', 'توافق انجام شده است؛ اطلاعات طرفین و شرایط قرارداد را تکمیل کنید.'),
 ('continue_search', 'مذاکره و قرارداد', 'ادامه جست‌وجو پس از مذاکره ناموفق', 'ft', 'پیداکردن ملک دیگر برای #code#', 'مذاکره به نتیجه نرسید؛ با توجه به نیاز متقاضی، ملک دیگری پیشنهاد کنید. #reason#'),
 ('close_review', 'مذاکره و قرارداد', 'بررسی پیشنهاد بستن درخواست', 't', 'بررسی پایان درخواست #code#', 'دلیل پیشنهاد بستن درخواست را بررسی و تصمیم نهایی را ثبت کنید. #reason#'),
 ('property_lead_review', 'کارشناسی ملک', 'بررسی سرنخ ملک', 't', 'بررسی درخواست ثبت ملک #code#', 'اطلاعات مالک و ملک را بررسی و درباره پذیرش درخواست تصمیم بگیرید.'),
 ('appraisal', 'کارشناسی ملک', 'انجام کارشناسی ملک', 't', 'کارشناسی ملک #code#', 'مشخصات، تصاویر و نتیجه کارشناسی ملک را تکمیل کنید.'),
 ('reappraisal', 'کارشناسی ملک', 'کارشناسی مجدد ملک', 't', 'کارشناسی مجدد ملک #code#', 'اطلاعات ملک را دوباره بررسی و اصلاحات لازم را ثبت کنید. #reason#'),
 ('followup_link', 'پیگیری‌های دستی و اقدام بعدی', 'وظیفه همراه پیگیری ثبت‌شده توسط کاربر', 't', '#followup#', 'پیگیری ثبت‌شده را انجام دهید و نتیجه را در همان پیگیری ثبت کنید.'),
]

TAG_KEYS = {
    **{k: ('code','district','deal_type','range') for k in ('inquiry_review','inquiry_assignment','inquiry_search')},
    **{k: ('code','listing','district','deal_type','range') for k in ('supply_assignment','supply_publish')},
    **{k: ('code','listing','deal_type') for k in ('introduction_response','intro_coordination','viewing_result')},
    **{k: ('code','listing','deal_type','district') for k in ('viewing_schedule','negotiation_start')},
    'contract_prep': ('code','listing'), 'continue_search': ('code','listing','reason'),
    'close_review': ('code','reason'), 'property_lead_review': ('code',),
    'appraisal': ('code',), 'reappraisal': ('code','reason'), 'followup_link': ('followup',),
}

def catalog():
    return [dict(key=f'{channel}.{key}', event=key, channel=channel, group=group, label=label,
                 enabled=True, title=title, description=description,
                 tags=[dict(key=k, label=v[0], sample=v[1]) for k,v in TAGS.items() if k in TAG_KEYS[key]])
            for key,group,label,channels,title,description in RULES
            for channel,letter in [('followup','f'),('task','t')] if letter in channels]

def validate_preferences(value):
    rows = {r['key']:r for r in catalog()}
    if not isinstance(value,dict): raise ValidationError('تنظیمات کارهای خودکار معتبر نیست.')
    for key,fields in value.items():
        if key not in rows or not isinstance(fields,dict) or set(fields)-{'enabled','title','description'}:
            raise ValidationError('نوع کار یا گزینه تنظیمات معتبر نیست.')
        if 'enabled' in fields and type(fields['enabled']) is not bool: raise ValidationError('وضعیت کار باید روشن یا خاموش باشد.')
        for name,limit in [('title',255),('description',5000)]:
            if name not in fields: continue
            text=fields[name]
            if not isinstance(text,str) or not text.strip() or len(text)>limit: raise ValidationError('عنوان و توضیح باید متن غیرخالی با طول مجاز باشند.')
            tokens=re.findall(r'#([^#]*)#',text)
            if any(t not in TAG_KEYS[rows[key]['event']] for t in tokens) or '#' in re.sub(r'#[^#]*#','',text): raise ValidationError('متغیر قالب ناشناخته است؛ از گزینه‌های پیشنهادی استفاده کنید.')

def work_spec(event, channel, context=None, policy=None):
    if policy is None:
        from .models import WorkflowSettings
        policy=WorkflowSettings.load()
    key=f'{channel}.{event}'
    row=next(r for r in catalog() if r['key']==key)
    overrides=getattr(policy,'automation_preferences',{}).get(key,{})
    data={**row,**overrides}
    data['enabled']=getattr(policy,'automatic_followups_enabled' if channel=='followup' else 'automatic_tasks_enabled') and data['enabled']
    values={k:str((context or {}).get(k) or '') for k in TAGS}
    for field in ['title','description']:
        data[field]=re.sub(r'#([^#]*)#',lambda m:values.get(m[1],''),data[field]).strip()[:255 if field=='title' else 5000]
    return data
