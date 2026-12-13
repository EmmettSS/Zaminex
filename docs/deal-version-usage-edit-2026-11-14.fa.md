# تحویل ویرایش نسخه براساس استفاده — ۱۴ نوامبر ۲۰۲۶

## خواسته و رفتار
ادامه اجرای تأییدشده پس از قطع محدودیت: نسخه بدون استفاده مستقیم و با حفظ شماره ویرایش شود؛ نسخه استفاده‌شده با اقدام صریح وارد تنظیم محلی نسخه تازه شود. نسخه و فیلد مرکزی تازه فقط با ذخیره نهایی اتمیک ساخته می‌شوند. انصراف چیزی نمی‌سازد. فرم از انتخابگر نسخه کوتاه، فهرست فیلد/پنل جزئیات و نمایش مستقل فرم استفاده می‌کند. فهرست نوع‌ها حفظ شده است.

قبل: همه نسخه‌های منتشرشده قفل و دکمه‌های پیش‌نویس/کپی/انتشار مسیر عادی بودند. بعد: مصرف واقعی/تاریخی معیار حفاظت است؛ خطا/تعارض مقدارها را نگه می‌دارد؛ خروج محلی، منوی برنامه، اعلان و برگشت/جلو رفتن از محافظ واحد عبور می‌کنند. واحد فیلد مشترک در این فرم قابل بازنویسی نیست؛ تعریف مستقل برای واحد متفاوت لازم است.

## داده و مهاجرت
به دستور جدا و صریح کاربر، تمام نسخه‌های غیر۱ حذف شدند: در DB فقط فروش نسخه۲ شناسه۱۳ وجود داشت؛ دقیقاً همان۱رکورد و صفر وابسته حذف شد. چهار نسخه۱ با شناسه۷/۸/۱۰/۱۲ ماندند. شاهد: [نتیجه حذف](deal-version-cleanup-2026-11-14.json).
Backup تازه خصوصی در `/home/sajjad/.local/share/zaminex/backups/deal-version-resume-20261114/before-version-cleanup-and-migration.dump` با pg_restore --list کنترل شد. backup قبلی در PostgreSQL مستقل بازیابی و migration0015 رفت/برگشت/دوباره اجرا شد؛ داده۱۰۱جدول با حذف metadata جدید از مقایسه یکسان بود. روی DB اصلی migration0015 پس از آزمون/بازبینی اعمال شد.۱۰۰جدول قبل/بعد یکسان؛ django_session در فاصله کنترل تغییر کرد، بنابراین یکسان‌بودن کل۱۰۱جدول اصلی ادعا نمی‌شود.
ستون has_been_used و triggerهای مصرف، نخستین ارجاع FK/JSON را ماندگار می‌کنند. قفل مشترک پیش از قفل رکورد، ویرایش و نخستین مصرف را هماهنگ می‌کند. این قفل نوشتن‌های مرتبط را سری می‌کند؛ سنجش کارایی اجرا نشده است. بازگشت migration metadata جدید را حذف می‌کند و برای rollback منبع نیز باید هم‌نسخه برگردد.

## مسیرهای دقیق و دلیل تغییر

### بک‌اند
- `ZaminexB/apps/basics/models.py` — قانون و metadata نسخه مصرف‌شده/بدون مصرف
- `ZaminexB/apps/basics/terms.py` — عنوان فیلد مختص نسخه
- `ZaminexB/apps/basics/version_usage.py` — محاسبه تازه مصرف جاری و تاریخی
- `ZaminexB/apps/basics/migrations/0015_dealtypeversion_has_been_used.py` — ستون مصرف و trigger و backfill برگشت‌پذیر
- `ZaminexB/apps/listings/models.py` — قفل پیش از اعتبارسنجی و خواندن نسخه تازه
- `ZaminexB/apps/crm/views.py` — API ذخیره/مصرف و ترتیب قفل و cache قالب
- `ZaminexB/apps/crm/services/inquiry_workflow.py` — قفل مشترک گردش درخواست/معامله/بازدید
- `ZaminexB/apps/crm/services/supply_workflow.py` — قفل مشترک گردش تأمین
- `ZaminexB/apps/crm/services/deal_version_form.py` — ذخیره و کپی و فیلد مرکزی در تراکنش واحد
- `ZaminexB/apps/crm/tests/test_deal_version_usage.py` — آزمون‌های مصرف،ذخیره،rollback،مجوز و رقابت
- `ZaminexB/apps/crm/services/ownership_transfer.py` — ترتیب قفل در انتقال و بازگشایی مالکیت
- `ZaminexB/apps/crm/offer_views.py` — ترتیب قفل در بازخورد عمومی عرضه
- `ZaminexB/apps/listings/supply.py` — ترتیب قفل توقف/پایان عرضه
- `ZaminexB/apps/basics/management/commands/move_pricing_to_listings.py` — ترتیب قفل فرمان انتقال قیمت
- `ZaminexB/apps/crm/management/commands/update_contract_document_fields.py` — ترتیب قفل فرمان تنظیم قرارداد
- `ZaminexB/apps/basics/tests/test_central_terms.py` — fixture مصرف واقعی برای قانون قفل جدید
- `ZaminexB/apps/crm/tests/test_appraisal_deadline.py` — تطبیق mock آزمون مستقل با قفل واقعی تازه
- `ZaminexB/apps/crm/tests/test_financial_article_document.py` — تطبیق mock آزمون مستقل بدون پنهان‌کردن خطاهای قبلی

### فرانت
- `ZaminexF/src/features/crm/pages/DealTypesPage.tsx` — انتخاب نسخه کوتاه،مصرف تازه،ذخیره واحد و پذیرش پاسخ سرور
- `ZaminexF/src/features/crm/components/DealVersionBuilder.tsx` — حالت مشاهده/ویرایش/نسخه تازه و فهرست/جزئیات فیلد و حفظ مقادیر
- `ZaminexF/src/features/crm/components/CentralTermFieldForm.tsx` — تعریف محلی فعال بدون ذخیره مستقل
- `ZaminexF/src/features/crm/lib/dealFormBuilder.ts` — تایپ و payload تعریف موجود/محلی و عنوان نسخه
- `ZaminexF/src/features/crm/dealFormBuilder.runtime.test.tsx` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/features/crm/lib/dealFormBuilder.test.ts` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/features/crm/dealVersionUsage.runtime.test.tsx` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/app/App.tsx` — مرز خروج محافظت‌شده و تاریخچه دارای موقعیت
- `ZaminexF/src/shared/lib/appNavigationGuard.ts` — مالک مشترک اجازه خروج و push/replace/Back/Forward
- `ZaminexF/src/shared/lib/appNavigationGuard.runtime.test.tsx` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/shared/lib/notificationTarget.ts` — اعلان از همان مرز خروج عبور کند
- `ZaminexF/src/features/crm/dealTypesNavigation.runtime.test.tsx` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/features/crm/dealWorkspace.runtime.test.tsx` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/features/crm/dealBehavior.runtime.test.tsx` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/features/crm/persianInterface.runtime.test.tsx` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/features/propertyFiles/propertyFilesExplore.test.ts` — آزمون رفتار مصوب و حفظ هدف رگرسیون با مسیر جدید
- `ZaminexF/src/shared/lib/pageQuery.ts` — حفظ موقعیت در جایگزینی و تخصیص موقعیت در push
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx` — فقط حفظ موقعیت تاریخچه هنگام فیلتر
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` — فقط حفظ موقعیت تاریخچه هنگام تغییر آدرس مراحل
- `ZaminexF/src/features/propertyFiles/pages/PublicPropertyFilesPage.tsx` — فقط حفظ موقعیت تاریخچه هنگام فیلتر عمومی

دلیل مسیرهای بک‌اند: مدل/terms برای ویرایش فقط نسخه بدون مصرف و عنوان محلی؛ version_usage و migration برای مصرف تازه و ماندگار؛ deal_version_form برای ذخیره/کپی/فیلد اتمیک؛ views برای دو API/قالب/cache؛ models و workflowها و offer/ownership/supply و فرمان‌های نگهداری برای ترتیب قفل مشترک؛ آزمون‌ها برای رفتار/rollback/رقابت و تطبیق fixture مصرف و قفل.
دلیل مسیرهای فرانت: صفحه و فرم‌ساز/helper برای قرارداد جدید؛ CentralTermFieldForm برای تعریف محلی فعال بدون POST مستقل؛ App و appNavigationGuard و notificationTarget برای خروج محافظت‌شده؛ pageQuery و سه صفحه دارای replace برای حفظ موقعیت تاریخچه؛ آزمون‌ها برای رفتار جدید و حفظ هدف آزمون‌های پیشین. آزمونی حذف یا skip نشد.

## بررسی واقعی
بک‌اند نهایی۱۰۵/۱۰۵آزمون مرتبط روی PostgreSQL مستقل، شامل۲۷آزمون جدید موفق؛ بازبینی مستقل spec/quality پس از اصلاح ترتیب قفل، cache و validation قالب تأیید شد. API واقعی read-only با مدیر موجود: usage و detail۲۰۰،چهارنسخه۱،صفر نسخه غیر۱.
آزمون کامل بک‌اند اجرا شد ولی سبز نیست:۲۰۰۴آزمون،۲۳۴شکست و۲۸۲خطا،۲۴۷٫۲۸۷ثانیه؛ اجرا قبل از آخرین اصلاحات قفل/cache/fixture بود. فهرست نام همه۵۱۶ شکست/خطا در [فهرست شکست‌ها](deal-version-backend-full-suite-failures-2026-11-14.txt). نمونه baseline۲۵آزمون۱شکست/۶خطا و نمونه fixture مالی۵آزمون۳خطا را بازتولید کرد؛ همه شکست‌ها قبلی اعلام نمی‌شوند. رگرسیون‌های قفل تازه رفع و در۱۰۵آزمون نهایی بررسی شدند؛ تست‌های مالی با fixture ناقص جدا همچنان۳خطای قبلی دارند.
فرانت هدفمند۱۱فایل۱۰۱آزمون موفق؛ بازبینی دو دور، واحد نامعتبر، تعریف غیرفعال، خروج SPA و حفظ شاخص تاریخچه را پوشش داد و تأیید شد. اجرای کامل اولیه۱۰۷۸موفق/۹شکست و بعدی۱۰۹۰موفق/۱شکست انتظار قدیمی مسیر بود؛ این‌ها نتیجه نهایی نیستند. نتیجه اجرای کامل/ساخت نهایی در تکمله زیر ثبت می‌شود.
مرورگر، پذیرش بصری، موبایل، مقایسه پوسته، typecheck مستقل (اسکریپت/پیکربندی پروژه ندارد)، commit/push و استقرار بیرونی انجام نشدند. build محلی، استقرار بیرونی نیست.

## انتقال به برنامه‌نویس
منبع بک‌اند/فرانت و تمام build هم‌نسخه منتقل شوند؛ روی DB مقصد migration0015 لازم است. وابستگی تازه ندارد. API usage خصوصی و no-store است؛ save_form کد409 نسخه مصرف‌شده/زمان قدیمی را جدا می‌دهد. ساخت نسخه استفاده‌شده صریح باقی بماند. تغییرات هم‌زمان رنگ/ثبت ملک به این کار نسبت داده نمی‌شوند؛ فایل‌های مشترک فقط تغییرات دقیق این گزارش را دارند.


## نتیجه نهایی ثبت‌شده
کل فرانت۱۷۳فایل و۱۰۹۲/۱۰۹۲آزمون با خروج۰،۸۷٫۷۷ثانیه گذشت. build شامل ESLint/Vite خروج۰،۲۷٫۵۲ثانیه؛ هشدار اندازهchunk باقی است. Django check پس از ساخت هیچ ایرادی گزارش نکرد؛ makemigrations تغییر تازه‌ای نداشت. fingerprint هر۲۵۰منبع bundle با فایل واقعی برابر است. کنترل whitespace بر۲۹snapshot موجود ایراد نداشت؛۹مسیر snapshot قبل ندارند (۷فایل جدید و۲آزمون موجود)، پس diff کامل آن‌ها از baseline این نوبت ادعا نمی‌شود.
Audit ایستا خروج۲ و۸۶یافته (همان شمار اولیه؛۱مالکیت حل‌نشده/۸۵نقض) داشت؛ ۸یافته در فایل‌های دست‌خورده مربوط به فرم‌های موجود PropertyCasesPage/PropertyRegisterPage است؛ در این نوبت فقط import و ثبت تاریخچه این صفحه‌ها تغییر کرد. مقایسه rule/file/message با baseline هیچ یافته تازه‌ای نشان نداد. نتیجه audit کلی سبز نیست. جزئیات دقیق findings در verification آمده است.
بازبینی مستقل نهایی یکپارچگی نیز spec/quality را تأیید کرد؛ نتیجه پذیرش بصری نیست. [شاهد ساخت و هش فایل‌ها](deal-version-usage-edit-build-2026-11-14.json)،[نتیجه بررسی‌ها](deal-version-usage-edit-verification-2026-11-14.json)،[بازبینی نهایی](deal-version-final-review-2026-11-14.md).
کار پیاده‌سازی، migration، build و بررسی خودکار در این دامنه انجام شده است؛ پذیرش دستی با کاربر و اصلاح مستقل مجموعه شکست‌های بک‌اند باقی است. هیچ commit/push/استقرار بیرونی یا restart عمدی سرویس اصلی انجام نشد.


## آثار مستنداتی و snapshot همین نوبت
- `DESIGN.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/WORK-STATUS.fa.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/DEVELOPER-HANDOFF.fa.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-usage-edit-2026-11-14.fa.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-cleanup-2026-11-14.json` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-usage-edit-build-2026-11-14.json` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-usage-edit-verification-2026-11-14.json` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-backend-full-suite-failures-2026-11-14.txt` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-backend-review-2026-11-14.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-backend-rereview-2026-11-14.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-frontend-review-2026-11-14.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-frontend-rereview-2026-11-14.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-frontend-rereview2-2026-11-14.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/deal-version-final-review-2026-11-14.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `docs/superpowers/plans/2026-11-14-deal-version-usage-edit.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/progress.md` — ثبت قرارداد،وضعیت،تحویل یا شاهد بررسی؛ گزارش‌های قدیمی حذف نشده‌اند.

۹snapshot زیر در ادامه ساخته شدند؛ فقط نسخه قبل از ویرایش فایل برای diff هستند و محصول نیستند. ششsnapshot قبلی به این نوبت نسبت داده نمی‌شوند. snapshot followup_workflow فقط برای بررسی ساخته شد و تغییر محصول آن کنار گذاشته شد.
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/basics/management/commands/move_pricing_to_listings.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/basics/tests/test_central_terms.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/crm/management/commands/update_contract_document_fields.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/crm/offer_views.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/crm/services/followup_workflow.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/crm/services/ownership_transfer.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/crm/tests/test_appraisal_deadline.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/crm/tests/test_financial_article_document.py`
- `.superpowers/sdd/2026-11-14-deal-version-usage-edit/backend-baseline/ZaminexB/apps/listings/supply.py`

۱۲۵مسیر خروجی build محلی در manifest ساخت با SHA256 دقیق ثبت است؛ علت آن‌ها بسته‌بندی source هم‌نسخه است. خروجی build ممکن است تغییرات هم‌زمان موجود را هم بسته‌بندی کند و آن تغییرها متعلق به این درخواست نیستند. ساخته‌ها/فرمان‌های موقت و تنظیمات PostgreSQL آزمون زیر /tmp بوده‌اند؛ تنظیم اصلی پروژه یا وابستگی تازه اضافه نشده است.

کنترل تحویل پایانی: هر۱۶۳مسیر منبع/خروجی با manifest برابر بود (۳۸منبع/آزمون و۱۲۵خروجی build). PostgreSQL مستقل آزمون پس از پایان بررسی‌ها متوقف شد؛ سرویس/DB اصلی متوقف یا restart نشد. پشتیبان و گزارش‌های بررسی حفظ شدند.
