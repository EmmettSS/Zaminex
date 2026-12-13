# شماره نیاز و چیدمان کارت‌های تطبیق — ۳ دسامبر ۲۰۲۶

درخواست کاربر: تفکیک دو نیاز هم‌نوع در مدیریت ارجاع، چیدمان یکسان دکمه‌های کارت‌ها و حفظ شماره اصلی نیاز برای کارشناس دارای دسترسی به فقط یکی از نیازها.

قبل: مدیریت ارجاع مستقل preferences نداشت و شماره حذف می‌شد؛ شماره تب‌های تطبیق از فهرست محدود همان حساب ساخته می‌شد. دکمه‌ها بسته به طول متن بین کنار عنوان و ردیف بعد جابه‌جا می‌شدند.
بعد: خروجی preferences شماره اصلی بر اساس ترتیب شناسه‌های نیاز همان درخواست را پیش از محدودسازی نمایشی محاسبه می‌کند؛ فقط شماره به ردیف‌های مجاز افزوده می‌شود، جزئیات نیازهای دیگر برنمی‌گردد. جست‌وجوی شماره‌ها یک query گروهی برای مجموعه ورودی serializer است، نه query برای هر نیاز/محله. شماره در عنوان/شرح ارجاع، خلاصه نیاز و تب تطبیق مصرف می‌شود. مدیریت ارجاع preferences موجود صفحه را می‌گیرد و برای داده‌های قدیمی فاقد آن، ترتیب شناسه‌ها fallback است. دکمه‌های همه کارت‌های MatchPanel ردیف مستقل زیر اطلاعات با تراز یکسان دارند.

## فایل‌های سورس همین نوبت
- `ZaminexB/apps/crm/serializers.py` — افزودن need_number فقط در خروجی ردیف مجاز، با ترتیب اصلی درخواست
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx` — انتقال preferences و شماره اصلی تب تطبیق
- `ZaminexF/src/features/crm/inquiryResponsibility.runtime.test.tsx` — به‌روزرسانی انتظار برچسب ارجاع؛ آزمون حساب دارای فقط نیاز دوم در rangeRoutes
- `ZaminexF/src/features/crm/components/RangeRoutesPanel.tsx` — دریافت preferences موجود بدون درخواست اضافه
- `ZaminexF/src/features/crm/components/InquiryNeedsSummary.tsx` — حفظ شماره اصلی در خلاصه
- `ZaminexF/src/features/crm/needsRoutingEdit.runtime.test.tsx` — به‌روزرسانی انتظار برچسب ارجاع؛ آزمون حساب دارای فقط نیاز دوم در rangeRoutes
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` — انتقال preferences و شماره اصلی تب تطبیق
- `ZaminexF/src/features/crm/components/MatchPanel.tsx` — ردیف ثابت دکمه‌ها مستقل از طول عنوان
- `ZaminexF/src/features/crm/rangeRoutes.runtime.test.tsx` — به‌روزرسانی انتظار برچسب ارجاع؛ آزمون حساب دارای فقط نیاز دوم در rangeRoutes
- `ZaminexF/src/features/crm/lib/commercialDomain.ts` — قرارداد اختیاری need_number
- `ZaminexF/src/features/crm/components/useSavedNeedsRouting.tsx` — مصرف شماره اصلی و نمایش نیاز کنار رنج
- `ZaminexB/apps/crm/tests/test_need_numbering.py` — دو آزمون حفظ شماره نیاز دوم و جداسازی شمارش درخواست‌ها

## بررسی و فعال‌سازی
- ۸۶ آزمون frontend در ۶ فایل گذشت:۴۷ در tests.log و۳۹ در related-tests.log. نام فیلتر inquirySameTypeNeeds فایل منطبق نداشت و آزمون مستقلی با این نام ادعا نمی‌شود.
- دو آزمون SimpleTestCase بک‌اند بدون ساخت/تغییر دیتابیس گذشت؛ محدودیت: تست کامل PostgreSQL و کل مجموعه اجرا نشد.
- lint/build گذشت؛ هشدار اندازه chunk باقی است. collectstatic موفق. check نهایی صفرخطا/صفرساکت؛ هشدار قدیمی‌بودن build در اجرای زودتر دو تست، با build نهایی رفع شد.
- detector دو کامپوننت تغییرکرده نتیجه [] داد؛ تأیید مرورگری نیست. مرورگر به دستور کاربر اجرا نشد.
- سرویس محلی۸۰۰۱ با همان command/env از498774به512144 بارگذاری مجدد شد؛ توقف عادی پس۱۲ثانیه کامل نشد، فقطPIDتطبیق‌شده خاتمه یافت. دارایی main-C7gZVyof.js مستقیم بدون proxy پاسخ۲۰۰ داد.
- schema/migration/dependency/داده عملیاتی و مجوزها تغییر نکرد. خروجی ساخت و static جمع‌آوری‌شده به‌روزرسانی شد؛ فهرست مسیرها در build-files.json. deploy بیرونی/commit انجام نشد.

## شواهد و تحویل
همه شواهد در `docs/data/need-label-layout-2026-12-03/`: before نسخه پیش از اصلاح فایل‌های همین نوبت، source-manifest.json فهرست سورس، changes.patch فقط اختلاف این نوبت با snapshot؛ logs تست/build/collectstatic/check، design-scan.json، health.json، runtime-reload.json، ابزار reload_local.py برای ثبت فعال‌سازی محلی و build-files.json فهرست خروجی ساخت. دو سند مرکزی و همین گزارش نیز ویرایش/ایجاد شدند. تغییرهای قبلی مخزن به این کار نسبت داده نشده‌اند.

برای انتقال: سورس‌های manifest را با حفظ تغییرهای هم‌زمان منتقل و frontend را build/collectstatic و backend را reload کنید. migration لازم نیست. ابزار reload_local.py وابسته به محیط محلی است و اسکریپت استقرار نیست. تست دستی باقی‌مانده: درخواست دو نیاز هم‌نوع، واگذاری جدا، بازکردن از حساب کارشناس نیاز دوم و تطبیق شماره۲ در تب/ارجاع/خلاصه؛ چیدمان کارت کوتاه و بلند. این اصلاح شماره ذخیره‌شده دائمی نمی‌سازد؛ در صورت حذف خود یک نیاز، ترتیب نیازهای باقی‌مانده مبنای شماره است.
