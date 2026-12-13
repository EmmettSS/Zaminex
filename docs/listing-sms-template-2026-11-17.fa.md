# قالب عنوان پیامک مالکین عرضه — ۱۷ نوامبر ۲۰۲۶

## خواسته و رفتار

در تنظیمات اعلانات، زیر پیامک فعال‌شدن عرضه، کادر «قالب عنوان پیامک مالکین عرضه» و چهار دکمه نوع معامله، نوع ملک، متراژ و محله اضافه شد. هر دکمه تگ را در محل نشانگر یا جای متن انتخاب‌شده درج می‌کند. ذخیره با دکمه موجود «ذخیره تنظیمات اعلانات» انجام می‌شود. پیش‌نمایش نمونه و تعداد نویسه نمونه نمایش داده می‌شود؛ داده واقعی هر ملک ممکن است بلندتر باشد.

قبلاً TITLE از عنوان کامل فایل می‌آمد. اکنون برای رویدادهای جدید، خروجی قالب در TITLE صف ذخیره می‌شود. پیش‌فرض کوتاه `#deal_type#` است؛ مثلاً «فروش». قالب ترکیبی نمونه: `#deal_type#، #property_type#، #area# متر، #region#`. نام نمایشی فارسی تعاریف پویا مصرف می‌شود؛ نوع ملک و محله قدیمی در نبود مرجع جایگزین‌اند. متراژ ارقام فارسی دارد. تگ ناشناخته و قالب خالی یا بیش از ۵۰۰ نویسه رد می‌شود. قالب فقط جایگذاری متنی دارد و کد اجرا نمی‌کند.

گیرندگان مالک، حذف شماره تکراری، زمان اولین فعال‌شدن و کنترل تازگی رویداد عوض نشد. پارامتر شرکت پیامکی همچنان TITLE است؛ محدودیت فعلی طول هر سرویس حفظ شده و متن قطع نمی‌شود. قالب ذخیره‌شده روی صف‌های قبلی اثر ندارد؛ پیامک ناموفق قبلی خودکار بازفرستاده نمی‌شود. ارسال واقعی در این نوبت انجام نشد.

## فایل‌های همین نوبت

- `ZaminexB/apps/crm/listing_sms_template.py`: اعتبارسنجی و جایگذاری چهار تگ.
- `ZaminexB/apps/crm/models.py`: فیلد قالب و اعتبارسنجی مدل.
- `ZaminexB/apps/crm/migrations/0045_listing_sms_title_template.py`: افزودن ستون با پیش‌فرض کوتاه؛ هنوز اعمال نشده.
- `ZaminexB/apps/crm/serializers.py`: خواندن/نوشتن و خطای فارسی قالب در API.
- `ZaminexB/apps/crm/views.py`: پذیرش فیلد در اعلانات و حفظ الزام notification.manage در مسیر عمومی تنظیمات.
- `ZaminexB/apps/crm/services/sms_notifications.py`: ثبت خروجی قالب در TITLE صف مالکین.
- `ZaminexB/apps/crm/tests/test_listing_sms_template.py`: آزمون مستقل جایگذاری، fallback، اعتبارسنجی serializer و صف چندمالک بدون DB/شبکه.
- `ZaminexB/apps/crm/tests/test_listing_owner_sms.py`: تطبیق انتظار TITLE با پیش‌فرض جدید؛ این آزمون DB اجرا نشده.
- `ZaminexB/apps/crm/tests/test_system_notification_settings.py`: سناریوی ذخیره/بازیابی/مجوز/تگ نامعتبر؛ این آزمون DB اجرا نشده.
- `ZaminexF/src/features/settings/components/SystemNotificationsSettings.tsx`: کادر، دکمه‌های درج، پیش‌نمایش و ذخیره در فرم موجود.
- `ZaminexF/src/features/settings/systemNotifications.runtime.test.tsx`: آزمون درج در محل نشانگر و ذخیره قالب و وضعیت پاک فرم.
- `ZaminexB/static/frontend/`: build هماهنگ؛ مسیر دقیق همه خروجی‌های ساخته/ویرایش/حذف‌شده با hash قبل/بعد در `docs/data/listing-sms-template-2026-11-17/build-changes.json` است. ساخت همه منبع جاری را شامل است؛ تغییرهای قبلی و هم‌زمان به این درخواست نسبت داده نمی‌شوند.
- `docs/WORK-STATUS.fa.md` و `docs/DEVELOPER-HANDOFF.fa.md`: ثبت وضعیت و تحویل؛ این گزارش و شواهد `docs/data/listing-sms-template-2026-11-17/` نیز ساخته شدند.

## نتیجه بررسی واقعی و ادامه

۷/۷ آزمون مستقل سرور شامل پنج آزمون قابلیت و دو آزمون transport/timeout موفق؛ ۶/۶ آزمون فایل رابط موفق. lint و build موفق، Vite در ۶٫۹۲ ثانیه؛ هشدار اندازه chunk باقی است. AST نه فایل پایتون و whitespace مسیرهای تغییر موفق. بررسی ساخت migration می‌گوید تغییر مدل ثبت‌نشده‌ای در crm نیست؛ بررسی تاریخچه DB در دسترس نبود. خروجی‌ها: backend-unit.log، frontend-tests.log، build.log، migration-check.log، checks.txt، build-before.json و build-changes.json در پوشه شواهد بالا.

اتصال TCP و سوکت محلی PostgreSQL در این محیط برقرار نشد. اجرای اولیه manage.py test پیش از تست به database.E001 خورد؛ سپس تست‌های مستقل با unittest و django.setup بدون دورزدن کنترل DB در محصول اجرا شدند. ذخیره واقعی API، تست‌های یکپارچه DB، migration، مرورگر و پیامک واقعی تأیید نشده‌اند. فرایند تست یا build فعال باقی نیست. وابستگی، تنظیمات محیط، داده قبلی، سرویس و worker تغییر نکرد؛ commit/push/استقرار انجام نشد.

برای فعال‌سازی، پیش از اجرای کد تازه در محیط دارای PostgreSQL، از داخل `ZaminexB` فرمان `venv/bin/python manage.py migrate` اجرا شود، سپس بک‌اند و worker پیامک با کد تازه بارگذاری شوند. migration تازه فقط یک ستون تنظیمات اضافه می‌کند؛ migrationهای معوق دیگر باید جدا در مقصد بررسی شوند. منبع و build هماهنگ انتقال یابند. آزمون‌های DB پیشنهادی: `apps.crm.tests.test_listing_owner_sms` و `apps.crm.tests.test_system_notification_settings` با PostgreSQL آزمایشی مستقل؛ سپس پذیرش دستی توسط کاربر. وضعیت نهایی: پیاده‌سازی و build آماده؛ فعال‌سازی DB مسدود به دسترسی محیط است.
