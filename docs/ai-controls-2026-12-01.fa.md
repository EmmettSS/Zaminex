# کنترل محل‌های هوش مصنوعی — تحویل ۱ دسامبر ۲۰۲۶

## خواسته و نتیجه
طرح کاربر تأیید و پیاده‌سازی شد: تنظیمات ← هوش مصنوعی، مسیر `/app/settings/ai/`، دو کلید مستقل «تحلیل ملک» و «تحلیل کارمندان» و فاصله تحلیل مجدد کارکنان (۱ تا ۷۲۰ ساعت). وضعیت کلی سرویس فقط خواندنی است؛ اتصال/کلید API در ادمین فعلی باقی است و به این صفحه یا خروجی تنظیمات منتقل نمی‌شود.

قبل: فعال‌سازی کلی فقط در ادمین و تنظیم ساعت در گردش کار بود؛ انتخاب مستقل محل تحلیل وجود نداشت. بعد: هر محل مستقل ذخیره می‌شود؛ خاموش‌بودن کل سرویس همچنان غالب است. خاموش‌کردن، نمایش و درخواست تحلیل در رابط و خواندن کش/ساخت تحلیل در سرور را متوقف می‌کند؛ داده تحلیل قبلی حذف نمی‌شود. مجوز جدید `ai.manage` با عنوان «مدیریت تنظیمات هوش مصنوعی» در دسترسی‌ها ثبت شد؛ نقش‌های دیگر خودکار مجوز نگرفتند. مدیر سیستم از همان سیاست مجوز مؤثر موجود استفاده می‌کند. این مجوز دسترسی به داده یا تحلیل کارکنان/ملک را اضافه نمی‌کند؛ مجوز و قلمرو همان تحلیل‌ها حفظ شد.

کاربر دارای ai.manage می‌تواند تنظیمات را مدیریت کند. عنوان مدیر کل/داخلی بدون مجوز کافی نیست. API قدیمی گردش کار هم برای تغییر/خواندن ساعت تحلیل، مجوز جدید را کنترل می‌کند. رابط قبل از POST تحلیل، وضعیت امن قابلیت را می‌گیرد و در حالت نامشخص/خطا تحلیلی درخواست نمی‌کند. بررسی وضعیت هنگام بازکردن، برگشت فوکوس و رویداد ذخیره محلی تکرار می‌شود؛ پخش زنده تغییر به همه کاربران وجود ندارد. درخواست خارجی درحال اجرا در لحظه خاموش‌کردن قابل پس‌گرفتن نیست؛ درخواست بعدی کنترل تازه DB را می‌خواند.

بازبینی مستقل یک تداخل را پیدا کرد: فرم نامرتبط شرکت با instance قدیمی می‌توانست کلید خاموش‌شده را بازگرداند. ذخیره API شرکت و دو فرم ادمین به فیلدهای همان تغییر محدود شد؛ رگرسیون ابتدا ناموفق و بعد موفق شد. بازبین دوم رفع مورد را تأیید کرد؛ مرورگر یا تست مستقل توسط بازبین اجرا نشد.

## مسیر دقیق منبع و آزمون

| فایل | دلیل |
|---|---|
| `DESIGN.md` | ثبت افزایشی مالک اجزای جدید و رفتار فرم مطابق طراحی موجود |
| `ZaminexB/apps/accounts/migrations/0047_ai_manage_permission.py` | ثبت مجوز در کاتالوگ و auth بدون افزایش مجوز نقش‌های دیگر |
| `ZaminexB/apps/accounts/permission_catalog.py` | تعریف ai.manage و راهنما؛ پیش‌فرض فقط سیاست موجود مدیر سیستم |
| `ZaminexB/apps/analytics/ai_service.py` | کنترل تازه از DB پیش از کش/peek/ساخت و پس از انتظار قفل؛ یکسان‌سازی staff/consultant |
| `ZaminexB/apps/analytics/tests/test_ai_api_feedback.py` | افزودن stub صریح وضعیت روشن در fixture آزمون بدون DB؛ انتظارات سهمیه/کش/خطا حفظ شد |
| `ZaminexB/apps/analytics/tests/test_ai_generation_quota.py` | افزودن stub صریح وضعیت روشن در fixture آزمون بدون DB؛ انتظارات سهمیه/کش/خطا حفظ شد |
| `ZaminexB/apps/analytics/tests/test_ai_staff_cooldown.py` | افزودن stub صریح وضعیت روشن در fixture آزمون بدون DB؛ انتظارات سهمیه/کش/خطا حفظ شد |
| `ZaminexB/apps/analytics/views.py` | مجوز کامل پیش از خواندن وضعیت و توقف تحلیل خاموش پیش از استخراج گزارش |
| `ZaminexB/apps/common/admin.py` | همان حفاظت برای فرم‌های شرکت و اتصال سرویس در ادمین |
| `ZaminexB/apps/common/ai_settings.py` | API تنظیمات مجوزدار و وضعیت امن قابلیت؛ ذخیره اتمیک فقط فیلدهای ورودی |
| `ZaminexB/apps/common/migrations/0025_companysettings_ai_property_enabled_and_more.py` | افزودن دو ستون با مقدار True برای رکورد فعلی و پیش‌فرض آینده |
| `ZaminexB/apps/common/models.py` | دو کلید مستقل با پیش‌فرض روشن برای حفظ رفتار فعلی؛ کلید کلی سرویس محفوظ |
| `ZaminexB/apps/common/serializers.py` | ذخیره محدود اطلاعات شرکت برای جلوگیری از برگرداندن سیاست جدید با instance قدیمی |
| `ZaminexB/apps/common/tests/test_ai_controls.py` | ۱۶ سناریوی تازه مجوز، استقلال، ورودی نامعتبر، کش، قفل، مسیر مستقیم و ذخیره قدیمی |
| `ZaminexB/apps/common/urls.py` | ثبت دو endpoint جدید |
| `ZaminexB/apps/crm/views.py` | حفاظت ai.manage روی فاصله تحلیل در API قدیمی گردش کار و حذف از خروجی فاقد مجوز |
| `ZaminexF/src/app/App.tsx` | اتصال صفحه جدید به SettingsPage |
| `ZaminexF/src/features/consultants/pages/ConsultantsPage.tsx` | استفاده از کنترل مشترک برای کارمندان؛ سیاست نقش‌های قابل تحلیل قبلی محفوظ |
| `ZaminexF/src/features/consultants/pages/staffAnalytics.runtime.test.tsx` | تطبیق stub مرز تحلیل با جزء مشترک جدید؛ آزمون eligibility قبلی حفظ شد |
| `ZaminexF/src/features/crm/pages/CrmSettingsPage.ai.runtime.test.tsx` | تأیید حذف کنترل تکراری و نفرستادن ساعت از فرم قبلی |
| `ZaminexF/src/features/crm/pages/CrmSettingsPage.tsx` | انتقال کنترل ساعت به تب هوش مصنوعی و حذف فیلد از payload گردش کار |
| `ZaminexF/src/features/properties/components/PropertyAISummary.tsx` | استفاده از کنترل مشترک برای ملک |
| `ZaminexF/src/features/settings/components/AISettings.runtime.test.tsx` | آزمون ذخیره/مجوز/لغو/خطا/ورودی و ثبت مسیر و تب |
| `ZaminexF/src/features/settings/components/AISettings.tsx` | فرم مستقل با وضعیت سرویس، دو کلید، فاصله ساعتی، ذخیره تغییرهای واقعی و بازیابی خطا |
| `ZaminexF/src/features/settings/pages/SettingsPage.tsx` | نمایش فرم در تب مستقل |
| `ZaminexF/src/features/settings/settingsTabs.runtime.test.tsx` | افزودن تب جدید به انتظار ترتیب تب‌های واقعی |
| `ZaminexF/src/shared/components/ui/AIAnalysis.runtime.test.tsx` | آزمون بخش خاموش، مجوز، لغو، خطا و پاسخ دیررس |
| `ZaminexF/src/shared/components/ui/AIAnalysis.tsx` | مالک مشترک بررسی وضعیت پیش از POST؛ کنترل مجوز و پاسخ قدیمی و تازه‌سازی هنگام فوکوس/ذخیره |
| `ZaminexF/src/shared/components/ui/AIDescription.tsx` | شناخت پاسخ ai_disabled بدون گزارش خطای ارائه‌دهنده |
| `ZaminexF/src/shared/lib/appRouting.ts` | مسیر /app/settings/ai/ و عنوان صفحه |
| `ZaminexF/src/shared/lib/navigation.ts` | تب و واژه‌های جست‌وجوی تنظیمات |
| `ZaminexF/src/shared/lib/permissions.tsx` | کد مجوز و guard صفحه بر پایه snapshot |
| `ZaminexF/src/shared/lib/requestPermissions.ts` | کنترل درخواست تنظیمات/وضعیت و تفکیک مجوز تحلیل ملک از کارمندان |
| `ZaminexF/src/shared/lib/types.ts` | شناسه settings-ai |

## بررسی‌های واقعی و محدودیت‌ها

- اجرای متمرکز PostgreSQL 18: **۱۱۴/۱۱۴ موفق**؛ `backend-verified-final.log`. شامل ۱۶ آزمون تازه، کش و سهمیه، قفل واقعی PostgreSQL، پاسخ سرویس، فاصله ساعت و فرم‌های موجود ادمین است. هیچ تستی skip/حذف یا شرط دسترسی برای سبزشدن تضعیف نشد. fixtureهای آزمون بدون DB فقط وابستگی جدید وضعیت روشن را صریح stub کردند.
- رابط: **۹۶/۹۶ در ۱۰ فایل موفق**؛ `frontend-final.log`. آزمون JSDOM تأیید مرورگری نیست.
- lint/build نهایی موفق؛ `build-final.log` (۷٫۲۱ ثانیه ساخت؛ هشدار اندازه chunk). خروجی `ZaminexB/static/frontend/` بازسازی شد؛ مسیر دقیق تمام ساخته/تغییریافته/حذف‌شده در `build-changes.json`.
- اجرای گسترده نهایی **۱۲۵ تست با ۱۲ شکست assertion در subtestها**؛ `backend-expanded-final.log`. این اجرا سبز نیست. دو شکست print_letterhead (انتظار جدا بودن شناسه قدیمی و منع ویرایش سربرگ توسط مجوز تفویضی) و ده شکست subtest نقش‌های کارکنان وجود دارند. همان ۱۱ تست قدیمی روی snapshot منبع قبل و schema سازگارِ قبل در DB تازه اجرا شدند و **همان نام‌ها و همان assertionها** شکست خوردند؛ `baseline-compatible.log` و `baseline-comparison.json`. علت/اصلاح این ناسازگاری‌های قدیمی خارج از این درخواست باقی است. اجرای baseline نخست با schema جدید به خطای ستون جدید و قالب ناقص خورد (`print-letterhead-baseline.log`) و شاهد معتبر مقایسه نیست؛ اجرای سازگار جای آن را برای مقایسه می‌گیرد. شش شکست قبلی پرونده ملک نیز موضوع جداست و دوباره اجرا/رفع نشده‌اند.
- `makemigrations --check --dry-run` تغییر ثبت‌نشده مدل پیدا نکرد؛ `migration-check.log` روی محیط مستقل خالی هشدار migrationهای اعمال‌نشده همان DB داشت؛ داده اصلی را نشان نمی‌دهد. AST فایل‌های Python و whitespace سطرهای افزوده patch موفق؛ `static-verification.json`.
- ممیزی static سراسری premium به علت پیمایش طولانی متوقف شد و نتیجه کامل ندارد. اجرای محدود روی پوشه‌های اجزای تنظیمات و UI، ۲۸ finding قدیمی/قراردادی در اجزای همسایه و fixtureها داد؛ نتیجه کل strict موفق نیست. پس از اصلاح noValidate و خطای ساعتی فرم تازه، **صفر finding برای دو جزء جدید** بود؛ `ui-audit.json`، `ui-audit-config.json` و `ui-audit-scoped.log`. این ممیزی جای آزمون یا تأیید UI را نمی‌گیرد و ادعای انطباق کل پروژه وجود ندارد.
- مرورگر/تأیید دیداری و دستی، کل suite، collectstatic/reload، commit/push و استقرار بیرونی اجرا نشدند. هیچ سرویس خارجی واقعی برای تولید تحلیل در تأیید محلی فراخوانی نشد؛ provider در آزمون‌ها stub بود. منبع رسمی Django 5.2 درباره AddField/RunPython با Context7 بررسی شد (نسخه مستندات ارائه‌شده 5.2.18، نصب پروژه 5.2.16).

## دیتابیس محلی و انتقال

پیش از اعمال روی DB محلی، plan فقط دو migration همین درخواست را نشان داد. سپس `accounts.0047_ai_manage_permission` و `common.0025_companysettings_ai_property_enabled_and_more` محلی اعمال شدند؛ `local-migration-plan.log` و `local-migrate.log`. دو ستون تازه برای تنظیم فعلی True شدند تا رفتار موجود حفظ شود؛ کلید کلی سرویس/اتصال و ساعت قبلی تغییر نکرد. رکورد کاتالوگ مجوز ایجاد شد؛ **صفر گروه غیر SYSTEM_MANAGER** مجوز تازه گرفته‌اند. خواندن API تنظیمات برای مدیر سیستم واقعی با status 200 و payload فقط فیلدهای مجاز تأیید شد؛ `local-verification.log`. `manage.py check` بعد از migration/build محلی بدون issue موفق شد؛ `check.log`. داده عملیاتی/کارکنان پاک، تبدیل یا دست‌کاری نشدند؛ مدل و migration جدید فقط همین دو ستون و مجوزند، وابستگی جدیدی اضافه نشد.

آزمون‌ها از PostgreSQL مستقل در درگاه 55439 استفاده کردند؛ DB اصلی محل اجرای تست نبود. دیتابیس تست اختصاصی پس از پایان drop شد، دیتابیس baseline توسط Django حذف شد و سرور موقت متوقف شد؛ فرایند این کار فعال نیست. مسیر موقت سرور `/tmp/zaminex-property-range-pg-20261201` و snapshot baseline `/tmp/zaminex-ai-controls-baseline-20261201` فقط کمک محلی‌اند؛ شاهدهای لازم و نسخه‌های قبل داخل پروژه حفظ شده‌اند.

برای آپلود مقصد: منبع backend و migrationها و frontend/build هماهنگ منتقل شوند، طبق روال مقصد پشتیبان گرفته شود، `python manage.py migrate --noinput` با تنظیم مقصد اجرا و سپس collectstatic/restart معمول انجام شود. روی مقصد اجرا نشده است؛ کپی asset به‌تنهایی کافی نیست. مجوز `ai.manage` برای نقش دیگری فقط اگر مالک بخواهد از دسترسی‌ها واگذار شود؛ نیازی به افزایش خودکار مجوز افراد نیست. بررسی دستی کاربر شامل بازکردن تب، خاموش‌کردن جداگانه هر بخش و بازکردن مجدد صفحه مربوط است.

## اسناد و شواهد همین نوبت

ساخته‌شده: `docs/superpowers/plans/2026-12-01-ai-controls.md` (برنامه)، گزارش حاضر و همه فایل‌های `docs/data/ai-controls-2026-12-01/` (نسخه قبل منبع، patch مستقل، hash، فهرست build و لاگ‌های red/green/baseline و بررسی). ویرایش افزایشی: `docs/superpowers/specs/2026-12-01-ai-controls-design.fa.md` ثبت تأیید و نتیجه، `docs/WORK-STATUS.fa.md` وضعیت جاری، `docs/DEVELOPER-HANDOFF.fa.md` نقطه ورود تحویل. فهرست دقیق تک‌تک شاهدهای ساخته‌شده با دلیل در `artifact-files.json` است؛ فهرست دقیق منبع/آزمون در `source-files.json` و hashها در `sources.json`.

تغییرهای موجودِ دیگر و کارهای هم‌زمان به این درخواست منتسب نیستند؛ `status-before.txt` و `before/` مبنا هستند و `changes.patch` فقط تفاوت همین نوبت را ثبت می‌کند. هیچ رمز، کوکی یا توکن واقعی در گزارش یا شاهدها ثبت نشده است.
