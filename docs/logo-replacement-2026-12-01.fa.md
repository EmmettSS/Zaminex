# جایگزینی لوگو — ۱ دسامبر ۲۰۲۶

درخواست: جایگزینی لوگوی قبلی با SVG ارسالی و اصلاح نمایش ورود. انجام‌شده در منبع و ساخت محلی؛ تأیید دیداری با کاربر است.

- `ZaminexF/src/assets/zaminex-logo.svg`: جایگزینی دقیق با `/run/media/sajjad/Finika/zaminex-final.svg`؛ همه شش مصرف‌کننده موجود (ورود، سایدبار، بارگذاری و سه صفحه عمومی) همان asset مشترک را می‌گیرند.
- `ZaminexF/src/features/auth/LoginPage.tsx`: اندازه لوگوی دسکتاپ از ۳۶ به ۶۴ و نشان بالای فرم از ۳۲ به ۴۸ پیکسل؛ حفظ نسبت با object-contain. فقط دو class همین نوبت تغییر کرده‌اند؛ تغییرهای قبلی فایل محفوظ‌اند.
- `ZaminexB/static/frontend/`: خروجی build تازه؛ فهرست دقیق فایل‌های ساخته/تغییریافته/حذف‌شده در [build-changes.json](data/logo-replacement-2026-12-01/build-changes.json).
- `docs/data/logo-replacement-2026-12-01/`: نسخه قبل دو منبع، hash ساخت قبل، فهرست تغییر خروجی و logs بررسی برای تحویل.
- `docs/WORK-STATUS.fa.md` و `docs/DEVELOPER-HANDOFF.fa.md`: ثبت وضعیت و تحویل؛ همین گزارش `docs/logo-replacement-2026-12-01.fa.md` نیز ساخته شد.

بررسی واقعی: XML معتبر، تطابق بایت‌به‌بایت فایل با ورودی، نبود script/foreignObject؛ ۳۲/۳۲ آزمون موجود LoginPage.submit.runtime و Sidebar موفق؛ lint و build موفق با هشدار اندازه chunk. logها در پوشه شواهد هستند. اولین تلاش اجرای آزمون به مسیر اشتباه خروجی پیش از شروع npm متوقف شد و اجرای صحیح بعدی موفق بود. مرورگر، تأیید بصری، کل suite، استقرار بیرونی، collectstatic/reload، commit/push اجرا نشدند. DB، migration، dependency و تنظیمات تغییر نکردند. فرایند فعالی باقی نیست. برای انتقال، منبع و build هماهنگ منتقل و collectstatic/reload معمول مقصد انجام شود؛ برای مشاهده محلی تازه‌سازی کامل صفحه. اسناد هم‌زمان و تغییرهای قبلی به این کار منتسب نیستند.
