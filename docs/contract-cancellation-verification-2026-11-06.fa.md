# بررسی لغو پیش‌نویس — ۶ نوامبر ۲۰۲۶

- پنج آزمون تازه بک‌اند ابتدا به علت نبود مسیر لغو شکست خوردند (چهار سناریوی اولیه؛ قید یکتایی بعداً اضافه شد). پنج آزمون نهایی پس از بازبینی موفق شدند؛ مجموعه لغو و گردش درخواست ۳۸ آزمون موفق داشت.
- آزمون‌های بک‌اند روی SQLite موقت با سازگارسازی صرفاً آزمایشی migrationهای تاریخی PostgreSQL اجرا شدند. تنظیم اصلی پروژه PostgreSQL ماند؛ تنظیم موقت در پروژه اضافه نشد. این نتیجه تأیید قفل و هم‌زمانی PostgreSQL نیست.
- مجموعه دیگر قرارداد/محتوا/الگو ۳۶ آزمون داشت: ۳۵ موفق و یک خطای ناسازگاری SQLite در test_seed_covers_all_families_without_replacing_custom_text از ContractContentTests (استفاده schema_editor در تراکنش). به‌عنوان موفق ثبت نمی‌شود.
- آزمون تازه رابط ابتدا نبود دکمه و سپس متن وضعیت سابقه لغوشده را بازتولید کرد؛ بعد از اصلاح موفق شد. اجرای نهایی چهار فایل مرتبط فرانت ۶۳ آزمون موفق داشت.
- اجرای سراسری فرانت: ۶۸۲ موفق و ۱۳ شکست در ۹۶ فایل. ارتباط علّی این شکست‌ها با تغییر حاضر اثبات نشده و همه به‌عنوان شکست باقی‌مانده ثبت‌اند:

- FAIL  src/features/activity/notificationsRecordsFilters.runtime.test.tsx > NotificationsRecordsPage filter bar > keeps the picked date, the rendered label and the request in sync
- FAIL  src/features/auth/Sidebar.test.tsx > sidebar group interactions > separates unrelated entries with a thin divider inside the expanded group
- FAIL  src/features/auth/Sidebar.test.tsx > sidebar group interactions > never opens a consultant group with a divider
- FAIL  src/features/crm/sharedContacts.runtime.test.tsx > allows a new distinct person with the same phone
- FAIL  src/features/crm/sharedContacts.runtime.test.tsx > creates the child separately and resets the form only after successful save
- FAIL  src/features/crm/sharedContacts.runtime.test.tsx > accepts Persian mobile digits and keeps the explicit shared-phone choice
- FAIL  src/features/guide/guideContent.test.ts > guide content > documents every page that appears in the sidebar
- FAIL  src/features/guide/guideContent.test.ts > guide content > documents pages that are not reachable from the sidebar
- FAIL  src/features/settings/settingsTabs.runtime.test.tsx > SettingsPage inline tabs integration > renders workflow settings and deal types directly inside SettingsPage via AppRouter without leaving Settings tabs
- FAIL  src/shared/lib/themeBundle.test.ts > built theme bundle > keeps light only surface literals out of the bundle
- FAIL  src/shared/lib/themeSurfaces.test.ts > theme aware colors > never hardcodes light surfaces without a token
- FAIL  src/shared/lib/themeSurfaces.test.ts > theme aware colors > gives every soft chip surface a dark counterpart
- FAIL  src/shared/lib/themeSurfaces.test.ts > theme aware colors > gives every colored text accent a dark counterpart

- lint و build نهایی موفق (۸٫۹۶ ثانیه)، CRM bundle: CrmPages-DwaBJW9i.js.
- makemigrations --check --dry-run: تغییر ثبت‌نشده مدل ندارد. هشدار migrationهای اعمال‌نشده مربوط به SQLite موقت خالی است. بررسی مدل‌های Django بدون مسئله؛ diff-check فایل‌های هدف با رعایت CRLF موفق.
- پس از بهینه‌کردن استفاده از prefetch طرفین، پنج آزمون لغو مجدد موفق شد. تغییر صرفاً بک‌اند بود و fingerprint فرانت تغییر نکرد.
- مرورگر طبق دستور اجرا نشد؛ commit/push/استقرار خارجی انجام نشد.
- اتصال به PostgreSQL اصلی پروژه روی localhost:5432 امتحان شد؛ ساخت socket با PermissionError errno=1 Operation not permitted مسدود است. migration اصلی اجرا نشده و داده جاری کاربران تغییر نکرده است. درخواست بعدی کاربر برای استفاده PostgreSQL ثبت شد؛ مانع مجوز محیط پابرجاست. برای فعال‌سازی باید migration روی PostgreSQL اصلی از نشست دارای دسترسی اجرا شود.
