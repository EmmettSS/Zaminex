PERMISSION_DEFINITIONS = (
    ("property.create", "ساخت ملک", "املاک", 10, 10),
    ("property.edit", "ویرایش ملک", "املاک", 10, 20),
    ("property.archive", "بایگانی ملک", "املاک", 10, 30),
    ("property.delete", "حذف ملک", "املاک", 10, 40),
    ("property.assign", "واگذاری ملک به کارشناس دیگر", "املاک", 10, 50),
    ("property.review", "تأیید یا رد ملک", "املاک", 10, 60),
    ("property.export", "خروجی گزارش املاک", "املاک", 10, 70),
    ("property.appraisal", "بارگذاری و حذف گزارش کارشناسی", "املاک", 10, 80),
    ("property_file.create", "ساخت فایل", "فایل‌ها", 20, 10),
    ("property_file.edit", "ویرایش فایل", "فایل‌ها", 20, 20),
    ("property_file.assign", "واگذاری فایل به کارشناس دیگر", "فایل‌ها", 20, 30),
    ("property_file.review", "تأیید یا رد فایل", "فایل‌ها", 20, 40),
    ("property_file.status", "تغییر وضعیت فایل", "فایل‌ها", 20, 50),
    ("followup.manage", "ثبت و ویرایش پیگیری", "پیگیری‌ها", 30, 10),
    ("task.manage", "ساخت و ویرایش وظیفه", "وظایف", 40, 10),
    ("consultant.manage", "افزودن، ویرایش و حذف کارشناس", "کارشناسان", 50, 10),
    ("consultant.analytics", "مشاهده تحلیل کارشناسان", "کارشناسان", 50, 20),
    ("ticket.view_all", "مشاهده همه تیکت‌های رنج", "تیکت‌ها", 60, 10),
    ("ticket.export", "خروجی CSV تیکت‌ها", "تیکت‌ها", 60, 20),
    ("activity.view", "مشاهده گزارش فعالیت", "گزارش‌ها", 70, 10),
    ("activity.delete", "حذف گزارش فعالیت", "گزارش‌ها", 70, 20),
    ("analytics.view", "مشاهده داشبورد و تحلیل‌ها", "گزارش‌ها", 70, 30),
    ("company.edit", "ویرایش اطلاعات شرکت", "تنظیمات", 80, 10),
    ("basics.manage", "مدیریت مناطق و ویژگی‌ها", "اطلاعات پایه", 80, 20),
    ("login.settings", "تغییر روش ورود", "تنظیمات", 80, 30),
    ("profile.edit", "ویرایش اطلاعات اصلی پروفایل", "تنظیمات", 80, 40),
)

PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)

AGENT_PERMISSIONS = frozenset(
    {
        "property.create",
        "property.edit",
        "property.archive",
        "property.delete",
        "property.export",
        "property.appraisal",
        "property_file.create",
        "property_file.edit",
        "property_file.status",
        "followup.manage",
        "task.manage",
        "profile.edit",
    }
)

RANGE_MANAGER_PERMISSIONS = frozenset(
    code
    for code in PERMISSION_CODES
    if code not in {"company.edit", "basics.manage", "login.settings"}
)

ADMIN_PERMISSIONS = frozenset(PERMISSION_CODES)

DEFAULT_ROLE_PERMISSIONS = {
    "ADMIN": ADMIN_PERMISSIONS,
    "RANGE_MANAGER": RANGE_MANAGER_PERMISSIONS,
    "AGENT": AGENT_PERMISSIONS,
}

ROLE_DEFINITIONS = (
    ("ADMIN", "مدیر سیستم", 10, True),
    ("RANGE_MANAGER", "مدیر رنج", 20, False),
    ("AGENT", "کارشناس", 30, False),
)

CRM_PERMISSION_DEFINITIONS = (
    ("contact.view", "مشاهده اشخاص", "اشخاص", 15, 10),
    ("contact.manage", "ایجاد و ویرایش اشخاص", "اشخاص", 15, 20),
    ("case.view", "مشاهده پرونده‌های ثبت", "پرونده‌ها", 16, 10),
    ("case.create", "ثبت سرنخ و پرونده اولیه", "پرونده‌ها", 16, 20),
    ("case.accept_lead", "پذیرش اولیه سرنخ", "پرونده‌ها", 16, 30),
    ("case.reopen", "بازگشایی اصلاح پرونده", "پرونده‌ها", 16, 41),
    ("case.assign_owner", "تغییر مسئول پرونده", "پرونده‌ها", 16, 42),
    ("case.assign_appraiser", "تغییر کارشناس پرونده", "پرونده‌ها", 16, 43),
    ("case.assign", "ارجاع و تغییر مسئول پرونده", "پرونده‌ها", 16, 40),
    ("case.appraise", "کارشناسی و تکمیل پرونده", "پرونده‌ها", 16, 50),
    ("property.review_decide", "تأیید یا برگشت ملک", "پرونده‌ها", 16, 60),
    ("inquiry.view", "مشاهده درخواست‌های متقاضی", "متقاضی", 17, 10),
    ("inquiry.manage", "مدیریت نیاز متقاضی", "متقاضی", 17, 20),
    ("introduction.manage", "ثبت معرفی فایل", "متقاضی", 17, 30),
    ("inquiry.share", "مدیریت لینک معرفی متقاضی", "متقاضی", 17, 35),
    ("viewing.manage", "مدیریت بازدید مشتری", "متقاضی", 17, 40),
    ("deal.manage", "مدیریت مذاکره", "معامله", 18, 10),
    ("pipeline.view", "مشاهده کاریز عملیات", "پرونده‌ها", 16, 70),
    ("scope.view", "مشاهده رنج‌ها و اعضا", "رنج‌ها", 19, 10),
    ("scope.create", "ثبت رنج", "رنج‌ها", 19, 20),
    ("scope.edit", "ویرایش رنج و اعضا", "رنج‌ها", 19, 30),
    ("scope.delete", "حذف رنج", "رنج‌ها", 19, 40),
    ("dealtype.manage", "مدیریت انواع معامله و نسخه‌ها", "تنظیمات", 80, 50),
    ("contract.manage", "مدیریت قراردادها", "قرارداد", 85, 10),
    ("finance.view", "مشاهده مالی و کمیسیون", "مالی", 90, 10),
    ("finance.manage", "مدیریت کمیسیون و وجوه", "مالی", 90, 20),
    ("finance.policy", "مدیریت سیاست کمیسیون", "مالی", 90, 30),
)

PERMISSION_DEFINITIONS = PERMISSION_DEFINITIONS + CRM_PERMISSION_DEFINITIONS
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)

FINANCE_PERMISSIONS = frozenset({"finance.view", "finance.manage", "profile.edit"})

DEFAULT_ROLE_PERMISSIONS = {
    **DEFAULT_ROLE_PERMISSIONS,
    "ADMIN": frozenset(PERMISSION_CODES),
    "RANGE_MANAGER": frozenset(
        code
        for code in PERMISSION_CODES
        if code not in {"company.edit", "basics.manage", "login.settings", "dealtype.manage", "contract.manage", "finance.policy", "scope.create", "scope.edit", "scope.delete"}
    ),
    "AGENT": AGENT_PERMISSIONS
    | {
        "contact.view",
        "contact.manage",
        "case.view",
        "case.create",
        "case.appraise",
        "inquiry.view",
        "inquiry.manage",
        "introduction.manage",
        "inquiry.share",
        "viewing.manage",
        "deal.manage",
        "pipeline.view",
    },
    "FINANCE": FINANCE_PERMISSIONS,
}

ROLE_DEFINITIONS = ROLE_DEFINITIONS + (("FINANCE", "مالی", 40, False),)

FOUNDATION_PERMISSION_DEFINITIONS = (
    ("staff.manage", "مشاهده فهرست کارکنان", "کارکنان", 50, 30),
    ("property.view", "مشاهده املاک مجاز", "املاک", 10, 5),
    ("listing.view", "مشاهده فایل‌های عرضه", "فایل‌ها", 20, 5),
    ("listing.create", "ایجاد فایل عرضه", "فایل‌ها", 20, 60),
    ("listing.edit", "ویرایش فایل عرضه", "فایل‌ها", 20, 70),
    ("listing.status", "تغییر وضعیت عرضه", "فایل‌ها", 20, 80),
    ("introduction.view", "مشاهده معرفی‌ها", "متقاضی", 17, 50),
    ("viewing.view", "مشاهده بازدیدها", "متقاضی", 17, 60),
    ("deal.view", "مشاهده مذاکرات", "معامله", 18, 20),
    ("contract.view", "مشاهده صف قرارداد", "قرارداد", 85, 20),
    ("ticket.view", "مشاهده تیکت‌های مرتبط", "تیکت‌ها", 60, 30),
    ("ticket.create", "ثبت تیکت", "تیکت‌ها", 60, 40),
    ("report.view", "مشاهده گزارش‌های مجاز", "گزارش‌ها", 70, 40),
)
PERMISSION_DEFINITIONS += FOUNDATION_PERMISSION_DEFINITIONS
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {
    **DEFAULT_ROLE_PERMISSIONS,
    "ADMIN": frozenset(PERMISSION_CODES),
    "RANGE_MANAGER": DEFAULT_ROLE_PERMISSIONS["RANGE_MANAGER"] | {"property.view", "listing.view", "listing.create", "listing.edit", "listing.status", "introduction.view", "viewing.view", "deal.view", "ticket.view", "ticket.create", "report.view"},
    "AGENT": DEFAULT_ROLE_PERMISSIONS["AGENT"] | {"property.view", "listing.view", "listing.create", "listing.edit", "listing.status", "introduction.view", "viewing.view", "deal.view", "ticket.view", "ticket.create"},
    "FINANCE": FINANCE_PERMISSIONS | {"report.view"},
}

# Management roles have global data scope but never implicit system privileges.
MANAGEMENT_PERMISSION_DEFINITIONS = (
    ("role.manage", "مدیریت نقش‌ها و اعطای دسترسی", "دسترسی‌ها", 81, 10),
    ("workflow.manage", "مدیریت تنظیمات گردش کار", "تنظیمات", 80, 60),
    ("contract_template.manage", "مدیریت قالب‌های قرارداد", "تنظیمات", 80, 70),
    ("notification.manage", "مدیریت قواعد اعلان", "تنظیمات", 80, 80),
)
PERMISSION_DEFINITIONS += MANAGEMENT_PERMISSION_DEFINITIONS
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
BASE_DATA_PERMISSIONS = frozenset({"basics.manage", "dealtype.manage", "contract_template.manage"})
SYSTEM_ONLY_PERMISSIONS = frozenset({"role.manage"})
INTERNAL_RESTRICTED_PERMISSIONS = frozenset(
    code for code in PERMISSION_CODES if code.startswith(("contract.", "finance."))
)
GENERAL_MANAGER_PERMISSIONS = frozenset(PERMISSION_CODES) - BASE_DATA_PERMISSIONS - SYSTEM_ONLY_PERMISSIONS
INTERNAL_MANAGER_PERMISSIONS = GENERAL_MANAGER_PERMISSIONS - INTERNAL_RESTRICTED_PERMISSIONS
DEFAULT_ROLE_PERMISSIONS = {
    **DEFAULT_ROLE_PERMISSIONS,
    "ADMIN": frozenset(PERMISSION_CODES),
    "GENERAL_MANAGER": GENERAL_MANAGER_PERMISSIONS,
    "INTERNAL_MANAGER": INTERNAL_MANAGER_PERMISSIONS,
}
ROLE_DEFINITIONS += (
    ("GENERAL_MANAGER", "مدیر کل", 11, False),
    ("INTERNAL_MANAGER", "مدیر داخلی", 12, False),
)


# Deliberately opt-in for all editable roles; system managers retain all permissions.
PERMISSION_DEFINITIONS += (("consultant.password_reset", "تغییر رمز کارمندان", "کارکنان", 50, 40),)
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {**DEFAULT_ROLE_PERMISSIONS, "ADMIN": frozenset(PERMISSION_CODES)}

RANGE_WRITE_PERMISSIONS = frozenset({"scope.create", "scope.edit", "scope.delete"})

# Technical configuration is never granted through business notification rules.
SETTINGS_PERMISSION_DEFINITIONS = (
    ("sms.archive", "مشاهده آرشیو پیامک‌ها", "تنظیمات", 80, 81),
    ("sms.manage", "مدیریت فنی سرویس پیامک", "تنظیمات", 80, 82),
    ("system.status", "مشاهده وضعیت ورود و پیامک", "تنظیمات", 80, 83),
)
PERMISSION_DEFINITIONS += SETTINGS_PERMISSION_DEFINITIONS
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
SYSTEM_ONLY_PERMISSIONS |= {"sms.manage", "login.settings"}
BUSINESS_SETTINGS_PERMISSIONS = frozenset({"company.edit", "workflow.manage", "notification.manage"})
GENERAL_MANAGER_PERMISSIONS = (GENERAL_MANAGER_PERMISSIONS - SYSTEM_ONLY_PERMISSIONS) | {"sms.archive", "system.status"}
INTERNAL_MANAGER_PERMISSIONS = INTERNAL_MANAGER_PERMISSIONS - SYSTEM_ONLY_PERMISSIONS
DEFAULT_ROLE_PERMISSIONS = {
    **DEFAULT_ROLE_PERMISSIONS,
    "ADMIN": frozenset(PERMISSION_CODES),
    "GENERAL_MANAGER": GENERAL_MANAGER_PERMISSIONS,
    "INTERNAL_MANAGER": INTERNAL_MANAGER_PERMISSIONS | {"sms.archive"},
}

# Biography editing is personal and independent of core identity editing.
DEFAULT_ROLE_PERMISSIONS = {
    role: (codes | {"profile.edit"} if role in {"ADMIN", "GENERAL_MANAGER", "INTERNAL_MANAGER"} else codes - {"profile.edit"})
    for role, codes in DEFAULT_ROLE_PERMISSIONS.items()
}


# A single checkbox is authoritative for each supply operation. Old grants remain
# in the database for history, but must never override an explicit listing revoke.
SUPPLY_PERMISSION_ALIASES = {
    "property.review": "property.review_decide",
    "property_file.create": "listing.create",
    "property_file.edit": "listing.edit",
    "property_file.status": "listing.status",
}
PERMISSION_DEFINITIONS = tuple(
    item for item in PERMISSION_DEFINITIONS if item[0] not in {*SUPPLY_PERMISSION_ALIASES, "property_file.review"}
)
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {
    role: frozenset(code for code in codes if code not in {*SUPPLY_PERMISSION_ALIASES, "property_file.review"})
    for role, codes in DEFAULT_ROLE_PERMISSIONS.items()
}

# Additive catalog only: never translate or reseed existing employee grants.
AUDIT_PERMISSION_DEFINITIONS = (
    ("task.view", "مشاهده وظایف مجاز", "وظایف", 40, 5),
    ("followup.view", "مشاهده پیگیری‌های مجاز", "پیگیری‌ها", 30, 5),
    ("staff.create", "ایجاد کارمند", "کارکنان", 50, 11),
    ("staff.status", "فعال یا غیرفعال‌کردن کارمند", "کارکنان", 50, 12),
    ("staff.delete", "حذف منطقی کارمند (غیرفعال‌سازی حساب)", "کارکنان", 50, 13),
    ("basics.property_types", "مدیریت نوع و کاربری ملک", "اطلاعات پایه", 80, 21),
    ("basics.attributes", "مدیریت ویژگی‌ها و اتصال فرم و جست‌وجو", "اطلاعات پایه", 80, 22),
    ("channels.publish", "مدیریت کانال‌های انتشار", "اطلاعات پایه", 80, 23),
    ("channels.incoming", "مدیریت کانال‌های ورودی", "اطلاعات پایه", 80, 24),
)
_AUDIT_LABELS = {
    "basics.manage": "مدیریت مکان‌ها (استان، شهر و محله)",
    "consultant.manage": "ویرایش اطلاعات کارکنان مجاز",
    "consultant.analytics": "مشاهده تحلیل عملکرد کارکنان مجاز",
    "dealtype.manage": "مدیریت معامله؛ رفتار و نقش طرفین فقط مدیرکل/سیستم",
    "role.manage": "مدیریت نقش و مجوز؛ انتساب نقش کارکنان فقط مدیر سیستم",
    "task.manage": "ساخت، ویرایش، تکمیل و حذف وظایف مجاز",
    "followup.manage": "ثبت، ویرایش، تکمیل و بایگانی پیگیری مجاز",
}
PERMISSION_DEFINITIONS = tuple(
    (code, _AUDIT_LABELS.get(code, label), group, group_order, sort_order)
    for code, label, group, group_order, sort_order in PERMISSION_DEFINITIONS
) + AUDIT_PERMISSION_DEFINITIONS
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {**DEFAULT_ROLE_PERMISSIONS, "ADMIN": frozenset(PERMISSION_CODES)}

# Returned by the matrix without changing administrators' editable stored help.
PERMISSION_POLICY_NOTES = {
    "basics.manage": "در نسخه جاری فقط مکان‌ها را مدیریت می‌کند؛ نوع ملک، ویژگی و هر نوع کانال تیک مستقل دارند.",
    "consultant.manage": "در نسخه جاری فقط ویرایش اطلاعات کارمند است؛ ایجاد، وضعیت، حذف منطقی و رمز مستقل‌اند.",
    "dealtype.manage": "تنظیم رفتارها و نقش طرفین علاوه بر این تیک، عنوان مدیرکل یا مدیر سیستم می‌خواهد؛ قفل نسخه حفظ است.",
    "role.manage": "ویرایش ماتریس قابل واگذاری است؛ انتساب نقش پایه یا تکمیلی به کارکنان فقط برای مدیر سیستم مجاز است.",
    "task.manage": "مشاهده فهرست، تاریخچه و شمارش وظایف تیک task.view مستقل می‌خواهد.",
    "followup.manage": "مشاهده فهرست و شمارش پیگیری‌ها تیک followup.view مستقل می‌خواهد.",
    "consultant.analytics": "تحلیل کامل کارکنان علاوه بر این تیک، مشاهده ملک، عرضه، وظیفه، پیگیری و مذاکره را لازم دارد.",
    "report.view": "ورود به گزارش CRM؛ هر بخش تابع مجوز مشاهده موجودیت خود است. گزارش ملک به مشاهده ملک و چاپ/CSV به خروجی ملک هم نیاز دارد.",
}


# Explicitly opt-in for editable roles; existing grants remain unchanged.
PERMISSION_DEFINITIONS += (("numbering.manage", "مدیریت پیشوند شماره‌گذاری", "تنظیمات", 80, 11),)
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {**DEFAULT_ROLE_PERMISSIONS, "ADMIN": frozenset(PERMISSION_CODES)}
PERMISSION_POLICY_NOTES["numbering.manage"] = "مشاهده و تغییر پیشوند مشترک ملک، پرونده، متقاضی، قرارداد و تیکت؛ فقط شماره‌های تازه تغییر می‌کنند. شمارنده و شماره‌های قبلی حفظ می‌شوند."


PERMISSION_DEFINITIONS += (("staff.username", "تغییر نام کاربری کارکنان", "کارکنان", 30, 45),)
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {**DEFAULT_ROLE_PERMISSIONS, "ADMIN": frozenset(PERMISSION_CODES)}
PERMISSION_POLICY_NOTES["staff.username"] = "فقط مدیر سیستم می‌تواند نام ورود کارمند در قلمرو مجاز را از گزینه مستقل تغییر دهد؛ سایر اطلاعات و رمز تغییر نمی‌کنند."


# Independently grantable; only the system role starts with this new permission.
PERMISSION_DEFINITIONS += (("automation.manage", "مدیریت پیگیری‌ها و وظایف خودکار", "تنظیمات", 80, 85),)
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {**DEFAULT_ROLE_PERMISSIONS, "ADMIN": frozenset(PERMISSION_CODES)}
PERMISSION_POLICY_NOTES["automation.manage"] = "تغییر متن، فعال‌بودن و ساخت پیگیری‌ها و وظایف خودکار؛ پیش‌فرض فقط مدیر سیستم، قابل اعطا و لغو از همین جدول."

PERMISSION_DEFINITIONS += (("ai.manage", "مدیریت تنظیمات هوش مصنوعی", "تنظیمات", 80, 86),)
PERMISSION_CODES = tuple(item[0] for item in PERMISSION_DEFINITIONS)
DEFAULT_ROLE_PERMISSIONS = {**DEFAULT_ROLE_PERMISSIONS, "ADMIN": frozenset(PERMISSION_CODES)}
PERMISSION_POLICY_NOTES["ai.manage"] = "تعیین محل‌های تحلیل ملک و کارمندان و فاصله تحلیل مجدد؛ پیش‌فرض فقط مدیر سیستم، قابل واگذاری از دسترسی‌ها. مجوز مشاهده داده یا تحلیل را اضافه نمی‌کند."
