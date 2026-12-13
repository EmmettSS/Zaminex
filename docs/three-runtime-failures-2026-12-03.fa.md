# رفع سه شکست آزمون رابط — ۳ دسامبر ۲۰۲۶

خواسته صریح: علت‌یابی و رفع سه شکست باقی‌مانده از انتقال پیام‌ها به toast. مرورگر طبق دستور پروژه اجرا نشد. تغییرهای ازقبل‌موجود و کارهای هم‌زمان حفظ شدند؛ patch فقط تفاوت با snapshot آغاز همین نوبت است.

## علت‌ها و اصلاح

| شکست | علت تأییدشده | اصلاح |
| --- | --- | --- |
| ثبت ملک، پذیرش خودکار خاموش | ایراد محصول: شرط نمایش پذیرش `draft.salesRangeId` را می‌خواند، اما در رنج الزامی یکتا `selectedScopeId` بدون نوشتن draft خودکار تعیین می‌شود. در نتیجه رنج معتبر وجود داشت ولی مرحله پنهان بود. | شرط بعد از محاسبه رنج مؤثر قرار گرفت و همان `selectedScopeId` معتبر استفاده می‌شود. در پرونده موجود، تصمیم بر اساس `lead_auto_accepted` تاریخی همچنان حفظ است. |
| متقاضی، انتظار loading پیشنهادها | داده آزمون قدیمی: `routing_ready` نداشت؛ رابط به‌درستی تا تأیید سرور درخواست پیشنهادها را ارسال نمی‌کرد. | fixture حالت آماده با `routing_ready:true` هماهنگ شد. دو حالت false/نامشخص افزوده شد تا نبود درخواست matches و نبود empty-success نیز کنترل شود. منطق محصول این مسیر تغییر نکرد. |
| متقاضی، پیدا نشدن انتخابگر رنج | پاسخ ساختگی ارجاع شناسه `preference` نداشت؛ کنترل معتبر فعلی قبل از نمایش گزینه‌ها آن را رد می‌کرد و مودال خطا باز بود. انتظار payload نیز هنوز deal_type/district قدیمی بود. | fixture شناسه نیاز۵۰۱ گرفت؛ payload گروهی `preference`/`districts` بررسی می‌شود؛ انتخاب از combobox قابل‌مشاهده با صفحه‌کلید انجام می‌شود. اعتبارسنجی محصول سست نشد. |

قرارداد ارجاع از `ZaminexF/src/features/crm/components/useSavedNeedsRouting.tsx` و `ZaminexB/apps/crm/services/inquiry_intake.py` و سریالایزر `routing_ready` بررسی شد؛ این منابع در این نوبت تغییر نکردند. داده آزمون با مرجع معتبر فعلی هماهنگ شده؛ هیچ داده واقعی اصلاح یا پاک نشده است.

## فایل‌های تغییرکرده

- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`: تنها اصلاح محصول؛ انتقال شرط دوخطی مرحله و استفاده از رنج مؤثر معتبر.
- `ZaminexF/src/features/crm/PropertyRegisterPage.runtime.test.tsx`: گسترش ماتریس پذیرش به شش حالت auto روشن/خاموش × تعداد رنج صفر/یک/دو؛ رنج یکتا بدون انتخاب اضافی و چندرنج پس از انتخاب صریح بررسی می‌شوند؛ حفظ پنهان‌بودن مرحله برای پرونده تاریخی خودکار.
- `ZaminexF/src/features/crm/inquiryApplicant.runtime.test.tsx`: اصلاح fixture/شناسه نیاز و انتظار payload؛ تعامل واقعی با گزینه رنج؛ همچنان فقط یک create و ثبت مستقل ارجاع کنترل می‌شود.
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx`: fixture آماده پیشنهادها و دو رگرسیون ممنوعیت دریافت پیشنهاد پیش از تأیید ارجاع.
- `docs/three-runtime-failures-2026-12-03.fa.md`: همین گزارش تازه.
- `docs/WORK-STATUS.fa.md` و `docs/DEVELOPER-HANDOFF.fa.md`: ثبت افزایشی وضعیت، علت و تحویل؛ تاریخچه قبلی دست‌نخورده است.
- `docs/data/three-runtime-failures-2026-12-03/`: snapshot قبلِ چهار منبع/آزمون، hash آغاز آزمون‌ها، patch محدود همین نوبت، logها و manifest نهایی؛ فهرست دقیق/hash تمام شاهدها در artifacts.json.
- `ZaminexB/static/frontend/` و `ZaminexB/staticfiles/frontend/`: خروجی build و collectstatic نهایی؛ مسیر و hash دقیق در assets.json. build شامل وضعیت فعلی کارهای هم‌زمان نیز هست و همه تغییرهای آن به این اصلاح نسبت داده نمی‌شوند.

## شاهد بررسی

- `before-tests.log`: بازتولید هر سه شکست؛۲۸موفق و۳شکست در۳فایل.
- `after-tests.log`:۳۳/۳۳موفق بعد از اصلاح محصول/fixture و دو آزمون ممنوعیت درخواست.
- `related-tests.log`: اجرای میانی۶۰تایی، دو شکست از assertion تازه با role اشتباه region؛ چون کادر رنج یکتا role=status دارد، assertion به aria-label همان کادر اصلاح شد. شاهد این اجرا پنهان نشده است.
- `final-related-tests.log`:۶۰/۶۰موفق در۷فایل شامل هر سه فایل، CaseRangeField، needsRoutingEdit، inquiryIntakeRouting و inquiryReceptionVisibility. نسخه نهایی شش حالت پذیرش ملک را پوشش می‌دهد. شاهدهای میانی و نهایی جدا هستند.
- lint/build، collectstatic و وضعیت دارایی محلی با نتیجه واقعی پس از اتمام، در ثبت پایانی اسناد مرکزی و فایل‌های این پوشه ثبت می‌شوند.

## دامنه و انتقال

DB/schema/migration/config/dependency/مجوز/قلمرو/کارکنان/رنج/عضویت/پیامک تغییر نکردند. آزمون بک‌اند/DB، کل suite، مرورگر، restart، commit/push و استقرار بیرونی اجرا نشدند. آزمون‌های بالا تأیید مرورگری نیستند. هیچ مجوز تازه‌ای به نقش‌ها داده نشده و کنترل server برای readiness/شناسه نیاز حفظ است. برای انتقال، منبع و build هماهنگ و collectstatic لازم است؛ migration و restart بک‌اند برای این اصلاح رابط لازم نیست. قدم کاربر تازه‌سازی کامل صفحه و بررسی دستی است.

این نتیجه فقط سه شکست مشخص و آزمون‌های مرتبط را می‌بندد؛ موفقیت کل آزمون‌های پروژه ادعا نمی‌شود.
