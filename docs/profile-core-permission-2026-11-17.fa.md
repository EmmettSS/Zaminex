# ویرایش اطلاعات اصلی پروفایل — ۱۷ نوامبر ۲۰۲۶

دستور نهایی کاربر: مجوز با عنوان دقیق «ویرایش اطلاعات اصلی پروفایل»،پیش‌فرض برای مدیرکل/مدیر داخلی/سیستم؛دیگران فقط مشاهده اطلاعات و ویرایش بیوگرافی. مجوز profile.edit موجود استفاده شد و مجوز موازی ساخته نشد؛خانه‌های ماتریس نقش‌های غیرقفل قابل اعطا/لغو هستند. سیستم طبق قرارداد قبلی کامل/ثابت است.

## رفتار نهایی
نام،نام خانوادگی،نام نمایشی،ایمیل،موبایل و شعبه خود کاربر فقط باprofile.editقابل تغییرند. بیوگرافی ازفیلدnotes موجود استفاده می‌کند و برایهرکاربر درپروفایل خودش مستقل ازاین مجوز قابل تغییر است. صفحهmy-profile-editدیگرتماماًبهprofile.editقفل نیست؛فقط اطلاعات اصلیreadOnlyوpayloadبیوگرافی‌تنهااست. دسترسی تغییررمز مستقل حفظ شد. نام‌کاربری،نقش،نقش‌تکمیلی،وضعیت‌فعال،تاریخ‌استخدام،فایل‌تصویر وهرکلیددیگر ازمسیرشخصی حتی باgrantرد می‌شوند؛مدیریت کارکنان دیگری همانمجوزوحوزه قبلی دارد. meوdetailخودکاربر هردوکنترل‌اند؛درخواست مخلوط غیرمجاز قبل ازsaveبه‌طورکامل403می‌شود،بیوهمذخیرهنمی‌شود. مسیرadmins/meنیزallowlistشخصی‌دارد.

فرمقبلاًشعبه واقعی را به«شعبه اصلی»تبدیل می‌کرد؛اکنونمقدار واقعی دریافتی حفظ می‌شود. شعبه با همانفیلد متنی مدل،برایدارندهgrantقابل‌ویرایش است. متنراهنماو عنوان بیوگرافی مطابق سیاست اصلاح شد؛پروفایل قبلی/بیوهاپاک نشدند.

## مسیرها و دلیل
- ZaminexB/apps/accounts/views.py: allowlist مشترک personal_profile_write_denialبرایme،detailخودکاربر وadmin/me؛مدیریت افراددیگر مستقل.
- ZaminexB/apps/accounts/permission_catalog.py:عنوان دقیق وپیش‌فرض سه نقش مجاز،حذفپیش‌فرض ازدیگران.
- ZaminexB/apps/accounts/migrations/0040_profile_core_permission.py:انتقال عنوان وgrantنقش‌ها/گروه‌های موجود؛غیرسه‌مدیر ازجمله نقش سفارشی قدیمی حذفgrantمی‌شوند و بعداًماتریس قابل‌اعطااست؛reverse noop،برگشتکدبه‌تنهاییgrantهایقدیم رابرنمی‌گرداند.
- ZaminexB/apps/accounts/test_profile_core_permission.py:۸آزمون تازه بیو،حفاظت اتمیک دوآدرس،grant/revoke،فیلدهایاداری ممنوع،عنوان/پیش‌فرض وDBگروه‌ها.
- ZaminexB/apps/accounts/tests.py:آزمونقدیمیtest_patch_meصریحاًgrantمی‌گیردتاویرایش‌مجازراهمچنانآزمون‌کند؛حذف/skipنشد.
- ZaminexF/src/features/profile/pages/MyProfilePage.tsx:readOnlyبرحسبcan،payloadفقطبیو،حفظشعبهواقعی،متنراهنما.
- ZaminexF/src/features/profile/profileCorePermission.runtime.test.tsx:دوحالتgranted/بدونgrantباassertreadOnlyوpayloadواقعی‌ذخیره.
- ZaminexF/src/shared/lib/permissions.tsx:برداشتنقفل‌کامل‌صفحه‌ویرایش‌برای‌بیوگرافی.
- ZaminexF/src/features/guide/guideContent.ts:شرح‌پذیرش‌پروفایل‌طبق‌مجوزاطلاعات‌اصلی.
- DESIGN.md:قراردادافزایشی؛docs/WORK-STATUS.fa.mdوdocs/DEVELOPER-HANDOFF.fa.mdواین‌گزارش:وضعیت/تحویل.
- ZaminexB/static/frontend/:buildهماهنگ؛فهرست‌دقیق‌مسیرهاوهش‌درdocs/data/profile-core-permission-2026-11-17/build-files.json؛ساخت‌تمام‌منبع‌جاری‌راشامل‌است،تغییرهای‌قبلی/هم‌زمان‌به‌این‌درخواست‌نسبت‌داده‌نشدند.

## بررسی‌ها و فعال‌سازی
قرمز:۵شکستاز۶بک‌اند؛دوفرانت‌پس‌اصلاحimportآزمون‌به‌علتreadOnly/شعبه‌واقعی‌شکستند. خطایimportاجرای‌اول‌اصلاح‌شد؛نتیجه‌آن‌به‌محصول‌نسبت‌داده‌نشد. سبزاول۶بک‌اند/۲فرانت؛نهایی۳۸/۳۸بک‌اند(۸جدید،ConsultantProfileViewSetTests،AdminProfileApiTests،SettingsRolePolicyTests)رویDBمستقلtest_zaminex_ranges_1117در55441؛۸۴/۸۴فرانت‌در۵فایل(پروفایل،سیاست‌تنظیمات،navPages،دو‌راهنما). npm run buildشاملlintموفق؛Vite۷٫۹۳ثانیه‌موفق،هشدارchunkباقی. ASTچهارفایلPythonوdiff--checkمنابع‌تغییرکرده‌موفق. هشدارlocale/pg_trgmDBتست‌باقی؛هشدارساخت‌قدیمی‌پیش‌ازbuildبود. ممیزی‌ایستای‌فرانت۸۹یافته‌سراسری/بدون‌یافته‌درسه‌منبع‌محصول‌تغییرکرده؛خروجی۲وعدم‌تأیید‌سراسری،baselineجدااجرانشد. مرورگر/تأییددیداری/کلsuite/ typecheckجدااجرانشدند.

پسازbackupموفقDBدرbackups/profile-core-permission-20261117/before.dumpوsnapshotgrantقبلدرprofile-grants-before.jsonهمانپوشه(فایل‌ها600وپوشه700،منتشرنشوند)،planفقطaccounts0040بررسی‌وmigrationدرDBمحلی‌با‌موفقیت‌اعمال‌شد. این‌migrationgrantواقعی‌گروه‌ها/نقش‌ها‌راتغییر‌داد؛داده‌هویتی/بیو‌کاربران‌تغییر‌نکرد. سرویس‌همان‌پوشه/فرمان/محیط‌ازPID588644به678816روی8001reload؛پس۱۰ثانیهSIGTERM،SIGKILLقبلی‌لازم‌شد. لاگ‌زندهtmp/profile-core-runtime.logخارج‌شواهدتحویل‌است. HTTPزنده‌با‌نشست‌موقت‌مدیرسیستم:matrix200،عنوان‌دقیق،ADMIN/GENERAL_MANAGER/INTERNAL_MANAGERروشن،RANGE_MANAGER/AGENT/FINANCEخاموش. نشست‌درفinallyحذف؛اطلاعات‌ورود/کلید/کوکی‌ثبت‌نشد. جزئیات‌شواهد‌درdocs/data/profile-core-permission-2026-11-17/. هیچ‌آزمون/ساخت‌فعالی‌باقی‌نیست؛سرویس‌برنامه‌فعال‌است. config/وابستگی/worker/commit/push/استقرار‌بیرونی‌انجام‌نشد.

## انتقال و ادامه
منبع‌وbuild/manifestهماهنگ‌منتقل،backup/planوaccounts0040درمقصد‌اعمال،سپسASGIreloadشود. migrationبرگشت‌خودکارgrantندارد؛بازگردانی‌مجوزها‌ازsnapshotبه‌تصمیم‌صریح‌نیاز‌دارد. پذیرش‌دیداری‌با‌کاربر؛تازه‌سازی‌کامل‌صفحه. وضعیت‌کارهای‌هم‌زمان‌بدون‌شاهد‌تغییر‌نکرد.
