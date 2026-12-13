# شروع کار عرضه از پنجره مدیریت ارجاع‌ها — ۲۴ نوامبر ۲۰۲۶

درخواست: وضعیت پرونده کنار عنوان مدیریت ارجاع‌ها نمایش داده شود؛ کارشناس و مدیران دارای دسترسی بتوانند بدون رفتن به صفحه دیگر، از کارت نوع معامله قیمت و شرایط عرضه را ثبت کنند. دکمه شروع کنار «مشاهده فایل» و رنگ متمایز داشته باشد.

نتیجه: وضعیت واقعی فعال/تکمیل‌شده/بسته/لغوشده/تکراری در سربرگ همان پنجره است. دکمه «شروع [نام نوع معامله]» با رنگ primary کنار لینک مشاهده قرار دارد. کلیک، فرم قیمت و شرایط نسخه خود عرضه را زیر همان کارت باز می‌کند؛ نوع معامله ثابت است و نیازی به انتخاب دوباره یا رفتن به جزئیات نیست. فرم از VersionedTermsFields مشترک استفاده می‌کند و به فروش ثابت محدود نیست. شرح عرضه نیز قابل ثبت است.

«ثبت اطلاعات عرضه» همان وضعیت انتشار موجود را حفظ می‌کند. «ثبت و انتشار عرضه» تنها با مجوز listing.status و قابلیت سرور، برای فایل غیر فعال نشان داده می‌شود. ثبت شرایط باعث بازگشایی پرونده کارشناسی، تغییر مسئول یا انتشار خودکار پیش‌نویس نمی‌شود. پس از ثبت موفق، فرم بسته و پیام موفقیت و اطلاعات کارت تازه می‌شوند.

## فایل‌های این نوبت

| مسیر | تغییر |
|---|---|
| `ZaminexF/src/shared/components/ui/AccessibleModal.tsx` | گزینه اختیاری titleAside برای نشان کنار عنوان؛ نام دسترس‌پذیر پنجره حفظ است |
| `ZaminexF/src/features/crm/components/CaseReferralsModal.tsx` | دریافت وضعیت واقعی و نمایش نشان فارسی |
| `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx` | ارسال وضعیت واقعی پرونده به پنجره |
| `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` | ارسال وضعیت واقعی در صفحه مراحل ثبت |
| `ZaminexF/src/features/crm/components/CaseSupplyReferralsPanel.tsx` | دکمه شروع رنگ اصلی کنار مشاهده و بازکردن فرم همان کارت |
| `ZaminexF/src/features/crm/components/InlineSupplyEditor.tsx` | **تازه**؛ دریافت جزئیات مجاز، فرم شرایط نسخه موجود، ثبت PATCH با version و انتشار صریح مجاز |
| `ZaminexF/src/features/crm/caseSupplyReferrals.runtime.test.tsx` | آزمون چهار نوع حساب، هم‌جواری دکمه، ثبت قیمت، منع درخواست بی‌مجوز، حفظ فرم در ۴۰۹ و انتشار صریح |
| `ZaminexF/src/features/crm/caseReferralsModal.runtime.test.tsx` | آزمون نشان وضعیت کنار عنوان |
| `ZaminexB/apps/crm/services/range_routing.py` | قابلیت can_edit_supply بر اساس مجوز مؤثر، قلمرو و شرایط معتبر عرضه |
| `ZaminexB/apps/crm/tests/test_case_supply_referrals.py` | آزمون قابلیت مدیر/مسئول عرضه، دریافت و ثبت واقعی قیمت، خارج قلمرو و لغو مجوز |
| `docs/WORK-STATUS.fa.md` و `docs/DEVELOPER-HANDOFF.fa.md` | وضعیت و تحویل افزایشی |
| `docs/referral-inline-supply-2026-11-24.fa.md` | همین گزارش تازه |

منبع محصول حذف نشد. شواهد تازه در `docs/data/referral-inline-supply-2026-11-24/` شامل before نه فایل ویرایش‌شده، task-source.diff، source.json، backend-tests.log، frontend-tests.log اجرای اولیه، frontend-final.log، modal-focus-tests.log، build.log، build-before.json، build-after.json، build-changes.json و artifacts.json است. مسیر دقیق هر خروجی ساخت تازه/حذف/ویرایش در build-changes.json ثبت است؛ build کل worktree مشترک را بازساخته و همه تغییرات آن متعلق به این درخواست نیست. اختلاف این نوبت با before مستقل ثبت شده است.

## مجوز و رفتار داده

دکمه شروع نیازمند listing.view و listing.edit رابط و can_edit_supply سرور است. جزئیات تنها پس از کلیک و در حالت مجاز دریافت می‌شود؛ قابلیت جزئیات دوباره بررسی می‌شود. کنترل mutation در سرویس موجود save_listing و require_supply_operation سرور باقی است؛ مخفی‌سازی دکمه جای کنترل سرور را نگرفته است. عنوان نقش در این مسیر مجوز جدید نمی‌سازد. مدیر دارای مجوز و قلمرو معتبر برای کار روی عرضه نیازمند ارجاع آن به خودش نیست. فقط مسئول مجاز یا مدیرِ دارای قلمرو و مجوز امکان ویرایش دارد.

نسخه فرم از termsSchema خود فایل گرفته می‌شود؛ فیلد final کنار گذاشته می‌شود. مبالغ با serializer مشترک تبدیل و فیلدهای الزامی/مبلغ نامعتبر پیش از ارسال کنترل می‌شوند؛ اعتبارسنجی مستقل سرور حفظ است. PATCH شامل version واقعی فایل و وضعیت فعلی است؛ کلیک تکراری هنگام ارسال مسدود است. در خطا، به‌ویژه ۴۰۹، ورودی فرم حفظ می‌شود. تغییر/خروج از کارت پیش از ذخیره، ذخیره خودکار ایجاد نمی‌کند.

## بررسی‌های واقعی

- ۵۸/۵۸ سرور در test_case_supply_referrals، RangeRoutingTests و test_supply_responsibility موفق؛ ثبت واقعی terms.sale_price در DB آزمایش و حفظ DRAFT، رد خارج قلمرو و مجوز لغوشده بررسی شد.
- ۳۰/۳۰ رابط در سه فایل caseSupplyReferrals.runtime.test.tsx، caseReferralsModal.runtime.test.tsx و PropertyRegisterPage.runtime.test.tsx؛ سپس ۳/۳ آزمون موجود AccessibleModal.focus.runtime.test.tsx موفق.
- lint و Vite build موفق، هشدار حجم chunk موجود؛ diff --check و AST دو منبع Python موفق.
- اجرای اولیه رابط ۴ شکست داشت: آزمون قدیمی هم‌والدی مستقیم لینک/عنوان پس از افزودن گروه دکمه‌ها؛ selector ساختاری با جای نهایی هماهنگ شد و اجرای نهایی موفق است.
- آزمون سرور با harness موجود `docs/data/supply-responsibility-2026-11-23/supply_test_settings.py` روی SQLite حافظه‌ای، بدون migration برنامه و با شبیه‌سازی ArrayField/JSON/advisory lock اجرا شد؛ هشدار constraint/inbox در لاگ ثبت است. PostgreSQL، هم‌زمانی production و کل suite تأیید نیستند.
- مرورگر به دستور کاربر اجرا نشد؛ نتیجه خودکار تأیید ظاهری حساب واقعی نیست.

## انتقال و ادامه

DB اصلی، اطلاعات کاربران، مجوزها، migration/schema، تنظیمات و وابستگی تغییر نکردند. source/build به‌روزند؛ commit/push، restart سرویس و استقرار بیرونی انجام نشده است. تست یا ساخت تازه فعال باقی نیست. انتقال نیازمند backend و frontend/build هم‌نسخه و بارگذاری دوباره معمول پردازش backend است؛ migration تازه لازم نیست. پس از آن، تازه‌سازی کامل و بررسی دستی وضعیت سربرگ، جای دکمه، فرم شرایط و ثبت/انتشار در حساب دارای مجوز با کاربر است. سایر گفتگوها بدون شاهد تمام‌شده اعلام نشدند.
