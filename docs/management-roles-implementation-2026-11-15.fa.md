# تفکیک نقش‌های مدیریتی — پیاده‌سازی و تحویل ۱۵ نوامبر ۲۰۲۶

وضعیت: انجام‌شده در سورس، خروجی ساخت و دیتابیس محلی؛ تأیید مرورگری/استقرار بیرونی انجام نشده‌اند. طرح در همین گفتگو تأیید شد؛ هیچ حساب قبلی به نقش محدودتر تبدیل نشد.

## رفتار قبل و بعد
قبلاً ADMIN با گروه GENERAL_MANAGER و عنوان مبهم «مدیر» همه مجوزها را دور می‌زد؛ داخلی نقش پیش‌فرض نداشت. اکنون:

| نقش | شناسه نقش / گروه | اختیار |
|---|---|---|
| مدیر سیستم | ADMIN / SYSTEM_MANAGER | همه بخش‌ها؛ تنها نقش مجاز به مدیریت نقش و اعطای نقش/مجوز |
| مدیر کل | GENERAL_MANAGER / GENERAL_MANAGER | عملیات همه رنج‌ها؛ بدون اطلاعات پایه و مدیریت نقش |
| مدیر داخلی | INTERNAL_MANAGER / INTERNAL_MANAGER | عملیات همه رنج‌ها؛ بدون اطلاعات پایه، مدیریت نقش، قرارداد، مالی و کمیسیون |

اطلاعات پایه در این طرح شامل مناطق، کاربری/نوع ملک، ویژگی‌ها، انواع معامله و قالب قرارداد است. lookupهای خواندنی لازم فرم‌های عملیاتی باقی‌اند. محدودیت‌های مدیران جدید با گروه اضافی دور زده نمی‌شوند؛ مدیر سیستم می‌تواند دسترسی مجاز آن‌ها را از ماتریس کم کند، ولی نمی‌تواند مجوز ممنوعِ این دو نقش را فعال کند. هیچ حساب تازه‌ای به این نقش‌ها خودکار منتسب نشد. مدیریت کارکنان از اعطای نقش جداست؛ مدیران عملیاتی نمی‌توانند نقش یا رمز/پروفایل مدیر سیستم را تصاحب کنند.

## مجوزهای تکمیل‌شده
- role.manage: مدیریت نقش‌ها و اعطای دسترسی؛ فقط مدیر سیستم.
- workflow.manage: تنظیمات گردش کار؛ قابل اعطا/لغو با کنترل واقعی API.
- contract_template.manage: قالب قرارداد؛ اطلاعات پایه، برای دو مدیر عملیاتی ممنوع؛ برای نقش غیرمدیریتی با مجوز صریح قابل واگذاری است.
- notification.manage: تنظیمات اعلان و پیامک؛ قابل اعطا/لغو؛ نمایش کلید خام سرویس همچنان فقط مدیر سیستم.

کد ناموجود property_file.view در سه مسیر با listing.view موجود جایگزین شد؛ مجوز هم‌معنی اضافی ساخته نشد. ۱۵ کد از قبل موجود سرور که در PermissionCode/ALL_PERMISSION_CODES فرانت نبودند همسان شدند: case.reopen، case.assign_owner، case.assign_appraiser، property.view، listing.view/create/edit/status، introduction.view، viewing.view، deal.view، contract.view، ticket.view/create و report.view. بررسی literal guardهای سرور هیچ کد مصرف‌شده تعریف‌نشده دیگری پیدا نکرد؛ این یک بررسی ایستا است و اثبات پوشش تک‌تک عملیات پویا نیست.

## کنترل دسترسی و حفاظت داده
مدیر داخلی از APIهای قرارداد، مالی، کمیسیون، پرداخت و پیوست قرارداد منع می‌شود؛ querysetهای ثانویه، جستجوی سند، کاریز قرارداد، گزارش ترکیبی، تاریخچه مرتبط و بخش‌های رابط نیز محدود شدند. گزارش عملیاتی باقی است ولی بخش/شمار قرارداد و کمیسیون/مالی در پاسخ مربوط حذف می‌شود. سوابق مالی در مشاهده و حذف دسته‌ای لاگ محفوظ‌اند. اعلان‌های مالی قبلی پنهان می‌شوند؛ اعلان عملیاتی و شمار خوانده‌نشده حفظ می‌شود و کش داخلی کلید مستقل و invalidation دارد. گزارش قیمت عرضه، قیمت ملک و شاخص عملیاتی مذاکره، کمیسیون محسوب نمی‌شوند و در دامنه مجاز عملیات باقی‌اند.

## دیتابیس و انتقال
migration accounts.0036_management_roles فقط داده‌ای است؛ schema و وابستگی/تنظیمات پروژه تغییر نکرده‌اند. plan محلی فقط همین migration را داشت. قبل اجرا، گروه‌ها/مجوزها/عضویت‌ها و نقش‌ها بدون نام کاربری/رمز/توکن در [snapshot فعال‌سازی](management-roles-activation-2026-11-15.json) ثبت شدند. migration با OK اجرا شد؛ اتصال تازه حفظ شناسه گروه مدیر سیستم، عضویت و ADMIN بودن کاربران قبلی و وجود دو نقش مستقل را تأیید کرد. گروه SYSTEM_MANAGER یا نقش‌های رزروشده متعارض در مقصد باعث توقف امن migration می‌شوند؛ نباید گروه ناشناخته به مدیر سیستم ارتقا داده شود.

انتقال به مقصد: سورس و تمام خروجی هم‌نسخه را آماده کنید، backup معمول مقصد و plan را بررسی کنید و accounts.0036 را پیش از سرویس‌دهی کد جدید اعمال کنید؛ سپس وب و workerها طبق رویه معمول کد تازه را بارگذاری کنند. مهاجرت معکوس خودکار عمداً تعریف نشده، چون GENERAL_MANAGER اکنون هویت مستقلی است؛ برای بازگشت باید کد و داده نقش‌ها با snapshot/backup مقصد هماهنگ بازیابی شوند. کاربر صفحه/نشست را تازه کند تا مجوزهای جدید دریافت شوند. این نوبت restart،commit،push یا استقرار بیرونی انجام نشد.

## بررسی‌های واقعی
- هدفمند نهایی سرور:۴۵/۴۵،۶٫۹۶۱ثانیه،PostgreSQL مستقل؛ شامل حفظ migration و منع تصاحب حساب و اعلان تاریخی/کش. آزمون‌های نخست چهار شکست سیاست نقش، دو یافته بازبینی و دو نگاشت اعلان را پیش از اصلاح نشان دادند.
- هدفمند نهایی فرانت:۷فایل،۷۴/۷۴ در۱۳٫۴۶ثانیه. اجرای مستقل عامل فرانت نیز۱۵فایل،۹۱/۹۱ داشت؛ این دو مجموعه هم‌پوشانی دارند و جمع نمی‌شوند.
- lint/build نهایی موفق،Vite۳۱٫۴۸ثانیه؛ هشدار اندازهchunk. check پروژه صفر مسئله؛ migrate--check موفق؛ makemigrations accounts--check بدون تغییر؛ AST منابع پایتون موفق.
- رگرسیون گسترده اولیه سرور۲۰۹آزمون:۱۸۱موفق،۳شکست و۲۵خطا. دو انتظار نام گروه و سه mock با نقش جدید تطبیق و در مجموعه نهایی موفق شدند. بقیه در fixture family/CURRENT_DEAL_TYPE_CHOICES حذف‌شده، سیاست موبایل قدیمی، assertionمبلغ و mockپیامک بودند؛ baseline جدا برای کل بک‌اند اجرا نشد و کل suite سبز ادعا نمی‌شود.
- اجرای افزوده اعلان‌ها۵۴آزمون:۵۳موفق،۱شکست fixtureثبت وظیفه بدون due_at؛ تست‌های جدید نقش/اعلان موفق بودند. این fixture نامرتبط اصلاح نشد.
- فرانت کامل هنگام ادغام:۲۰۰فایل،۱۲۹۲آزمون؛۱۲۸۱موفق/۱۱شکست. سه مورد مرتبط با فایل‌های درحال تغییر در اجرای نهایی هدفمند موفق شدند؛ timeoutانتخاب محله تکرار نشد. هفت شکست باقی درbaseline بازتولید شدند: مسیرکاریزAdmin،عنوان قدیمی تنظیمات معامله،پوشش راهنمای نوع ملک،دوکلاس رنگdark دریک آزمون،textboxویرایش بندقرارداد ودوtimeoutانتخاب متقاضی. اجرای کامل نهایی دوباره انجام نشد؛ تأیید سراسری ادعا نشود.
- بازبینی مستقل: دو یافته حذف لاگ مالی و بازبینیlegacyحساب مدیر سیستم با تست قرمز→سبز اصلاح شدند؛ بازبینی پیگیری یافته عملی تازه نداشت.
- مرورگر،SMSواقعی،کلsuiteبک‌اند،استقرار/restart/commit/push انجام نشدند.

جزئیات ماشینی نتایج: [verification](management-roles-verification-2026-11-15.json). فهرست مسیر/SHA256 همه منابع مربوط و تمام خروجی ساخت: [manifest](management-roles-manifest-2026-11-15.json). build خروجی workspace فعلی است؛ تغییرهای از قبل موجود یا هم‌زمان به این درخواست نسبت داده نمی‌شوند. برای دو صفحه متقاضی و سرویس inquiry_workflow فقط دلیل محدود جدول زیر مربوط به این نوبت است.

## تمام فایل‌های منبع این تغییر
| مسیر دقیق | دلیل تغییر همین نوبت |
|---|---|
| `ZaminexB/apps/accounts/models.py` | افزودن دو نقش و نگاشت گروه مستقل مدیر سیستم؛ حفظ ADMIN |
| `ZaminexB/apps/accounts/permission_catalog.py` | تعریف چهار مجوز و پیش‌فرض و مرزهای سه نقش |
| `ZaminexB/apps/accounts/permissions.py` | تفکیک دسترسی سراسری از bypass مدیر سیستم؛ ممنوعیت قطعی حتی با گروه اضافی |
| `ZaminexB/apps/accounts/scoping.py` | دسترسی عملیات همه رنج‌ها و حفاظت حساب‌های مدیریتی |
| `ZaminexB/apps/accounts/presentation.py` | نام فارسی، نقش فرانت و صفحه آغاز درست |
| `ZaminexB/apps/accounts/signals.py` | seed نقش‌ها و مجوزها؛ عدم بازاعطای لغوهای قبلی؛ گروه مدیر سیستم |
| `ZaminexB/apps/accounts/views.py` | اعطای نقش فقط مدیر سیستم، ماتریس، کارکنان و رنج‌ها |
| `ZaminexB/apps/accounts/serializers.py` | قابل انتساب بودن نقش‌های جدید و منع تعیین نقش توسط غیرمدیر سیستم |
| `ZaminexB/apps/accounts/admin.py` | ورود ادمین Django فقط با گروه واقعی مدیر سیستم |
| `ZaminexB/apps/accounts/sms.py` | ورود پیامکی نقش‌های جدید و حفظ مدیر سیستم |
| `ZaminexB/apps/accounts/management/commands/bootstrap_general_manager.py` | حفظ نام فرمان سازگار، ساخت حساب دارای گروه SYSTEM_MANAGER |
| `ZaminexB/apps/accounts/test_presentation.py` | هماهنگی آزمون نمایش نقش مدیر سیستم |
| `ZaminexB/apps/accounts/test_management_roles.py` | آزمون جدید مرز نقش، migration، API، کارکنان، اعلان و گزارش |
| `ZaminexB/apps/accounts/migrations/0036_management_roles.py` | انتقال یک‌باره گروه قدیمی، حفظ عضویت و ساخت دو نقش و چهار مجوز |
| `ZaminexB/apps/crm/views.py` | منع مسیرهای قرارداد/مالی داخلی، اتصال مجوز گردش/قالب و اصلاح کد مشاهده عرضه |
| `ZaminexB/apps/crm/foundation_api.py` | context واقعی مدیر سیستم و حفاظت بازبینی legacy کارکنان |
| `ZaminexB/apps/crm/sms_api.py` | مجوز اعلان قابل واگذاری؛ نمایش کلید محرمانه فقط مدیر سیستم |
| `ZaminexB/apps/crm/services/access.py` | queryset قرارداد/کمیسیون/پرداخت برای مدیر داخلی خالی است |
| `ZaminexB/apps/crm/services/foundation.py` | حفاظت سرویس ذخیره کارکنان در برابر تغییر مدیر سیستم |
| `ZaminexB/apps/crm/services/pipeline_board.py` | حذف داده قرارداد/مالی گزارش داخلی و جلوگیری از کاریز قرارداد |
| `ZaminexB/apps/crm/services/__init__.py` | انتخاب مسئول پرونده با نقش‌های سراسری جدید |
| `ZaminexB/apps/crm/services/supply_workflow.py` | حفظ گیرنده مدیر سیستم و پشتیبانی مدیران عملیاتی |
| `ZaminexB/apps/crm/services/inquiry_workflow.py` | همان نگاشت مدیران برای عملیات متقاضی؛ تغییرات معرفی هم‌زمان متعلق به این کار نیستند |
| `ZaminexB/apps/crm/services/commission_policy.py` | شناسه مستقل سهم نقش مدیر سیستم و مدیر کل |
| `ZaminexB/apps/crm/tests/test_foundation.py` | تطبیق انتظار و حذف عضویت با گروه جدید مدیر سیستم؛ fixtureهای دیگر دست‌نخورده |
| `ZaminexB/apps/common/views.py` | حفاظت تغییر رمز حساب مدیریتی و نگاشت گیرنده مدیر سیستم |
| `ZaminexB/apps/common/access.py` | دامنه سراسری املاک برای هر سه مدیر |
| `ZaminexB/apps/common/document_search.py` | جلوگیری از نتیجه قرارداد برای مدیر داخلی |
| `ZaminexB/apps/common/media.py` | منع دریافت پیوست قرارداد توسط مدیر داخلی |
| `ZaminexB/apps/common/cache_invalidation.py` | ابطال کش هر سه مدیر سراسری پس از تغییر عملیات |
| `ZaminexB/apps/common/management/commands/benchmark.py` | جستجوی حساب مرجع مدیر سیستم با نام گروه جدید |
| `ZaminexB/apps/common/tests/test_document_search_access.py` | تطبیق mock مجوز نمایش کلید با مدیر سیستم؛ مسیر واقعی با آزمون یکپارچه جدا بررسی شد |
| `ZaminexB/apps/activity/views.py` | عنوان نقش، سوابق سراسری و حفاظت سوابق مالی در GET/DELETE/فهرست کاربران |
| `ZaminexB/apps/analytics/views.py` | دامنه تحلیل کارشناسان و املاک برای مدیران عملیاتی |
| `ZaminexB/apps/notifications/views.py` | پنهان‌سازی اعلان‌های مالی تاریخی و جداسازی کش داخلی؛ حفظ اعلان عملیاتی |
| `ZaminexB/apps/notifications/services.py` | حفظ گیرنده مدیر سیستم، منع گیرنده داخلی مالی و ابطال دو کلید کش |
| `ZaminexB/apps/basics/views.py` | جایگزینی property_file.view ناموجود با listing.view موجود |
| `ZaminexB/apps/properties/views.py` | گسترش دامنه عملیات/فیلتر مدیران به دو نقش جدید |
| `ZaminexB/apps/properties/serializers.py` | اعتبارسنجی و قابلیت‌های مدیریتی املاک برای نقش‌های جدید |
| `ZaminexB/apps/listings/views.py` | دامنه سراسری عرضه و کنترل عملیات مدیران |
| `ZaminexB/apps/listings/serializers.py` | مجوز انتساب عرضه با نقش‌های مدیریتی جدید |
| `ZaminexB/apps/tickets/views.py` | مدیریت تیکت، گیرنده و دامنه برای نقش‌های جدید |
| `ZaminexB/apps/tickets/access.py` | پذیرش مدیران جدید به‌عنوان گیرنده فعال و دامنه سراسری |
| `ZaminexB/apps/tickets/serializers.py` | قابلیت‌های ویرایش/مکالمه مدیریتی برای نقش‌های جدید |
| `ZaminexF/src/shared/lib/types.ts` | نوع‌های مستقل نقش فرانت |
| `ZaminexF/src/shared/lib/permissions.tsx` | مرز قطعی نقش‌ها، چهار مجوز تازه و همسان‌سازی۱۵کد قبلاً جاافتاده با کاتالوگ سرور |
| `ZaminexF/src/shared/lib/navigation.ts` | منو و تنظیمات نقش‌های جدید و مجوز مستقل قالب؛ حفظ اطلاعات پایه مختص مدیر سیستم |
| `ZaminexF/src/shared/lib/useRoles.ts` | انتساب دو نقش مدیریتی به‌عنوان نقش پایه؛ انتخاب نقش فقط توسط مدیر سیستم |
| `ZaminexF/src/shared/lib/managementRoles.test.ts` | آزمون نقش‌ها، منو، مجوز یا منع نمایش مالی/قرارداد |
| `ZaminexF/src/shared/lib/managementPermissions.runtime.test.tsx` | آزمون نقش‌ها، منو، مجوز یا منع نمایش مالی/قرارداد |
| `ZaminexF/src/app/App.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/consultants/components/AddConsultantPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/consultants/components/EditConsultantPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/CrmPages.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/pages/ReviewsQueuePage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/pages/PipelinesPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/pages/ContractsPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/pages/ReportsPage.tsx` | جلوگیری از نمایش بخش‌ها و لینک‌های مالی/قرارداد برای مدیر داخلی |
| `ZaminexF/src/features/crm/pages/DealsPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/pages/CrmSettingsPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/reportsFilters.runtime.test.tsx` | آزمون نقش‌ها، منو، مجوز یا منع نمایش مالی/قرارداد |
| `ZaminexF/src/features/crm/lib/reportMetricTarget.ts` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/lib/commercialDomain.ts` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/crm/lib/supplyDomain.ts` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/settings/pages/SettingsPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/dashboard/CrmOperationsSummary.tsx` | جلوگیری از نمایش بخش‌ها و لینک‌های مالی/قرارداد برای مدیر داخلی |
| `ZaminexF/src/features/dashboard/AdminDashboard.tsx` | جلوگیری از نمایش بخش‌ها و لینک‌های مالی/قرارداد برای مدیر داخلی |
| `ZaminexF/src/features/dashboard/dashboardWorkPreview.runtime.test.tsx` | آزمون نقش‌ها، منو، مجوز یا منع نمایش مالی/قرارداد |
| `ZaminexF/src/features/properties/PropertiesPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/properties/pages/PropertyDetail.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/propertyFiles/pages/PropertyFilesPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/propertyFiles/lib/propertyFileListState.ts` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/tasks/pages/TasksWorkspacePage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/tasks/pages/MyTasksPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/features/tickets/pages/TicketsPage.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/shared/components/TaskCreator.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/shared/components/TaskCreator.runtime.test.tsx` | آزمون نقش‌ها، منو، مجوز یا منع نمایش مالی/قرارداد |
| `ZaminexF/src/shared/components/NotifDrawer.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/mounts/propertyFileListMount.tsx` | هماهنگی دامنه و قابلیت عملیاتی دو نقش مدیر جدید، با حفظ اختیار انحصاری مدیر سیستم |
| `ZaminexF/src/shared/lib/navPages.test.ts` | آزمون نقش‌ها، منو، مجوز یا منع نمایش مالی/قرارداد |
| `ZaminexF/src/features/crm/pages/InquiriesPage.tsx` | فقط پنهان‌کردن تب قرارداد برای مدیر داخلی؛ اصلاح معرفی هم‌زمان به این نوبت نسبت داده نمی‌شود |
| `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` | فقط پشتیبانی دو مدیر در ارجاع/مالکیت عملیات و اجازه قرارداد برای مدیر کل؛ تغییرهای دیگر هم‌زمان مستقل‌اند |

## اسناد ساخته/ویرایش‌شده
- docs/superpowers/specs/2026-11-15-management-roles-design.fa.md: طرح تأییدشده و مرز نقش‌ها.
- docs/superpowers/plans/2026-11-15-management-roles.md: برنامه اجرا.
- docs/management-roles-activation-2026-11-15.json: snapshot و تأیید فعال‌سازی داده.
- docs/management-roles-manifest-2026-11-15.json: همه مسیرها و hashهای منبع/خروجی ساخت.
- docs/management-roles-verification-2026-11-15.json: نتایج واقعی و محدودیت آزمون‌ها.
- docs/management-roles-implementation-2026-11-15.fa.md: همین گزارش.
- docs/inquiry-history-investigation-2026-11-15.fa.md: بررسی جداگانه تصویر تاریخچه؛ بدون اصلاح آن محصول.
- docs/WORK-STATUS.fa.md و docs/DEVELOPER-HANDOFF.fa.md: ثبت افزایشی پیشرفت و تحویل.

هیچ فایل محصولی حذف نشد؛ فایل‌های قدیمی hashدار build با ساخت معمول جایگزین شدند و فهرست نهایی کامل درmanifest است. اسکریپت‌ها و DBهای موقت آزمون برای انتقال محصول لازم نیستند. فایل‌های تولیدشده اسناد فقط داده نقش/نتیجه بررسی دارند و رمز/کوکی/توکن ندارند.
