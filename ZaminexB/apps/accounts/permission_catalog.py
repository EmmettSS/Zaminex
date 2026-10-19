PERMISSION_DEFINITIONS = (
    ("property.create", "ساخت ملک", "املاک", 10, 10),
    ("property.edit", "ویرایش ملک", "املاک", 10, 20),
    ("property.archive", "بایگانی ملک", "املاک", 10, 30),
    ("property.delete", "حذف ملک", "املاک", 10, 40),
    ("property.assign", "واگذاری ملک به کارشناس دیگر", "املاک", 10, 50),
    ("property.review", "تأیید یا رد ملک", "املاک", 10, 60),
    ("property.export", "خروجی گزارش املاک", "املاک", 10, 70),
    ("property.appraisal", "بارگذاری و حذف گزارش کارشناسی", "املاک", 10, 80),
    ("listing.create", "ساخت آگهی", "آگهی‌ها", 20, 10),
    ("listing.edit", "ویرایش آگهی", "آگهی‌ها", 20, 20),
    ("listing.assign", "واگذاری آگهی به کارشناس دیگر", "آگهی‌ها", 20, 30),
    ("listing.review", "تأیید یا رد آگهی", "آگهی‌ها", 20, 40),
    ("listing.status", "تغییر وضعیت آگهی", "آگهی‌ها", 20, 50),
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
    ("basics.manage", "مدیریت مناطق و ویژگی‌ها", "تنظیمات", 80, 20),
    ("login.settings", "تغییر روش ورود", "تنظیمات", 80, 30),
    ("profile.edit", "ویرایش پروفایل و رمز خود", "تنظیمات", 80, 40),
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
        "listing.create",
        "listing.edit",
        "listing.status",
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
    ("ADMIN", "مدیر", 10, True),
    ("RANGE_MANAGER", "مدیر رنج", 20, False),
    ("AGENT", "کارشناس", 30, False),
)
