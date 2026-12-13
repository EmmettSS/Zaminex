# پیاده‌سازی SSE اعلان‌ها — ۱۵ نوامبر ۲۰۲۶

## دامنه و نتیجه

کاربر پس از توضیح SSE صریحاً اصلاح فرانت و بک‌اند و سپس توضیح اجرا را خواست. Linux/Nginx/systemd را برای مقصد تأیید کرد و امکان دمو در توسعه را پرسید. منبع و اجرای آزمایشی آماده‌اند؛ استقرار سرور مقصد انجام نشده است. راهنمای کاربر و برنامه‌نویس در [راهنمای اجرا](sse-deployment-2026-11-15.fa.md) است.

- SSE همان نشست و دروازه خصوصی CRM را استفاده می‌کند؛ user_id دلخواه از نشانی نمی‌گیرد. Origin بیگانه رد می‌شود. پاسخ زنده فقط خبر تغییر دارد و اطلاعات خصوصی همچنان از REST مجاز خوانده می‌شوند.
- PostgreSQL LISTEN/NOTIFY، یک اتصال listener در هر worker و صف محدود برای هر اتصال دارد. publisher پس از commit فعال می‌شود؛ rollback رویداد ندارد. ذخیره مستقیم، bulk سرویس اعلان، خوانده‌شدن همه و ایجاد/تغییر/خواندن مشارکت تیکت پوشش داده شدند؛ خاموش‌بودن سیاست اعلان، رویداد تغییر شمارنده تیکت را حذف نمی‌کند.
- فرانت به ready/changed گوش می‌دهد؛ در اتصال سالم polling۳۰ثانیه‌ای اعلان و تعداد تیکت حذف شد. قطع اتصال، fallback موقت و reconnect۳تا۳۰ثانیه دارد. خطای REST نیز retry مستقل دارد؛ درخواست خودکار timeout۱۰ثانیه و abort هنگام خروج دارد. snapshotها با fresh=1 کش process دیگر را دور می‌زنند.
- ASGI، اتصال پایدار ORM را غیرفعال می‌کند و احراز نشست اتصال ORM را در همان thread می‌بندد. WSGI تنظیم قبلی خود را حفظ می‌کند؛ درخواست stream روی WSGI سریع503می‌دهد.
- تنظیم‌های نمونه، مسیر SSE را به ASGI sidecar روی۸۰۰۱می‌فرستند؛ WSGI معمول می‌تواند باقی بماند. اجرای توسعه ASGI روی127.0.0.1:8001 راه افتاد، static200گرفت و stream بدون نشست404دروازه خصوصی گرفت. اجرای۸۰۰۰دستی متوقف یا جایگزین نشد.

این کار، داشبورد یا Toast گفتگوی مستقل را پیاده نمی‌کند، سیاست گیرندگان را گسترش نمی‌دهد و جدول اعلان را تغییر نمی‌دهد. اطلاعات دیررس از DB همگام می‌شوند؛ ادعای بازپخش تک‌تک پیام‌های گذرا یا اعلان هنگام بسته‌بودن سایت نیست. Web Push افزوده نشده است. refresh مجوزهای۲۰ثانیه‌ای مستقل باقی است.

## آزمون و بازبینی

- تست فرانت پیش از وجود ماژول تازه شکست بارگذاری داشت. آزمون اختصاصی snapshot error بعد از ready نیز پیش از اصلاح retry شکست واقعی۱/۷داشت؛ پس از اصلاح۷/۷موفق شد. watchdog، fallback، reconnect، لغو احراز، رویداد قدیمی و نبود polling در اتصال سالم آزموده شدند.
- نهایی هدفمند فرانت:۴فایل۲۶/۲۶در۱۲٫۸۶ثانیه؛ آزمون‌های SSE،پنل،فیلتر و taskViewsData.
- رگرسیون بک‌اند شامل تیکت‌ها:۶۴/۶۴در۲۶۰٫۸۲۴ثانیه. اجرای نهایی پس از رفع موارد بازبینی:۳۹/۳۹در۵۸٫۷۶۷ثانیه، با هم‌پوشانی با اجرای قبلی. تست‌های۱۶گانه ماژول SSE شامل دو listener مستقل و writer جدا، commit/rollback، جداسازی گیرنده، صف محدود، auth/Origin/WSGI، cleanup پیش و پس از مصرف، session واقعی/حساب غیرفعال و بای‌پس کش هستند.
- تست قدیمی cache انتظار داشت save مستقیم اعلان، poll را تاTTLکهنه نگه دارد. با اضافه‌شدن signal، اکنون save مستقیم کش را باطل می‌کند؛ نام تست و انتظار۲→۳متناسب با قرارداد جدید تغییر کردند. شکست رفتار هدف مخفی نشد؛ fresh read از کش process دیگر نیز تست جدا دارد.
- دو مورد P2 در بازبینی مستقل پیدا و اصلاح شدند: retry مستقل snapshot پس از خطای REST؛ و جلوگیری از نگه‌داشتن اتصال ORM در طول stream. بازبینی خواندنی مجدد یافته عملی تازه نداشت؛ این تأیید جایگزین آزمون بار یا استقرار مقصد نیست.
- HTTP واقعی با Uvicorn و کاربر/نشست آزمایشی روی DB موقت:۲۰۰text/event-stream،دریافت ready و سپسchanged پس از ذخیره از فرایند دیگر، و مشاهده رکورد در fresh snapshot. اجرای اول۳۰٫۵میلی‌ثانیه و تکرار نهایی۳۴٫۲میلی‌ثانیه طول کشید؛ اندازه‌گیری محلی و نمونه‌ای است، نه SLA.
- lint/build موفق؛ build نهایی Vite۲۶٫۰۹ثانیه با هشدار chunk بزرگ. AST۱۳فایل و whitespace هدفمند موفق. systemd-analyze روی نسخه موقتِ دارای مسیر/کاربر واقعی محلی خروج۰داشت، همراه دو هشدار مجوز socket محیط؛ سرویس نصب یا فعال نشد. Nginx در محیط ابزار نصب نبود و nginx -t اجرا نشد.
- DB اصلی/schema/migration تغییر نکردند. PostgreSQL موقت۱۸استفاده و پس از آزمون خاموش شد؛ هشدار pg_trgm/localeC مربوط به آن است. حساب و نشست و اعلان آزمایشی HTTP در همان DB پاک شدند و Uvicorn آزمایشی۱۸۰۸۱متوقف شد. اجرای توسعه۸۰۰۱جدا و فعال است.

نتیجه اجرای کامل فرانت در تکمله پایین ثبت می‌شود. اجرای اولیه با build هم‌زمان بود و پنج تست خواندن bundle به فایل درحال بازتولید برخورد کردند؛ این اجرا برای اعلام رگرسیون نهایی کافی نبود و پس از ثابت‌شدن build تکرار شد. هیچ تستی حذف یا skip نشد. مرورگر در این درخواست اجرا نشد؛ آزمون واقعی HTTP تأیید مرورگری نیست. کل suite بک‌اند، ارسال SMS واقعی، آزمون بار، استقرار مقصد، commit و push انجام نشدند.

## فایل‌ها و تحویل

فهرست دقیق منابع و خروجی‌های ساخت با SHA256 در manifest همین درخواست ثبت می‌شود. راهنمای توسعه، دمو دوحسابی، نصب سرویس، تنظیم Nginx و rollback در [راهنمای اجرا](sse-deployment-2026-11-15.fa.md) است. پورت توسعه۸۰۰۱مستقل است؛ SSE صفحه‌ای که هنوز مستقیم به WSGI۸۰۰۰می‌رود فعال نمی‌شود و آن صفحه fallbackخواهد داشت. در مقصد، هر دو سرویس و worker باید منبع یکسان و محیط/session/DBیکسان داشته باشند.

## نتیجه نهایی اجرای کامل فرانت

۲۰۱فایل؛۱۳۰۶تست موفق و۶ناموفق از۱۳۱۲ در۳۰۰٫۷۸ثانیه. همان نام‌ها در مقایسه مستند قبلی بدون اصلاحات اعلان نیز شکست داشتند؛ suite سبز نیست. پنج شکست موقت bundle در اجرای همراه build، در اجرای نهایی ثابت تکرار نشدند.

- src/app/pageAccessGuard.runtime.test.tsx > page access guard > keeps the operations pipeline address and its board for the admin
- src/features/crm/inquiryApplicant.runtime.test.tsx > inquiry registration applicant picker > offers the applicant as a searchable picker with each person listed once
- src/features/crm/inquiryApplicant.runtime.test.tsx > inquiry registration applicant picker > submits the chosen applicant id to the inquiries endpoint
- src/features/guide/guideContent.test.ts > guide content > documents every page that appears in the sidebar
- src/features/settings/settingsTabs.runtime.test.tsx > SettingsPage inline tabs integration > renders workflow settings and deal types directly inside SettingsPage via AppRouter without leaving Settings tabs
- src/shared/lib/themeSurfaces.test.ts > theme aware colors > gives every colored text accent a dark counterpart

فهرست۲۰مسیر منبع/آزمون/تنظیم اجرا و127خروجی فعلی باSHA256در [manifest](data/sse-build-verification-2026-11-15.json) ثبت شد. خروجی build شامل سایر تغییرهای موجود workspace نیز هست و آن تغییرها به این گفتگو نسبت داده نمی‌شوند.
