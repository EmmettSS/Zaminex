# تحویل جداسازی کارشناسی ملک و مسئولیت عرضه — ۲۳ نوامبر ۲۰۲۶

## رفتار قبل و بعد
قبل، مسئول فیزیکی ملک به‌صورت پیش‌فرض مسئول عرضه می‌شد و در چند مسیر، رابطه قدیمی با ملک مبنای اختیار تجاری بود. اکنون ملک مشترک است؛ اختیار فروش/اجاره از ارجاع مستقل عرضه و مجوز مؤثر عملیات می‌آید. بسته‌شدن عادی پرونده ثبت/کارشناسی مانع ارجاع عرضه نیست و برای این کار پرونده باز نمی‌شود.

فرد دارای listing.create و property_file.assign در پوشش همان نوع معامله/محله، پیش‌نویس بدون مسئول می‌سازد. مسئول فقط از RangeRoute با مجوز و قلمرو معتبر تعیین می‌شود؛ کارمند دارای این مجوز می‌تواند آن را در محدوده خود انجام دهد و عنوان نقش مجوز نیست. مشاور دارای واگذاری معتبر با مجوز ویرایش عرضه آن را تکمیل می‌کند؛ ساخت عرضه دیگر یا ویرایش ملک از این واگذاری به ارث نمی‌رسد. مجوزهای واقعی کارکنان در DB تغییر نکردند.

## مشاهده و رابط
املاک تأییدشده محدوده مسئولیت مدیریتی و قلمرو تفویض مجاز، مستقل از کارشناس اولیه دیده می‌شوند. مشاور عادی، ملک مرتبط با عرضه معتبر واگذارشده و مأموریت فیزیکی جاری را می‌بیند؛ ثبت/کارشناسی تمام‌شده حق مشاهده/مدیریت تجاری دائمی نمی‌سازد. املاک من از عرضه معتبر و مأموریت جاری پیروی می‌کند. خلاصه مسئول فعلی هر نوع عرضه در فهرست ملک و مسئول/رنج/تاریخچه در جزئیات ملک نمایش داده می‌شوند. تغییر ارجاع، مسئول و قابلیت‌های عرضه را دوباره از سرور می‌گیرد. در صورت شکست دریافت تازه، اختیار قدیمی نگه داشته نمی‌شود.

فرم افزودن، عرضه موجود را به ارجاع همان رکورد هدایت می‌کند و فعال را به پیش‌نویس تبدیل نمی‌کند. مسئول پیش‌فرض از حساب جاری/کارشناس حذف شد. ویرایش مستقیم از قابلیت سرور استفاده می‌کند؛ محله از داده همان عرضه قابل دریافت است و به حضور ملک در صفحه bootstrap وابسته نیست. تغییر وضعیت/حذف و عملیات گروهی در رابط و پیش از فراخوانی callback، مجوز جاری و قابلیت همان رکورد را کنترل می‌کنند. صفحه، کنترل و preflight از snapshot مؤثر سرور حتی برای مدیر سیستم استفاده می‌کنند؛ سیاست قدیمی سرور برای تولید مجوز مؤثر مدیر سیستم تغییر نکرده است.

جست‌وجوی جداگانه عرضه منتشرشده و تطبیق عمومی، طبق سیاست قبلی مشاهده محدود خود را حفظ کرده است؛ این مشاهده اختیار مدیریت یا دسترسی به پرونده خصوصی ملک و تاریخچه را نمی‌دهد. این استثنا با بانک مدیریت املاک یکسان نیست.

## مسیرهای سرور و داده قدیمی
APIهای CRM و قدیمی از سیاست مشترک استفاده می‌کنند. عرضه قدیمی بدون ارجاع، با شناسه مسئول تاریخی صاحب اختیار نمی‌شود؛ فرد مجاز آن را به شکل پیش‌نویس ذخیره می‌کند تا ارجاع ایجاد شود، سپس مسئول معتبر تعیین می‌شود و انتشار ممکن است. داده تاریخی حذف/مهاجرت گروهی نشد. ملک نامعتبر و پرونده لغوشده/تکراری مانع عملیات‌اند؛ بسته/تکمیل‌شده عادی مستقل است. قیمت و شاخص‌های مشتق از عرضه‌های غیرقابل مشاهده وارد پاسخ ملک نمی‌شوند.

## فایل‌های منبع همین کار
فهرست زیر از اختلاف snapshot ابتدای همین کار با فایل جاری استخراج شده؛ تغییرهای پیشین/هم‌زمان هر فایل به این کار نسبت داده نمی‌شوند. hash و بسته اختلاف در delivery-source.json و task-source.diff همان پوشه شواهد ثبت شده‌اند.

| مسیر دقیق | تغییر | علت |
|---|---|---|
| `ZaminexB/apps/common/access.py` | ویرایش‌شده | همسان‌سازی دسترسی مستقیم ملک با قلمرو مشترک |
| `ZaminexB/apps/crm/serializers.py` | ویرایش‌شده | خلاصه عرضه‌های پرونده فقط از داده مجاز مشاهده |
| `ZaminexB/apps/crm/services/access.py` | ویرایش‌شده | فهرست ملک/عرضه بر اساس مسئولیت مستقل و مأموریت فیزیکی جاری |
| `ZaminexB/apps/crm/services/range_routing.py` | ویرایش‌شده | مجوز تخصیص مستقل عرضه، عضو مجاز قلمرو و منع انتشار بدون ارجاع |
| `ZaminexB/apps/crm/services/supply_access.py` | ساخته‌شده | مرجع مشترک قلمرو، پیش‌نویس، عملیات و واگذاری معتبر عرضه |
| `ZaminexB/apps/crm/services/supply_workflow.py` | ویرایش‌شده | حذف ارث‌بری از کارشناس و کنترل ایجاد/ویرایش پیش‌نویس در سرویس |
| `ZaminexB/apps/crm/tests/test_supply_responsibility.py` | ساخته‌شده | آزمون و fixture مجوز صریح |
| `ZaminexB/apps/crm/views.py` | ویرایش‌شده | اعمال همان قلمرو روی API و املاک من و حذف مسئول جایگزین اکسپلور |
| `ZaminexB/apps/listings/serializers.py` | ویرایش‌شده | قابلیت هر عرضه، محله مستقل و حذف مسئول جایگزین از ملک |
| `ZaminexB/apps/listings/views.py` | ویرایش‌شده | یکسان‌سازی API قدیمی با مجوز، قلمرو و اعتبار عملیات |
| `ZaminexB/apps/properties/serializers.py` | ویرایش‌شده | قابلیت و انواع مجاز، مسئول/تاریخچه و محدودسازی قیمت مشتق‌شده |
| `ZaminexB/apps/properties/views.py` | ویرایش‌شده | فیلتر املاک من با عرضه واگذارشده به جای مسئول کارشناسی تاریخی |
| `ZaminexF/src/app/inquiryNavigation.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/app/pageAccessGuard.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/app/taskViewsData.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/crm/components/RangeRoutesPanel.tsx` | ویرایش‌شده | تفکیک نوع ارجاع در درخواست و متن مستقل از عنوان نقش |
| `ZaminexF/src/features/crm/nextStepContract.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` | ویرایش‌شده | راهنمای بسته‌ماندن کارشناسی و ادامه ارجاع در املاک |
| `ZaminexF/src/features/crm/rangeRoutes.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/properties/PropertiesPage.tsx` | ویرایش‌شده | نمایش مسئولیت مستقل عرضه و کنترل ویرایش از قابلیت سرور |
| `ZaminexF/src/features/properties/pages/MyPropertiesPage.tsx` | ویرایش‌شده | نمایش مسئولیت مستقل عرضه و کنترل ویرایش از قابلیت سرور |
| `ZaminexF/src/features/properties/pages/PropertyDetail.tsx` | ویرایش‌شده | نمایش مسئولیت مستقل عرضه و کنترل ویرایش از قابلیت سرور |
| `ZaminexF/src/features/propertyFiles/closedSupply.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/propertyFiles/components/CreatePropertyFileWizard.tsx` | ویرایش‌شده | کنترل قابلیت ایجاد/ویرایش و حذف انتخاب مسئول موازی |
| `ZaminexF/src/features/propertyFiles/components/PropertyListingForm.tsx` | ویرایش‌شده | پیش‌نویس قابل ارجاع با شرایط خالی و منع بازنویسی عرضه موجود |
| `ZaminexF/src/features/propertyFiles/components/PropertySupplyResponsibilities.tsx` | ساخته‌شده | مالک مشترک خلاصه مسئولیت و سابقه ارجاع روی ملک |
| `ZaminexF/src/features/propertyFiles/components/StatusChangeModal.tsx` | ویرایش‌شده | منع ثبت پنجره با قابلیت نامعتبر |
| `ZaminexF/src/features/propertyFiles/lib/propertyFileListState.ts` | ویرایش‌شده | قلمرو نمای فهرست مبتنی بر مجوز تفویض به جای نقش |
| `ZaminexF/src/features/propertyFiles/pages/PropertyFileDetailPage.tsx` | ویرایش‌شده | کنترل عملیات و تازه‌سازی مسئولیت پس از ارجاع |
| `ZaminexF/src/features/propertyFiles/pages/PropertyFilesPage.tsx` | ویرایش‌شده | کنترل ردیف/گروهی و snapshot جاری قبل از callback |
| `ZaminexF/src/features/propertyFiles/propertyFileListState.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/propertyFiles/supplyRefresh.runtime.test.tsx` | ساخته‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/propertyFiles/supplyResponsibility.runtime.test.tsx` | ساخته‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/propertyFiles/titlePolicy.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/propertyFiles/versionedWizard.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/settings/marketingChannels.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/settings/settingsTabs.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/features/settings/systemNotifications.runtime.test.tsx` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/shared/components/BulkActionBar.tsx` | ویرایش‌شده | گزینه‌های اختیاری مجاز برای عملیات گروهی عرضه |
| `ZaminexF/src/shared/lib/managementRoles.test.ts` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/shared/lib/navPages.test.ts` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/shared/lib/permissions.tsx` | ویرایش‌شده | مصرف snapshot واقعی مجوز بدون bypass نام نقش مدیر سیستم |
| `ZaminexF/src/shared/lib/requestPermissions.test.ts` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/shared/lib/requestPermissions.ts` | ویرایش‌شده | preflight تخصیص عرضه با مجوز مستقل و snapshot سرور |
| `ZaminexF/src/shared/lib/roleNavigation.test.ts` | ویرایش‌شده | آزمون و fixture مجوز صریح |
| `ZaminexF/src/shared/lib/types.ts` | ویرایش‌شده | قرارداد قابلیت‌ها، محله و خلاصه/تاریخچه مسئولیت عرضه |

## اسناد و شواهد
- docs/supply-responsibility-2026-11-23.fa.md: سیاست، معیار پذیرش و تصحیح جدید کاربر.
- docs/supply-responsibility-2026-11-23-plan.md: برنامه و وضعیت اجرای همین کار.
- DESIGN.md و UX-CONTRACT.md: ثبت افزایشی مالک رابط و رفتار ارجاع؛ پالت/قلم/توکن جدید ندارد.
- docs/WORK-STATUS.fa.md و docs/DEVELOPER-HANDOFF.fa.md: وضعیت جاری و تحویل افزایشی.
- docs/data/supply-responsibility-2026-11-23/: snapshot قبل، آزمون‌ها، دو بازبینی مستقل، harness جدا SQLite، فهرست/hash منبع، اختلاف همین کار و خروجی ساخت. فهرست دقیق همه شواهد در artifacts.json نهایی ثبت می‌شود.

## بررسی‌ها و محدودیت‌ها
نتیجه نهایی در یادداشت پایانی زیر و اسناد وضعیت/تحویل ثبت می‌شود. کل suite سبز یا PostgreSQL و مرورگر صرفاً با موفقیت آزمون متمرکز ادعا نمی‌شوند. SQLite با نگاشت ArrayField نامرتبط و شبیه‌سازی JSON containment/قفل advisory فقط برای تست جدا استفاده شده؛ قفل سطری PostgreSQL، constraint null-distinct و هم‌زمانی production را اثبات نمی‌کند. بازبینی مستقل رابط چهار مورد و سرور سه مورد یافت؛ اصلاح‌ها و آزمون‌های متناظر در شواهد محفوظ‌اند.

## انتقال
منبع backend و frontend و خروجی build هم‌نسخه منتقل یا در مقصد build شوند؛ پردازش backend مقصد باید از منبع تازه بارگذاری شود. migration، نصب وابستگی و افزایش مجوز خودکار لازم نیست. مجوزهای موردنیاز باید طبق تصمیم مالک سیستم از قبل به فرد مربوط داده شده باشند؛ در این کار مجوز تازه‌ای به حساب واقعی اعطا نشده است. سرویس کاربر متوقف/راه‌اندازی مجدد نشد، commit/push/استقرار بیرونی انجام نشد. آزمون دستی ظاهر طبق دستور کاربر با خود اوست.

## نتیجه نهایی همین اجرا
- سرور:۲۱/۲۱ آزمون متمرکز موفق، AST۱۲فایل موفق؛ آخرین hash backend با منبع جاری یکسان است. SQLite جدا؛ PostgreSQL و هم‌زمانی آن اجرا نشده‌اند. مجموعه قبلی routing/filter۲۸/۲۹ موفق با یک خطای قفل SQLite؛ نتیجه آن جدا حفظ شد.
- رابط مرتبط:۲۰۴/۲۰۴ آزمون در۲۰فایل موفق، شامل واگذاری، لغو مجوز، تاریخچه، ویرایش بدون bootstrap ملک، جلوگیری از پیش‌نویس‌کردن عرضه فعال و تازه‌سازی پس از ارجاع.
- اجرای کامل رابط:۱۷۶۶موفق و۳شکست در۲۵۸فایل؛ اجرای جداگانه هر سه فایل شکست‌خورده،۴۱/۴۱ موفق شد. نتیجه اجرای کامل سبز اعلام نمی‌شود و علت قطعی ناپایداری/شکست در این کار اثبات نشده است. نام‌ها و خروجی‌ها در frontend-final-full.log و broader-failures-recheck.log هستند. اجرای کامل شامل تغییرهای مشترک worktree است؛ به این کار نسبت داده نمی‌شوند.
- lint و ساخت تحویل موفق؛ delivery-build.log، هشدار اندازه chunk باقی است.۱۵ فایل runtime تغییرکرده با fingerprint خروجی ساخت یکسان‌اند؛ types.ts فقط تعریف نوع است و در گراف runtime نیست. build-files.json و build-changes.json همه مسیرهای خروجی را مشخص می‌کنند.
- مرورگر، PostgreSQL، کل suite backend، commit/push، استقرار و restart اجرا نشدند. DB اصلی، مجوز حساب‌ها، migration، تنظیمات و وابستگی تغییر نکردند. هیچ آزمون/ساخت/سرویس تازه‌ای از این کار فعال باقی نیست.

دامنه پیاده‌سازی و بررسی مرتبط انجام شده است؛ پذیرش دیداری و تأیید PostgreSQL/هم‌زمانی و سبزشدن اجرای کامل، انجام‌شده اعلام نمی‌شوند.
