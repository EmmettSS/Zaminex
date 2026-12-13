# اصلاح تغییر عنوان ملک — ۳۰ نوامبر ۲۰۲۶

قبل: فرم عنوان فقط در مرحله قدیمی تأیید خودکار بود؛ مسیر عادی آن را نمایش نمی‌داد و سرور پرونده تکمیل‌شده را رد می‌کرد.
بعد: کارت مستقل «تغییر عنوان ملک» زیر راهنمای مرحله، پیش از محتوای مراحل نمایش دارد. نمایش از can_edit_title سرور و مجوز property.edit می‌آید؛ حالت نامشخص اجازه نیست. مسیر اختصاصی برای مدیر دارای مجوزهای case.view،property.view،property.edit در قلمرو مدیریتی و پرونده ACTIVE یا COMPLETED مجاز است؛ قفل قرارداد، کنترل نسخه و اعتبارسنجی عنوان حفظ می‌شوند. عنوان ملک متصل و نسخه پرونده طبق تراکنش موجود هماهنگ می‌شوند؛ پرونده بازگشایی یا دوباره تکمیل نمی‌شود. نقش/مجوز واقعی کارکنان تغییر نکرد و مرحله حذف‌شده بازنگشت.

## فایل‌های منبع

- ZaminexB/apps/crm/services/supply_workflow.py: کنترل مشترک مجوز/قلمرو/وضعیت/قفل برای تغییر عنوان؛ پذیرش COMPLETED.
- ZaminexB/apps/crm/serializers.py: capability و فیلد can_edit_title از همان کنترل سرور.
- ZaminexB/apps/crm/tests/test_property_title_access.py: شش آزمون بدون DB برای کنترل دسترسی.
- ZaminexF/src/features/crm/lib/supplyDomain.ts: نوع capability.
- ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx: انتقال فرم به کارت مستقل؛ حذف فرم و دکمه قدیمی review.
- ZaminexF/src/features/crm/managerAppraisalEdit.runtime.test.tsx: سه آزمون جدید ثبت در ACTIVE/COMPLETED و پنهان‌بودن هنگام منع سرور؛ سناریوهای قبلی حفظ شدند.
- docs/WORK-STATUS.fa.md و docs/DEVELOPER-HANDOFF.fa.md: ثبت افزایشی وضعیت/تحویل.
- همین گزارش docs/property-title-access-2026-11-30.fa.md و پوشه docs/data/property-title-access-2026-11-30/: شواهد، checkpoint چهار منبع محصول، patch همان چهار منبع، لاگ و hash مسیرهای منبع و ساخت. checkpoint تست رابط قبل از تغییر تهیه نشده؛ patch آن را شامل نمی‌شود.
- ZaminexB/static/frontend: خروجی ساخت بازتولید شد؛ مسیر دقیق همه فایل‌ها در files.json. مقایسه final-build-changes.json فقط ساخت نهایی را با ساخت اول همین نوبت مقایسه می‌کند؛ حذف‌های ساخت اول مستقلاً ثبت نشده‌اند.

## بررسی و تحویل

۱۹/۱۹ تست سرور بدون DB (۶ جدید و۱۳ سیاست موجود)،۱۲/۱۲ رابط JSDOM (۳ جدید)،lint/build موفق؛ ساخت نهایی۷٫۱۲ثانیه با هشدار اندازه chunk. AST سه فایل پایتون موفق. تست‌های دسترسی جدید مجوز/قلمرو/قفل را mock می‌کنند؛ شاهد API واقعی یا تراکنش PostgreSQL نیستند. هیچ SQLite استفاده نشد؛ DB اصلی/داده/migration/تنظیم/dependency تغییر نکرد.
مرورگر در این نوبت دوباره تلاش نشد؛ منع دسترسی ثبت‌شده نوبت قبل برقرار و سایت مقصد تأیید نشده است. کلsuite/API PostgreSQL/استقرار/reload/commit/push انجام نشد. فرمان اول build از ریشه به‌علت نبود package.json شکست خورد؛ سپس از ZaminexF موفق اجرا شد. هیچ فرایند تست/ساخت فعال باقی نیست.
انتقال: منابع سرور و رابط و کل build هماهنگ منتقل، collectstatic و reload معمول سرور انجام شود؛ migration تازه ندارد. بررسی دستی کارت و ذخیره عنوان برای مدیر مجاز و منع فاقد مجوز/خارج قلمرو با کاربر؛ تأیید سراسری همه مسیرهای عنوان ادعا نمی‌شود.
