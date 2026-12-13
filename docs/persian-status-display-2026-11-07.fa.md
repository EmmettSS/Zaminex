# فارسی‌سازی وضعیت‌های سیستمی — ۷ نوامبر ۲۰۲۶

درخواست کاربر: رفع completed در جزئیات پیگیری و بررسی موارد مشابه انگلیسی. علت: کارت دقیق از statusLabel یا status خام استفاده می‌کرد؛ فهرست از نشان مشترک ترجمه‌شده. اکنون مالک مشترک StatusBadge تابع persianStatus دارد؛ وضعیت شناخته‌شده ترجمه و وضعیت انگلیسی ناشناخته «وضعیت نامشخص» می‌شود. متن فارسی موجود حفظ است. نتیجه واقعی در کارت دقیق نیز نشان داده می‌شود؛ تکرار «ثبت‌کننده نامشخص» در کارت فهرست حذف شد؛ برای داده تاریخی سازنده حدس زده نمی‌شود. نتیجه ثابت قدیمی پیگیری بازنویسی نشد.

بررسی مشابه در اعلان/وظیفه، اشخاص، تیکت ملک، تنظیم نسخه قرارداد و fallback وضعیت/مرحله قرارداد، پرونده ملک، ثبت ملک، مذاکره و معرفی انجام شد؛ موارد خام پیدا‌شده اصلاح شدند. دامنه بررسی، کدهای وضعیت/مرحله قابل نمایش است؛ متن آزاد کاربر، شناسه و کد پرونده ترجمه نمی‌شوند و ادعای بررسی تمام متن‌های انگلیسی سامانه نمی‌شود.

فایل‌های محصول و آزمون و دلیل گروهی: جزء مشترک مالک ترجمه و fallback، صفحات مصرف‌کننده رفع نمایش خام، آزمون‌ها اثبات رفتار:

- `ZaminexF/src/shared/components/ui/StatusBadge.tsx`
- `ZaminexF/src/features/followups/pages/FollowUpsPage.tsx`
- `ZaminexF/src/shared/components/NotifDrawer.tsx`
- `ZaminexF/src/features/crm/pages/ContactsPage.tsx`
- `ZaminexF/src/features/properties/pages/PropertyDetail.tsx`
- `ZaminexF/src/features/crm/components/ContractSettingsManager.tsx`
- `ZaminexF/src/features/crm/pages/ContractsPage.tsx`
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`
- `ZaminexF/src/features/crm/pages/DealsPage.tsx`
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`
- `ZaminexF/src/shared/components/ui/persianStatus.test.tsx`
- `ZaminexF/src/features/followups/pages/FollowUpsPage.runtime.test.tsx`

۲۴ آزمون در سه فایل موفق؛ سه آزمون جزئیات ابتدا با وضعیت خام شکست خوردند، سپس پاس شدند. lint/build نهایی موفق؛ مرورگر، بک‌اند و کل suite اجرا نشدند. اسکن سورس شاهد بصری زنده نیست. دیتابیس/migration/وابستگی/تنظیم تغییر نکردند. خروجی کامل سورس جاری ساخته شد؛ تغییرات قبلی مخزن به این نوبت نسبت داده نمی‌شوند. فهرست دقیق خروجی در persian-status-build-files-2026-11-07.txt. commit/push/restart/deploy انجام نشد؛ انتقال سورس و خروجی کامل هم‌نسخه لازم است.
