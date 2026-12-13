# تحویل جست‌وجوی املاک و فایل عرضه — ۲۱ نوامبر ۲۰۲۶

## خواسته و نتیجه

کاربر طرح پنل داخل صفحه را تأیید و اجرای حرفه‌ای هر دو جست‌وجو با تطبیق تیک ویژگی‌ها را خواست؛ در ادامه گفت داده‌های قدیمی مهم نیستند. تبدیل/بازسازی داده قدیمی اضافه نشد و هیچ داده‌ای حذف نشد. طرح: `docs/superpowers/specs/2026-11-20-property-search-design.fa.md`؛ برنامه: `docs/superpowers/plans/2026-11-21-property-search.md`.

قبل: جست‌وجوی املاک از اتصال جست‌وجوی تاریخی ناقص می‌خواند؛ فایل عرضه ویژگی پویا نداشت؛ رفتار اعمال بعضی فیلترها فوری و بعضی با دکمه بود. بعد: schemaاز اتصال فعال فرم و تیک جاری مشتق می‌شود؛ هر دو صفحه پنل مشترک دارند؛ ویژگی ملک در نتیجه فایل عرضه هم اعمال می‌شود. تغییر شرط‌ها draftو اعمال با دکمه/Enterاست؛ برچسب‌های شرط اعمال‌شده حذف تکی دارند؛ پاک‌کردن همه، بازه معتبر، انتخاب چندتایی واقعی، واحد روشن، پیام خطا/بارگذاری و تلاش دوباره اضافه شدند. مالی نسخه‌محور فعلی حفظ شد؛ درعرضه وعده جست‌وجوی کد داده نمی‌شود چونendpointآن را ندارد.

موقعیت از انتخابگرهای مشترک و اطلاعات پایه می‌آید؛ تغییر شهر محله را پاک می‌کند. تغییر نوع، ویژگی نامرتبط و مالی ناسازگار draftرا پاک و توضیح می‌دهد؛ نتایج تا اعمال تازه ثابت می‌مانند. متراژ تکراری درویژگی‌ها نمایش ندارد. پایه متراژ مستقل از تیک اختصاصی نوع است. گروه امکانات ازisFacilityو ورودی‌ها ازنوع/گزینه‌های تعریف می‌آیند. شرایط/page/pageSizeباnamespaceهرصفحه درURLحفظ و حالت embeddedازURLوالد جداست. محدوده مجوز و مسئولیت، کارت/جدول و جریان معرفی عوض نشدند.

## مسیرهای دقیق منبع

فهرست۲۲مسیر/hashو وجودsnapshotدر [source-files.json](data/search-redesign-2026-11-21/source-files.json) است. فایل‌های موجودِ ویرایش‌شده:

- `ZaminexB/apps/basics/views.py`: schemaازاتصال فرم فعال و تیک جاری.
- `ZaminexB/apps/basics/serializers.py`: category/isFacility/inputTypeبرایschema.
- `ZaminexB/apps/properties/views.py`: اعمال فیلتر معتبر نوع انتخابی و متراژ پایه.
- `ZaminexB/apps/listings/views.py`: اعمال ویژگی ملک/فایل و متراژ روی عرضه.
- `ZaminexB/apps/basics/tests/test_search_filters.py`: آزمون اتصال فرم مطابق قرارداد مصوب و اعطای صریح viewدرfixtureآزمون scope؛ assertionیاtestحذف نشد.
- `ZaminexF/src/features/properties/PropertiesPage.tsx`: پنل مشترک، applied،URL،صفحه‌بندی و مدیریت پاسخ قدیمی/خطا.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx`: همان پنل و تفکیک خطا/صفر؛ جریان کارت/معرفی حفظ.
- `ZaminexF/src/shared/lib/propertyFileExplore.ts`: پارامترهای داخلی صفحه ازAPIحذف می‌شوند.
- `ZaminexF/src/shared/components/ui/DynamicSearchFilters.tsx`: rendererنوع‌محور،چندگزینه‌ای،واحد،خطا وhookschemaباقابلیت retry/لغو.
- `ZaminexF/src/shared/components/ui/SelectField.tsx`: نام دسترس‌پذیر انتخابگر ازعنوان؛ جزءمشترکدوباره ساخته نشد.
- `ZaminexF/src/shared/components/ui/LocationSelect.tsx`: hookموقعیت error/retryمی‌دهد؛ APIقدیمی مصرف‌کنندگان حفظ.
- `ZaminexF/src/features/propertyFiles/propertyFilesExplore.runtime.test.tsx`: fixtureپاسخ تازه برای درخواست‌هایschema،انتظارپایانloadingواثباتعدمemptystateهنگامخطا.

فایل‌های ساخته‌شده:

- `ZaminexB/apps/common/search_attributes.py`: شرط نوع‌دار دامنه ملک/فایل،اعتبارسنجی،وجودمقدار،OR/ANDو مقایسه اعشاری متراژ.
- `ZaminexB/apps/basics/tests/test_search_redesign.py`:۱۲آزمون تازه شاملendpointواقعی و تغییرتیکازAPI/کش.
- `ZaminexF/src/shared/components/search/SearchPanel.tsx`: پنل مشترک دوصفحه.
- `ZaminexF/src/shared/lib/searchFilters.ts`: شرط/برچسب/normalize/validation.
- `ZaminexF/src/shared/lib/useSearchPanel.ts`: نگهداریشرایط/URLوembedded.
- `ZaminexF/src/shared/components/search/SearchPanel.runtime.test.tsx`:draft،false،بازه،schemaerror/retryوحذفشرط.
- `ZaminexF/src/shared/components/search/searchLocations.runtime.test.tsx`:خطایموقعیت/retry.
- `ZaminexF/src/shared/lib/searchFilters.test.ts`:شمارش،صفر،false،اعشار،namespaceوexistsعددی/تاریخ.
- `ZaminexF/src/shared/lib/useSearchPanel.runtime.test.tsx`:URL/embedded.
- `ZaminexF/src/features/properties/propertySearch.runtime.test.tsx`:عدمfetchتااعمالdraft.

هیچمنبع محصول حذف نشد. snapshotها فقط برای مسیرهای موجود درmanifestدرپوشهbeforeهستند؛ snapshotکامل۲۲مسیر ادعا نمی‌شود. تغییرهای قبلی/هم‌زمان به اینکار نسبت داده نشدند. هیچbranchswitch،commitیاpushانجام نشد.

## قراردادAPI

`attr_<name>`وکران‌های`_min/_max`برایویژگیملک؛ درعرضه رویpropertyمرتبط اعمال می‌شوند. `fileattr_<name>`برایویژگیخودفایل و نوع معامله. multiselectبهJSONarrayدرمقدارپارامترمی‌آید؛ گزینه‌هایهمانویژگیOR،ویژگی‌هایجداAND. نوع/اتصال/تیک/گزینه معتبر کنترل و شرط شناخته‌شده نامعتبر با۴۰۰ردمی‌شود؛ کلید ناشناخته مصرف‌کننده قدیمی طبق سیاست قبلی نادیده می‌ماند. مسیرlegacyattrبدونانتخابنوع دراملاک حفظ است،اماUIجدیدویژگیبدوننوعنمی‌فرستد. `_page/_size`فقطstateرابط‌اندوAPIازpage/page_sizeاستفاده می‌کند. اعداد فارسی/عربی و اعشار normalizeمی‌شوند؛ areaستونصحیح است و castعددی ازقطع۸۰٫۵به۸۰جلوگیری می‌کند. schemaتازه با روشن/خاموش تیک ازAPIوinvalidatingcacheآزموده شد. migration/config/dependencyتازه لازم نیست.

## بررسی‌های واقعی و محدودیت‌ها

- **۳۷/۳۷آزمون سرور مرتبط موفق**،۴٫۱۰۳ثانیه،بدونsilenceبررسیassetدر اجرایآخر: `backend-final-37.log`. شامل۱۲تستجدیدو۲۵رگرسیوناطلاعاتپایه.
- **۳۶/۳۶آزمون متمرکز رابط در۷فایل موفق**: `frontend-final.log`.
- **۱۶۱۴/۱۶۱۴آزمون گسترده رابط در۲۴۱فایل موفق** در۹۳٫۴۱ثانیه: `frontend-full.log`. این اجرا checkpointپیش ازتکمله‌هایجزئیآخر بود؛ پس ازآن آزمون مرتبط۳۶تایی وbuildدوباره اجرا شدند.
- lint/buildنهایی موفق،Vite۸٫۳۷ثانیه باهشدارchunkبزرگ: `build-final.log`. بررسی مستقیم unsilencedفایل‌هایساخت و تازگی: `asset-check.log`،صفرمسئله. AST۷فایلPythonوwhitespaceمسیرهایویرایش موفق.
- typecheckمستقل به۳خطادرخارجتغییر رسید: ContractDetailsFormاحتمالundefinedطرفین،supplyDomainمقدارundefinedدرLastVisitedCaseوInputترکیبiconباcx؛ خطایnewSearchPanelدراجرایاولرفعوشدنومونهآخرخطایفایل‌هایاینکارندارد. شاهد `typecheck-final.log`؛ typecheckسبزاعلام نمی‌شود.
- اجرایstrictمهارتPremiumرویZaminexF/src،۸۵یافته سراسری داد:۸۳violationو۲unresolved. درمحصولتغییریافتهاینکار یافته‌اینبود؛ یکunresolvedبهselectبومیِmockآزمونپنل اشاره می‌کند،نهUIمحصول؛ دیگریUnifiedSelectموجوداست. کلپروژهپاکاعلام نمی‌شود. auditاول بارناخواستهرویrootگسترده اجراشدوباSIGINTمتوقف،سپسscopeصحیحرابطاجراشد. شاهد `premium-audit.json`وconfig/log.
- مجموعهقدیمی `tests_staff_explorer` موفق نبود:۲۴تست،۳۶شکستsubtestو۲خطا. هماننتیجهبافیلترنسخهقبلهمتکرارشد (`staff-baseline.log`)؛ اصلاحfixtureهایقدیمیدسترسی/مسیرها خارجاینکاراست. اجرایترکیبیقبل‌ازاصلاحfixtureviewویژگی‌ها۳۷شکست/۲خطاداشت؛ آن۱شکستمرتبطبامجوزصریحfixtureرفعشد. خطایbaselineبهتغییرمحصولنسبتداده نمی‌شود.
- کنترلمنفیschemaنسخهقبل،ویژگیفرمبدونsearchlinkراجاانداخت (`schema-before-red2.log`)؛ کنترلمنفیفیلترعرضهقبلی،دوگزینهبه‌جاییکیبرگرداند (`file-before-red.log`). هر دو انتظاردرنسخهجدیدسبزشدند. نقصexistsوerror/emptyباRED/GREENثبت‌شدند. setupاولآزمونبهfixtureبدونکاربری/نسخهویکبارمسیرکاریخورد؛ تصحیحشدونتیجهناقصموفقاعلامنشد.
- بازبینی مستقل:existsعددی/core،existsتاریخ،تفکیکخطا/صفر و وعدهجست‌وجویکد بررسی و رفع؛ خطایموقعیتهمدرhookمشترکباretryرفعشد. مرورگر/تأییددیداری،کلbackend،پیامکواقعیواستقراربیرونی اجرا نشدند.

## داده، ساخت و سرویس

DBاصلی،دادهکاربران،نقش‌ها،مهاجرت،وابستگیوتنظیماتتغییرنکردند. PostgreSQL۱۸موقتروی۵۵۴۷۹فقطبرایآزمونساختهشد؛هشدارlocaleC/pg_trgmفقطهماننمونهوجودداشتوپسازپایانمتوقفشد (`test-db-stop.log`). تنظیمموقتsilenceassetدرحینویرایشاستفادهوبیشازاجرایآخرحذفشد؛تنظیمتستبرایشاهدحفظاست.

خروجیساختزیر`ZaminexB/static/frontend/`بازتولیدشد؛۱۳۳فایل/hashدر `build-files.json`. موجودیقبل‌ازساختاولنگرفتهشد،پسفهرستحذف‌هایقبلحدسزده‌نمی‌شود. buildمنبعجاریپروژهرامصرفکرد،نهفقط۲۲فایلهذا؛کارهایهم‌زمانبه اینکارنسبتداده نمی‌شوند.

همانسرویسUvicornمحلی۸۰۰۱باهمانفرمانومحیطازPID10745به31066بازبارگذاریشد. پسازانتظار۱۵ثانیهتوقفاجباریلازمشد؛نمونهتازهعمداًفعالاست. محیطفقطدرحافظهخوانده‌شدوذخیرهنشد. HTTPریشه۴۰۴نشان‌دهندهپاسخ‌گوییسروربدوننشستاست،نهتأییدUIیاجست‌وجویحساب؛شاهد `reload.json`. logاجرایسرویسدر`ZaminexB/logs/search-redesign-server-2026-11-21.log`است؛اطلاعاتورودذخیرهنشد.

## اقدام انتقال

backendوfrontend/buildهماهنگ منتقل وbackendطبقروالreloadشود؛migrationتازه‌ایلازم نیست. بررسی ظاهری باکاربرپسازتازه‌سازیکاملصفحه است. تغییرتیکبرایصفحه‌بازپسازدریافتتازهschemaمنعکس می‌شود،نهpushزنده. وضعیتاینقابلیتدرسورس/آزمون/ساختومحیطمحلیانجام‌شده؛پذیرشمرورگریواستقراربیرونیانجام‌نشده است.
