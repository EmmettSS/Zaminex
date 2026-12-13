# کانال‌های انتشار و منابع ورودی — ۲۰ نوامبر ۲۰۲۶

خواسته: مدیریت افزودن/حذف کانال‌ها مانند شیپور از اطلاعات پایه، و مشخص‌کردن محل مصرف. پیش از این LeadSource و PublishChannel دو فهرست ثابت در سورس بودند؛ صفحه مدیریت CRM برای آن‌ها یافت نشد. اکنون مدل مرجع و API و صفحه مستقل ساخته شدند. مجوز نوشتن `basics.manage` مطابق سایر اطلاعات پایه است؛ خواندن برای کاربران واردشده مجاز است.

## مسیرها و مصرف

| بخش | مسیر/محل | کاربرد |
|---|---|---|
| مدیریت جدید | `/app/base-data/channels/`؛ اطلاعات پایه ← کانال‌های انتشار و ورودی | دو فهرست مستقل، افزودن نام فارسی و حذف با تأیید |
| منبع ورودی | `/app/property-register/`، مرحله اول ← مشخصات اولیهٔ ملک ← «منبع سرنخ» | مراجعه/تماس مالک، دیوار، شیپور، معرفی، حضوری و گزینه سفارشی |
| نمایش منبع | پرونده‌های ثبت ملک، جزئیات پرونده مقابل «منبع» | نام مرجع انتخاب‌شده |
| انتشار عرضه | فرم ایجاد/ویرایش فایل عرضه و فرم عرضه داخل جزئیات ملک | انتخاب کانال انتشار |
| جست‌وجو | همه فایل‌های عرضه ← فیلتر کانال انتشار | گزینه پویا، از جمله گزینه تاریخی برای جست‌وجوی سابقه |
| نمایش انتشار | جزئیات فایل عرضه و پنجره جزئیات اکسپلور | نام فارسی کانال |
| تحلیل/چاپ | گزارش‌های املاک، آمار کارشناس، گزارش و چاپ انتشار | همان نام مرجع به‌جای کد سفارشی |

در متقاضی فعلاً فیلد منبع ورودی وجود ندارد؛ این درخواست آن فیلد یا گردش تازه‌ای برای متقاضی نساخت. افزودن شیپور یا دیوار اتصال انتشار خودکار به سرویس بیرونی نیست. منبع ورودی و کانال انتشار مستقل‌اند؛ ثبت نام در یکی آن را خودکار در دیگری ایجاد نمی‌کند.

کد خودکار و ثابت است. حذف نرم، گزینه را از انتخاب جدید خارج می‌کند؛ نام رکوردهای تاریخی و فیلتر سابقه محفوظ‌اند. ذخیره انتخاب قبلی بدون تغییر مجاز است؛ انتخاب تازه گزینه حذف‌شده رد می‌شود. اگر پیش‌فرض حذف شود، مسیرهای ایجاد خودکار گزینه فعال دیگری می‌گیرند؛ نبود هر گزینه فعال خطای فارسی دارد. داده فعلی پاک یا بازسازی نشده است.

## مسیر دقیق فایل‌ها

فقط دلیل تغییر همین درخواست در فهرست زیر است؛ فایل‌های موجود تغییرهای قبلی و هم‌زمان نیز دارند. کل diff آن‌ها متعلق به این کار نیست. مسیر و hash در `data/channels-2026-11-20/source-manifest.json` نیز ثبت شده است.

- `ZaminexB/apps/basics/models.py` — مدل مرجع MarketingChannel با کد ثابت و حذف نرم.
- `ZaminexB/apps/basics/channels.py` — اعتبارسنجی گزینه فعال، نام تاریخی و پیش‌فرض فعال.
- `ZaminexB/apps/basics/channel_api.py` — API مدیریت، تولید کد خودکار، کنترل نام تکراری و نوع ثابت.
- `ZaminexB/apps/basics/urls.py` — ثبت مسیر marketing-channels.
- `ZaminexB/apps/basics/migrations/0018_marketingchannel.py` — جدول و مقدارهای اولیه دو فهرست، شامل دیوار و شیپور.
- `ZaminexB/apps/basics/tests/test_marketing_channels.py` — ۱۰ آزمون واحد و دو آزمون دیتابیسی؛ دومی اجرا نشده.
- `ZaminexB/apps/crm/models.py` — حذف choices ثابت فیلد منبع و نمایش نام مرجع.
- `ZaminexB/apps/crm/serializers.py` — اعتبارسنجی منبع پویا و حفظ انتخاب تاریخی بدون تغییر.
- `ZaminexB/apps/crm/services/supply_workflow.py` — پذیرش منبع/انتشار سفارشی در مسیر ثبت ملک و عرضه؛ حذف fallback خاموش مقدار نامعتبر.
- `ZaminexB/apps/crm/migrations/0047_alter_propertyregistrationrequest_lead_source.py` — تغییر metadata منبع از choices ثابت.
- `ZaminexB/apps/listings/models.py` — نمایش نام انتشار از مرجع و حذف choices ثابت.
- `ZaminexB/apps/listings/serializers.py` — اعتبارسنجی کانال سفارشی.
- `ZaminexB/apps/listings/views.py` — پیش‌فرض فعال برای مسیرهای ایجاد ضمنی فایل.
- `ZaminexB/apps/listings/migrations/0016_alter_propertyfile_publish_channel.py` — حذف choices ثابت کانال انتشار.
- `ZaminexB/apps/common/media.py` — پیش‌فرض فعال در مسیر ایجاد ضمنی فایل برای رسانه.
- `ZaminexB/apps/reports/printing.py` — نام فارسی پویا در خروجی چاپ.
- `ZaminexF/src/app/App.tsx` — مسیر و بارگذاری صفحه و نام‌های مرجع.
- `ZaminexF/src/shared/lib/types.ts` — شناسه صفحه جدید.
- `ZaminexF/src/shared/lib/permissions.tsx` — مجوز basics.manage صفحه.
- `ZaminexF/src/shared/lib/navigation.ts` — ورودی اطلاعات پایه و تنظیمات برای مجوز صریح.
- `ZaminexF/src/shared/lib/appRouting.ts` — عنوان و مسیر مستقیم صفحه.
- `ZaminexF/src/shared/lib/marketingChannels.ts` — دریافت مشترک/بازخوانی فهرست و تفکیک انتخاب فعال از سابقه.
- `ZaminexF/src/shared/lib/marketingChannelLabels.ts` — نام‌های فارسی مشترک بدون وابستگی حلقوی API.
- `ZaminexF/src/shared/lib/utils.ts` — مصرف نام کانال سفارشی در گزارش‌ها و جزئیات.
- `ZaminexF/src/shared/components/ui/Badge.tsx` — مصرف نام پویا در نگاشت مستقل برچسب‌ها.
- `ZaminexF/src/features/settings/pages/MarketingChannelsPage.tsx` — صفحه دو فهرست، افزودن، تأیید حذف، خطا و تلاش دوباره.
- `ZaminexF/src/features/settings/marketingChannels.runtime.test.tsx` — آزمون مدیریت، مسیر، تفکیک فهرست‌ها و حفظ سابقه.
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` — منبع پویا در ثبت ملک و ترمیم draft با فهرست واقعی.
- `ZaminexF/src/features/crm/lib/supplyDomain.ts` — تصحیح توضیح ثابت‌های قدیمی؛ دیگر منبع گزینه‌های فرم نیستند.
- `ZaminexF/src/features/crm/PropertyRegisterLead.runtime.test.tsx` — fixture مرجع و آزمون ارسال منبع سفارشی.
- `ZaminexF/src/features/propertyFiles/components/CreatePropertyFileWizard.tsx` — دریافت کانال از فرم مشترک عرضه، حذف انتخابگر تکراری.
- `ZaminexF/src/features/propertyFiles/components/PropertyListingForm.tsx` — انتخاب کانال در فرم عرضه داخل صفحه ملک و ویرایش عرضه.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx` — فیلتر انتشار از مرجع، شامل کانال‌های تاریخی.
- `ZaminexF/src/features/propertyFiles/propertyFilesExplore.test.ts` — انتظار اتصال فیلتر به منبع پویا.
- `ZaminexF/src/features/propertyFiles/propertyListingForm.runtime.test.tsx` — fixture انتشار پویا و آزمون ارسال کانال سفارشی.

## بررسی و محدودیت

- ۶۲/۶۲ تست رابط در پنج فایل موفق: صفحه مدیریت، ثبت ملک، فرم مشترک عرضه، اکسپلور و سایدبار. شاهد `frontend-complete.log`.
- ۱۰/۱۰ تست واحد سرور بدون DB موفق؛ اعتبارسنجی، حفظ نام/انتخاب تاریخی، مجوز نوشتن، کد ثابت و پیش‌فرض فعال. شاهد `backend-unit-delivery.log`. runner فقط خطای اتصال DB را برای تست بدون DB ساکت می‌کند؛ هیچ نتیجه دیتابیسی از آن استنتاج نشود.
- lint و Vite در ساخت نهایی موفق (۱۰٫۹۶ ثانیه)؛ نتیجه دقیق در `build-delivery.log`. هشدار اندازه chunk باقی است. ساخت از کل سورس جاری و تغییرهای هم‌زمان نیز استفاده می‌کند؛ manifest خروجی، انتساب اختصاصی کل build به این درخواست نیست.
- `makemigrations --check --dry-run`: بدون تغییر گمشده؛ اتصال به تاریخچه DB ممکن نبود. AST منابع تغییرکرده و state گراف migration بدون اتصال DB بررسی شدند.
- اجرای اولیه تست‌ها، اشکال fixture نام serializer/محیط jsdom و کاربرد نادرست API مؤلفه Input را روشن کرد؛ اصلاح شدند. رندر ایستای اکسپلور نیز نیاز getServerSnapshot داشت و با اصلاح hook دوباره سبز شد. لاگ‌های اولیه شاهد نتیجه نهایی نیستند.
- یک تست اضافه `managementRoles.test.ts: keeps hard exclusions even with all permissions` شکست خورد؛ روی صفحات قدیمی است و صفحه کانال در آن فهرست نیست. این نوبت baseline مستقل آن اجرا نشد؛ نتیجه سراسری موفق ادعا نمی‌شود. شاهد `frontend-final.log`.
- دو تست دیتابیسی نوشته شدند ولی اجرا نشدند. اتصال PostgreSQL اصلی و راه‌اندازی PostgreSQL مستقل روی TCP و Unix socket با Operation not permitted مسدود بودند؛ `postgres-start-blocked.log`. cluster آزمایشی init شد ولی هیچ سروری راه نیفتاد؛ فرایند DB یا تست فعالی باقی نیست.
- مرورگر طبق دستور اجرا نشد. کل suite، typecheck مستقل، API زنده و آزمون DB انجام نشدند. داده اصلی و تنظیم/وابستگی تغییر نکردند؛ commit/push/restart و استقرار بیرونی انجام نشدند.

## فعال‌سازی و ادامه

سورس و build آماده‌اند؛ فعال‌سازی DB **مسدود/انجام‌نشده** است. برنامه‌نویس پس از پشتیبان و بررسی plan، migrationهای `basics.0018`، `crm.0047` و `listings.0016` را روی PostgreSQL مقصد اعمال کند؛ سپس سورس و build هماهنگ و reload معمول بک‌اند. پیش از migration صفحه جدید و مصرف‌کنندگان پویا برای سرویس‌دهی آماده نیستند. طرح فعلی انتقال داده قدیمی لازم ندارد؛ seed فقط مقدارهای مرجع را اضافه می‌کند و مقدار فیلدهای قبلی حفظ می‌شود. در برگشت نسخه، ابتدا وابستگی نسخه کد به جدول/گزینه سفارشی بررسی شود؛ حذف جدول پس از ایجاد گزینه سفارشی بدون نگهداری مرجع نام‌ها انجام نشود.

دو آزمون DB پس از دسترسی اجرا شوند: `apps.basics.tests.test_marketing_channels.MarketingChannelDatabaseTests`. بررسی دستی ظاهر و مسیر با کاربر است. سند وضعیت و تحویل نقطه ورود ادامه‌اند.


یادداشت تحویل هم‌زمان: در کنترل آخر، hash دو فایل `ZaminexB/apps/crm/services/supply_workflow.py` و `ZaminexF/src/shared/lib/permissions.tsx` پس از checkpoint این کار تغییر کرده بود؛ جزئیات در `docs/data/channels-2026-11-20/concurrent-edits.json`. اتصال‌های validate/default_channel و مجوز manage-channels همچنان در سورس موجودند. تغییر بعدی به این درخواست نسبت داده نمی‌شود؛ manifestمنبع، checkpointهنگام گزارش است و تضمین hashآخرین کارهم‌زمان نیست. build و نتایج تست متعلق به اجرای ثبت‌شده‌اند؛ برای انتقال نهایی سورس تمام گفتگوها، build و بررسی تازگی دوباره انجام شود.


## ۲۰ نوامبر ۲۰۲۶ — تکمیل فعال‌سازی کانال‌ها در محیط محلی (ادامه این گفتگو)
خواسته: رفع مانع دسترسی و ادامه کار گفتگوی «مدیریت کانال‌های ورودی». انجام‌شده: اتصال PostgreSQL اصلی موفق؛ برنامه دقیقاً سه مهاجرت basics.0018_marketingchannel، crm.0047_alter_propertyregistrationrequest_lead_source و listings.0016_alter_propertyfile_publish_channel بود و هر سه اعمال شدند. قبل جدول مرجع وجود نداشت و فعال‌سازی مسدود بود؛ اکنون ۸منبع ورودی و۶کانال انتشار موجودند. داده قدیمی حذف/بازنویسی نشد؛ فقط جدول مرجع/seed و metadataفیلدها مطابق سه migration تغییر کردند.
پشتیبان کامل خصوصی پیش از تغییر گرفته شد؛ مسیر، اندازه وSHA256 در `docs/data/channels-activation-2026-11-20/backup-plan.json`؛ دسترسی پوشه۷۰۰/فایل۶۰۰، pg_restore --list و خواندن کامل آرشیو موفق. restoreواقعی پشتیبان آزمایش نشد. آزمون اولیه ساختDB به دلیل نداشتن CREATEDB متوقف شد؛ بدون تغییر مجوز حساب برنامه، PostgreSQL۱۸ مستقل روی۵۵۴۴۹ ساخته شد و۱۲/۱۲تست ماژول apps.basics.tests.test_marketing_channels شامل دو تستDB موفق شدند. هشدار pg_trgm/localeC فقط درDBموقت ثبت شد؛ DBآزمون حذف وclusterمتوقف شد.
lint/build تازه موفق؛ Vite۱۲٫۲۹ثانیه با هشدارchunk. سرویس محلی۸۰۰۱ ازPID1648062 بهPID1833764 بازبارگذاری شد؛ نمونه قبلی پس از آزادکردن پورت و ماندن در تخلیه، خاتمه داده شد. APIزنده با نشست تشخیصی موقت مجاز، HTTP۲۰۰ و۱۴رکورد برگرداند؛ نشست درfinallyپاک شد و هیچcookie/token/مسیرخصوصی ذخیره نشد. درخواست اولیه بدون grantورودی۴۰۴بود؛ این نشانه خرابیAPIنبود. فرایند سرویس جدید عمداً فعال است؛ هیچ تست/build/PGموقت فعال نماند.
فایل‌های ویرایش همین نوبت: `docs/WORK-STATUS.fa.md` برای پیشرفت/پایان؛ `docs/DEVELOPER-HANDOFF.fa.md` برای تحویل افزایشی؛ `docs/marketing-channels-2026-11-20.fa.md` برای افزودن نتیجه فعال‌سازی. فایل‌های شاهد ساخته‌شده: `docs/data/channels-activation-2026-11-20/backup-plan.json`، `backend-tests.log` (توقف مجوزساختDB)، `initdb.log`، `backend-isolated-tests.log`، `build.log`، `live-api.json` و `build-files.json`. خروجی ساخت بازتولیدشده زیر `ZaminexB/static/frontend/`؛ مسیر دقیق تک‌تک فایل‌های خروجی درbuild-files.json. فایل محصول/مهاجرت/تنظیمات/وابستگی ویرایش نشد؛ تغییرهای پیشین و هم‌زمان به این کار نسبت داده نمی‌شوند.
مرورگر، پذیرش دستی، کلsuite وtypecheckمستقل اجرا نشدند؛ commit/push/استقرار بیرونی انجام نشد. وضعیت این فعال‌سازی محلی: انجام‌شده. قدم بعد کاربر: تازه‌سازی کامل و رفتن به اطلاعات پایه ← کانال‌های انتشار و ورودی. برنامه‌نویس برای مقصد دیگر باید پشتیبان/plan همان مقصد، همین سه migration و انتقال هماهنگ منبع/build وreloadرا انجام دهد؛ نتیجه این محیط جایگزین بررسی مقصد نیست.


## ۲۱ نوامبر ۲۰۲۶ — تحویل دو تب و مودال‌های مدیریت کانال‌ها (همین گفتگو)
خواسته کاربر: جداسازی دو فهرست در دو نمای قابل تعویض با تب، افزودن و ویرایش با مودال. انجام‌شده در سورس و build: تب منابع ورودی پیش‌فرض و تب کانال‌های انتشار، هرکدام لیست/شمارش/توضیح مصرف و دکمه افزودن مستقل. قبل دو کارت هم‌زمان و ورودی افزودن داخل صفحه و بدون ویرایش بود؛ اکنون فقط نمای فعال دیده می‌شود و افزودن/ویرایش نام در WorkspaceDialog مشترک باز می‌شود. PATCH فقط labelمی‌فرستد؛ شناسه/کد/نوع دست‌نخورده می‌مانند. حذف نرم موجود حفظ و تأیید آن به مودال واقعی مشترک منتقل شد. خطا داخل مودال همراه حفظ متن، قفل ارسال تکراری و بستن حین ذخیره، تب با صفحه‌کلید، حالت بارگیری/خالی/خطا و تلاش دوباره وجود دارند. نام تازه پس از refreshمرجع در نمایش مصرف‌کنندگان استفاده می‌شود.
فایل‌های محصول همین نوبت: `ZaminexF/src/features/settings/pages/MarketingChannelsPage.tsx` بازچینی و جریان افزودن/PATCH/حذف؛ `ZaminexF/src/features/settings/marketingChannels.runtime.test.tsx` تطبیق آزمون‌های قبلی و افزودن ویرایش/خطا/صفحه‌کلید/قفل ذخیره. `DESIGN.md` قرارداد این صفحه را به‌صورت افزایشی ثبت کرد. `docs/WORK-STATUS.fa.md` وضعیت شروع/پایان، `docs/DEVELOPER-HANDOFF.fa.md` تحویل و `docs/marketing-channels-2026-11-20.fa.md` یادداشت ادامه گرفتند. خروجی ساخت در `ZaminexB/static/frontend/` بازتولید شد؛ فهرست دقیق فایل‌ها وhashدر `docs/data/channels-tabs-2026-11-21/build-files.json`، منبع درsource-files.json. کارهای قبلی/هم‌زمان محفوظ و کلdiffفایل‌ها متعلق به این درخواست نیست.
شواهد ساخته‌شده زیر `docs/data/channels-tabs-2026-11-21/`: before/MarketingChannelsPage.tsx وbefore/marketingChannels.runtime.test.tsx نسخه قبل؛ red.log با۷شکست/۲موفق پیش‌ازپیاده‌سازی، tests.log با۹/۹موفق، final-tests.log با۱۰/۱۰موفق پس‌ازافزودن آزمون عدم‌ارسال‌تکراری و بررسی نام تازه؛ build.log باlintموفق وViteموفق۱۳٫۶۶ثانیه و هشدارchunk؛ source-files.json وbuild-files.json؛ ui-audit.log وui-audit-result.json. ممیزیstrictسراسری باtimeout۳۰ثانیه/exit۱۲۴بدونJSONمعتبر متوقف شد؛ موفقیت ممیزی یا کلsuiteادعا نمی‌شود. بازبینی ایستای جریان وdiff--checkفایل‌های همین‌کار موفق؛ هیچalert/confirm/promptبومی اضافه نشد.
DB/داده اصلی/مهاجرت/بک‌اند/تنظیم/وابستگی/سرویس تغییر نکردند؛ تست بک‌اند، کلsuite،typecheckمستقل و مرورگر طبق دامنه اجرا نشدند. بررسی دیداری با کاربر است؛ آزمون خودکار تأیید مرورگر نیست. هیچ فرایند تست/ساخت/ممیزی فعال باقی نیست. commit/push/استقرار بیرونی انجام نشد. برای انتقال این تغییر، منبع رابط وbuildهماهنگ منتشر شوند؛ migrationیاrestartبک‌اند برای همین تغییر لازم نیست. قدم بعد: تازه‌سازی کامل صفحه و بررسی دستی تب‌ها/مودال‌ها توسط کاربر. دامنه پیاده‌سازی و بررسی متمرکز این درخواست انجام‌شده است.
