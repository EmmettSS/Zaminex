# تحویل چیدمان منوی نقش‌ها — ۶ نوامبر ۲۰۲۶

پیاده‌سازی مطابق جدول انتخاب‌شده کاربر، با حذف‌های قطعی بعدی انجام شد. مشاور ۶ گروه، مدیر رنج ۸ گروه و مدیرکل ۸ گروه دارند؛ نمایش هر مقصد همچنان تابع مجوز موجود است. نقش مالی خارج دامنه بازچینی است و چیدمان قبلی خود را حفظ می‌کند.

## رفتار نهایی

- مشاور: فضای کار ← مشتریان و متقاضیان ← املاک و عرضه ← پیگیری معاملات ← قرارداد و مالی ← پشتیبانی.
- مدیر رنج: فضای کار ← نظارت رنج ← مشتریان و پرونده‌ها ← املاک و عرضه ← پیگیری معاملات ← قرارداد و عملکرد ← تیم رنج ← پشتیبانی.
- مدیرکل: مدیریت و نظارت ← کارهای روزانه ← معاملات و مالی ← مشتریان و پرونده‌ها ← املاک و عرضه ← کارکنان ← اطلاعات پایه ← پشتیبانی.
- کارتابل مشاور و صف بررسی هر دو مدیر همچنان در منو و جست‌وجوی صفحات نیستند. مسیرها و سوابق حذف نشده‌اند.
- میان‌برهای ثبت سایدبار حذف شده‌اند؛ دکمه‌های موجود پرونده‌ها، درخواست‌ها، کارکنان، تیکت‌ها، پیگیری و کارها حفظ‌اند. کارهای من از قبل تب فهرست/تخته/تقویم داشت و نیاز به ساخت صفحه تازه نبود.
- عنوان جست‌وجوی فایل‌های عرضه در منو، عنوان صفحه و مسیر، راهنما، انتخابگر معرفی و شرح مرحله یکسان شد؛ URL عوض نشده است.
- معرفی، بازدید و پیگیری مدیرکل مطابق جدول در سایدبار جدا نیستند؛ در جست‌وجوی صفحات باقی‌اند. دیگر میان‌برهای مجاز نیز در بخش «صفحات بیشتر» جست‌وجو هستند. مدیر رنج تنظیمات را از دکمه پایین منو و اطلاعات پایه مجاز را از جست‌وجو باز می‌کند؛ صفحه پایه به تب جدید تبدیل نشده است.
- هنگام ثبت پرونده جدید، ورودی فهرست پرونده‌های ثبت ملک در سایدبار فعال می‌ماند. وضعیت باز/بسته گروه‌ها همچنان برای هر کاربر جدا ذخیره می‌شود.

## بررسی‌ها

آزمون تازه چیدمان پیش از اجرا چهار شکست واقعی داشت؛ پس از اجرا موفق شد. آزمون فعال‌بودن فهرست هنگام ثبت، پیش از اصلاح Sidebar شکست خورد و پس از اصلاح موفق شد. اجرای نهایی ۹ فایل مرتبط ۹۲ آزمون موفق داشت: roleNavigation، navPages، appRouting، pageRegistry، propertyFilesExplore، Sidebar، taskWorkspace، inquiryIntroductionFlow و manualIntroduction.

lint و build نهایی موفق (۷٫۸۷ ثانیه)، CRM bundle نهایی CrmPages-C_CeNbfX.js. diff-check سورس‌های هدف با رعایت CRLF موجود موفق. بررسی مکانیکی طراحی یک هشدار درباره گرادیان بنفش از قبل موجود در PropertyFilesPage خط ۳۲۴ داد؛ تغییر این نوبت در آن صفحه فقط عنوان بوده است و رنگ خارج دامنه تغییر نکرد.

اجرای اول npm از ریشه به علت نبود package.json اجرا نشد؛ با --prefix ZaminexF تکرار شد. آزمون‌های قدیمی ناوبری/Sidebar و عنوان جست‌وجو متناسب با طرح تأییدشده به‌روز شدند؛ مجوز، رفتار مسیرها و پوشش نقش‌ها حذف یا ضعیف نشدند. دو آزمون قدیمی Sidebar که در گزارش قبلی شکست داشتند اکنون با گروه‌بندی جدید هم‌راستا و موفق‌اند.

آزمون مرورگر، بک‌اند، تغییر DB، migration، نصب وابستگی، restart، commit، push و استقرار اجرا نشده‌اند. این خروجی تأیید مرورگری نیست. فهرست تغییرات و خروجی ساخت در سند تحویل و فایل role-navigation-build-files-2026-11-06.txt ثبت می‌شود.

## نتیجه اجرای سراسری نهایی

۹۷ فایل، ۷۰۴ آزمون: ۶۹۳ موفق و ۱۱ شکست در شش فایل. همه نام‌های زیر در گزارش قبلی `contract-cancellation-verification-2026-11-06.fa.md` نیز ثبت شده‌اند؛ مجموعه سراسری سبز نیست و این نوبت اصلاح آن بخش‌ها درخواست نشده بود.

- FAIL  src/features/activity/notificationsRecordsFilters.runtime.test.tsx > NotificationsRecordsPage filter bar > keeps the picked date, the rendered label and the request in sync
- FAIL  src/features/crm/sharedContacts.runtime.test.tsx > allows a new distinct person with the same phone
- FAIL  src/features/crm/sharedContacts.runtime.test.tsx > creates the child separately and resets the form only after successful save
- FAIL  src/features/crm/sharedContacts.runtime.test.tsx > accepts Persian mobile digits and keeps the explicit shared-phone choice
- FAIL  src/features/guide/guideContent.test.ts > guide content > documents every page that appears in the sidebar
- FAIL  src/features/guide/guideContent.test.ts > guide content > documents pages that are not reachable from the sidebar
- FAIL  src/features/settings/settingsTabs.runtime.test.tsx > SettingsPage inline tabs integration > renders workflow settings and deal types directly inside SettingsPage via AppRouter without leaving Settings tabs
- FAIL  src/shared/lib/themeBundle.test.ts > built theme bundle > keeps light only surface literals out of the bundle
- FAIL  src/shared/lib/themeSurfaces.test.ts > theme aware colors > never hardcodes light surfaces without a token
- FAIL  src/shared/lib/themeSurfaces.test.ts > theme aware colors > gives every soft chip surface a dark counterpart
- FAIL  src/shared/lib/themeSurfaces.test.ts > theme aware colors > gives every colored text accent a dark counterpart
