# تحویل نیازهای مستقل هم‌نوع — ۲ دسامبر ۲۰۲۶

## دامنه و نتیجه
کاربر روشن کرد «دو نیاز فروش» یعنی دو نیاز مستقل با شرایط جدا. این پاسخ، تصمیم موقت محدودیت یک نیاز برای هر معامله در [گزارش مسئولیت](inquiry-responsibility-implementation-2026-12-02.fa.md) را در همین دامنه جایگزین می‌کند. اصلاح در منبع و آزمون‌های مرتبط تکمیل شده؛ به DB اصلی یا مقصد اعمال و مستقر نشده است. صد محله همچنان پوشش یک مسئولیت نیاز/رنج است؛ دو نیاز هم‌نوع حتی با رنج، محله و ملک یکسان هویت و کار جدا دارند.

شناسه واقعی InquiryPreference در ذخیره، ارجاع، تطبیق، معرفی، دسترسی و کار پایین‌دستی استفاده می‌شود. ردیف تازه رابط id:null می‌فرستد؛ ویرایش و جابه‌جایی ردیف شناسه قبلی را حفظ می‌کند. سازگاری درخواست قدیمی بدون کلید id فقط در حالت یک نیاز قدیمی و یک ورودی هم‌نوع مجاز است؛ حالت مبهم خطا می‌گیرد. سقف موجود ۱۲ نیاز محفوظ است.

معرفی، علاوه بر FK قابل‌تهی نیاز، snapshot شناسه مستقل دارد؛ حذف نیاز سابقه معرفی را به نیاز تازه هم‌نوع وصل نمی‌کند. معرفی یک ملک برای دو نیاز مستقل، دو معرفی و کار پاسخ مستقل می‌سازد. وضعیت معرفی/قرارداد/مذاکره/جانشینی و شروع دوباره جست‌وجو فقط با هویت همان نیاز سنجیده می‌شود؛ مسدودبودن واقعی فایل عرضه همچنان معتبر است. کنترل مسئول پیش از بازگرداندن نتیجه تکراری معرفی انجام می‌شود. داشتن دسترسی به نیاز A، ویرایش/حذف یا خواندن معرفی B را مجاز نمی‌کند؛ نیاز خارج از قلمرو هنگام ذخیره فقط با شناسه و شرایط قبلی حفظ می‌شود. گزینه معرفی دستی تنها از شناسه نیازهای واقعاً برگشتیِ مجاز انتخاب می‌شود.

مسئول تطبیق و معرفی از مسیر نیاز/محله معتبر همان مسئولیت می‌آید؛ نام کارشناس یا نوع معامله کلید نیست. راهنمای لینک اشتراک و اعلان علاقه‌مندی عمومی نیز مسئول معتبر فعلی همان نیاز را می‌گیرند، نه صرفاً ثبت‌کننده تاریخی معرفی. کار و پیگیری معرفی/بازدید/مذاکره از کار اصلی جست‌وجو جدا می‌ماند. نسخه‌بندی و ضدتکثیر پیامک/اعلان مرحله قبلی حفظ و در مجموعه نهایی دوباره آزموده شد؛ پیامک واقعی ارسال نشده است.

## تغییر پایگاه داده
migration تازه: `ZaminexB/apps/crm/migrations/0055_remove_inquirypreference_uq_inquiry_preference_deal_type_and_more.py`.

- حذف یکتایی درخواست/نوع معامله از نیاز؛ افزودن FK و snapshot نیاز به معرفی.
- یکتایی معرفی باز بر درخواست/شناسه نیاز/فایل؛ یکتایی پوشش درخواست بر نیاز/محله. یکتایی پوشش عرضه محفوظ است.
- backfill فقط وقتی معرفی قدیمی دقیقاً یک نیاز هم‌نوع در همان درخواست دارد؛ صفر یا چند گزینه بدون حدس، تهی و با سابقه قبلی می‌مانند. هیچ حساب، تنظیم، رنج یا عضویتی حذف/بازنشانی نمی‌شود.
- الگوریتم واقعی backfill با registry تاریخی migration آزموده شد؛ schema جدید در DB آزمون PostgreSQL اعمال و migrate --check موفق شد. DB اصلی دست‌نخورده است.

## بررسی‌های اجراشده و حدود نتیجه
شاهد پایدار: `docs/data/inquiry-same-type-needs-2026-12-02/`.

- اجرای نهایی ترکیبی **۱۸۸/۱۸۸** آزمون PostgreSQL، ۸۴٫۰۶۱ ثانیه، `backend-final-all.log`: مسئولیت صد محله، چند رنج، هم‌پوشانی، تغییر محله/مسئول، لغو مجوز، تعارض با اتصال‌های مستقل، ضدتکثیر، پیامک stale، نیازهای هم‌نوع و قلمرو معرفی/ویرایش، اشتراک و چرخه معرفی. ۱۶ آزمون تازه هویت/مهاجرت/جداسازی و ۱۴ آزمون تازه ذخیره/تطبیق/معرفی در همین اجرا حاضرند. آزمون بازخورد عمومی پس از تعویض مسئول نیز حاضر است؛ انتقال اعلان mock است، ارسال واقعی ادعا نمی‌شود.
- رابط: **۶۶/۶۶** در ۱۱ فایل، ۵٫۰۳ ثانیه، `frontend-tests.log`؛ JSDOM، بدون مرورگر. شناسه پایدار، افزودن دوباره همان نوع، استقلال معرفی، محدودیت قلمرو گزینه و خطای پاسخ قدیمی مبهم بررسی شد.
- lint سراسری رابط و build موفق، ۸٫۳۰ ثانیه، `build-final.log`؛ فقط هشدار chunk بزرگ. ۱۴۱ فایل خروجی و created/changed/deleted دقیق در `build-changes.json`؛ ساخت از کل پوشه فعلی است و کارهای هم‌زمان داخل آن به این دامنه نسبت داده نمی‌شوند.
- makemigrations --check --dry-run: «No changes detected»، `schema-check.log`. هشدار نبود ۲۶۰ migration مربوط به DB مدیریتی خالی PostgreSQL ایزوله است، نه تشخیص DB اصلی. `test-schema-check.log` نبود migration معوق در DB آزمون را تأیید کرد.
- locale دیتابیس آزمون C است؛ pg_trgm برای فارسی fallback پایتون گزارش می‌کند. PostgreSQL حفظ شد؛ SQLite استفاده نشد. سرور اختصاصی آزمون پس از پایان متوقف شد (`postgres-stop.log`)؛ worker کاربر تغییر نکرد.
- شکست‌های میانی پاک نشده‌اند: `backend-regression-first.log` خطای lock با DISTINCT و fixture قدیمی؛ lock اصلاح شد. fixtureهای عرضه از مسیر واقعی DRAFT→ارجاع→انتشار و درخواست از ذخیره نیاز→واگذاری مرجع ساخته شدند؛ اعتبارسنجی محصول برای سبزشدن آزمون دور زده نشد. `backend-fixture-regression.log` نیز چهار fixture انتشار مستقیم و چهار بودجه نامعتبر فروش داشت؛ اجرای اصلاح‌شده ۶۶/۶۶ شد. اجرای workflow اولیه یک assertion نام نمایشی یکسان داشت؛ به شناسه واقعی مسئول اصلاح و اجرای نهایی موفق شد.
- مرورگر، کل suite پروژه، typecheck مستقل، پیامک واقعی، دریافت پیامک، worker صف موجود، مهاجرت DB اصلی، collectstatic/reload، commit/push و استقرار انجام نشدند. آزمون mock اثبات ارسال یا دریافت واقعی نیست. مشکلات suite قدیمی پیامک خارج از این مجموعه که در گزارش مرحله قبلی ثبت شده‌اند، در این مرحله موفق اعلام نمی‌شوند.

## انتقال و استقرار
نسخه فعلی را پیش از اعمال migrationهای لازم روی DB مقصد سرو نکنید. برنامه‌نویس باید ابتدا وضعیت واقعی migration و صف/worker مقصد و پشتیبان قابل‌بازیابی DB را بررسی کند؛ worker را در چرخه استقرار کنترل‌شده متوقف کند، migrationهای مرحله قبلی crm0051 تا0054 و followups0014 و migration تازه crm0055 را با ترتیب گراف اجرا کند و backend/frontend هماهنگ را منتقل و collectstatic/reload کند. این سند مجوز اجرای worker یا تخلیه/ارسال صف موجود نیست. پیش از بازگشایی worker، پیامک‌های صف قبلی و guardهای نسخه/پذیرش/مجوز/عضویت/پوشش بررسی شوند. ارسال آزمایشی واقعی نیازمند روشن‌کردن مخاطب و اثر آن است.

برگشت ساده migration پس از ایجاد چند نیاز/معرفی هم‌نوع ممکن است به علت قیود قدیمی شکست بخورد؛ rollback باید با برنامه حفظ داده و پشتیبان انجام شود، نه حذف نیازهای جدید برای جاگرفتن در قید قدیمی. بررسی دستی محصول با کاربر باقی است؛ نتیجه مرورگری ادعا نمی‌شود.

## مسیر دقیق فایل‌های این مرحله
منبع‌ها و آزمون‌های ساخته/ویرایش‌شده با hash در `source-manifest.json` همان پوشه شواهد فهرست شده‌اند. patch فقط برای فایل‌هایی است که snapshot قبل از این مرحله موجود بوده؛ کامل‌بودن patch برای همه فایل‌ها ادعا نمی‌شود. گزارش‌های frontend/workflow/backend و review نیز در همان پوشه‌اند. فهرست زیر دامنه تغییر همین مرحله است؛ تغییرهای قبلی داخل همین فایل‌ها محفوظ‌اند:

- `ZaminexB/apps/crm/models.py` — هویت نیاز در معرفی و قیود مستقل نیاز/محله و نیاز/فایل.
- `ZaminexB/apps/crm/serializers.py` — نمایش فقط‌خواندنی شناسه نیاز و snapshot معرفی.
- `ZaminexB/apps/crm/views.py` — قلمرو معرفی با نیاز دقیق به‌جای معامله/محله مشترک.
- `ZaminexB/apps/crm/offer_views.py` — اعلان علاقه‌مندی برای مسئول معتبر فعلی همان نیاز.
- `ZaminexB/apps/crm/services/inquiry_intake.py` — گروه‌بندی و اعمال اتمی انتخاب‌ها با شناسه نیاز و حذف ابهام قدیمی.
- `ZaminexB/apps/crm/services/inquiry_workflow.py` — ذخیره مستقل، حفاظت قلمرو، تطبیق و معرفی با شناسه واقعی نیاز.
- `ZaminexB/apps/crm/services/inquiry_responsibilities.py` — تطبیق مرجع و همگام‌سازی کارها/معرفی‌های همان نیاز و عنوان متمایز.
- `ZaminexB/apps/crm/services/inquiry_shares.py` — راهنمای لینک اشتراک براساس مسئول نیاز دقیق.
- `ZaminexB/apps/crm/services/introduction_availability.py` — استقلال جانشینی و وضعیت قرارداد/مذاکره و معرفی همتای همان نیاز.
- `ZaminexB/apps/crm/services/introduction_steps.py` — مسئول کار مرحله‌ای از پوشش همان نیاز.
- `ZaminexB/apps/crm/services/range_routing.py` — کلید نیاز/محله و رفع قفل DISTINCT در انتخاب مسئول معرفی.
- `ZaminexB/apps/crm/services/range_work.py` — تکمیل/ادامه جست‌وجو فقط برای همان نیاز.
- `ZaminexB/apps/crm/services/range_notifications.py` — عنوان نیاز متمایز در اعلان مرجع.
- `ZaminexB/apps/crm/migrations/0055_remove_inquirypreference_uq_inquiry_preference_deal_type_and_more.py` — ساخته‌شده؛ تغییر قیود و backfill بدون حدس یا حذف داده.
- `ZaminexB/apps/crm/tests/test_same_type_needs.py` — ساخته‌شده؛ ۱۶ آزمون DB برای هویت/مهاجرت/جداسازی مسئولیت و معرفی.
- `ZaminexB/apps/crm/tests/test_same_type_needs_workflow.py` — ساخته‌شده؛ ۱۴ آزمون ذخیره/تطبیق/معرفی و حفاظت قلمرو.
- `ZaminexB/apps/crm/tests/test_inquiry_intake.py` — fixture و انتظار payload با شناسه نیاز و نرمال‌سازی واقعی.
- `ZaminexB/apps/crm/tests/test_routed_shares.py` — fixture مرجع و آزمون جداسازی/بازخورد مسئول فعلی.
- `ZaminexB/apps/crm/tests/test_manual_introduction_search.py` — fixture انتشار واقعی عرضه و بودجه معتبر و ارجاع مرجع.
- `ZaminexB/apps/crm/tests/test_inquiry_responsibility_sms.py` — fixture رابطه نیازهای درخواست برای عنوان مرجع.
- `ZaminexF/src/features/crm/components/NeedsEditor.tsx` — پذیرش چند نیاز هم‌نوع با حفظ ID و ارسال null صریح برای نیاز تازه.
- `ZaminexF/src/features/crm/lib/commercialDomain.ts` — قرارداد هویت و عنوان نیاز در نتیجه تطبیق.
- `ZaminexF/src/features/crm/components/MatchPanel.tsx` — تب، شمارنده و کلید کارت و معرفی با شناسه نیاز.
- `ZaminexF/src/features/crm/components/IntroductionFilePicker.tsx` — انتخاب روشن نیاز مستقل و محدودکردن گزینه به شناسه‌های برگشتی مجاز.
- `ZaminexF/src/features/crm/components/IntroductionModal.tsx` — نمایش نیاز و بازنشانی رضایت مغایرت هنگام تغییر نیاز.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` — انتقال شناسه نیاز به مسیر فعال معرفی و گزینه‌های تطبیق.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx` — انتقال همان هویت در دومین ورودی فعال معرفی.
- `ZaminexF/src/features/crm/components/InquiryNeedsSummary.tsx` — عنوان شماره‌دار نیازها همراه شرایط مستقل.
- `ZaminexF/src/features/crm/components/useSavedNeedsRouting.tsx` — عنوان متمایز نیاز در گروه مسئولیت موجود.
- `ZaminexF/src/features/crm/sameTypeNeeds.runtime.test.tsx` — ساخته‌شده؛ هویت پایدار و جداسازی معرفی و قلمرو گزینه و id:null.
- `ZaminexF/src/features/crm/components/NeedsEditorProgressive.runtime.test.tsx` — انتظار چند نیاز هم‌نوع با حفظ سقف۱۲.
- `ZaminexF/src/features/crm/needsRoutingEdit.runtime.test.tsx` — fixture شناسه ذخیره‌شده و قرارداد گروهی مرجع و خروج مودال.

اسناد تازه: همین گزارش و `docs/superpowers/plans/2026-12-02-same-type-needs.md`. اسناد مرکزی `docs/WORK-STATUS.fa.md` و `docs/DEVELOPER-HANDOFF.fa.md` افزایشی به‌روز شدند. همه شواهد ساخته‌شده با مسیر/hash در artifacts.json؛ خروجی ساخت جدا در build-changes.json ثبت است. فایل محصول حذف نشد؛ dependency/config محصول تغییر نکرد.
