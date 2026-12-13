# اصلاح پس‌رفت کوئری داشبورد — ۵ دسامبر ۲۰۲۶

کاربر خطای FieldError با property_file روی User در /crm/api/dashboard/actions/ را گزارش کرد. این ایراد از اصلاح همین گفتگو برای مسئول خصوصی عرضه آمده بود، نه از کمبود فیلد یا migration. مسئولیت این پس‌رفت به تغییر قبلی همین کار مربوط است؛ نتیجه۸۳آزمون قبلی پوشش مسیر تو‌در‌توی داشبورد را اثبات نمی‌کرد.

## علت و اصلاح
در ZaminexB/apps/crm/services/range_routing.py تابع eligible_assigned_routes ممکن است QuerySet دارای OuterRef به Introduction دریافت کند؛ next_steps دقیقاً inquiry_id/preference و property_file معامله/جغرافیا را به آن می‌دهد. تغییر قبلی همان QuerySet را برای ساخت supply_ids به eligible_supply_assignments می‌داد. این تابع هنگام بارگیری مالکان، routes را زیرکوئری User قرار می‌داد؛ بنابراین property_file به User متصل می‌شد و FieldError رخ می‌داد. کپی‌کردن QuerySet همبسته به یک لایه دیگر نیز عمق OuterRef را تغییر می‌داد.
اصلاح محدود: supply_ids از QuerySet مستقل RangeRoute ساخته می‌شود؛ فیلترهای همبسته فراخواننده فقط روی routes اصلی باقی می‌مانند. قلمرو و کنترل مجوز فراخواننده حفظ شده و قاعده مالک خصوصی عقب‌گرد نکرده است. ماژول supply_assignment.py در این نوبت تغییر نکرد؛ snapshot آن فقط شاهد قبل است.

دو فایل ویرایش‌شده:
- ZaminexB/apps/crm/services/range_routing.py: import مدل RangeRoute و ساخت زیرکوئری مستقل همراه توضیح علت.
- ZaminexB/apps/crm/tests/test_private_supply_owner_routing.py: آزمون جدید test_assignment_query_can_be_correlated_to_introduction_in_dashboard برای ساخت و اجرای Exists واقعی با همان OuterRefهای مشکل‌دار. شمار آزمون‌های این فایل از۱۱ به۱۲ رسید.

## بررسی‌های واقعی
red.log همان FieldError دقیق روی User را بازتولید کرد. focused-green.log: ۱۲/۱۲ موفق در۵٫۵۳۹ثانیه، شامل اصلاح قبلی مسئول خصوصی و رگرسیون تازه.
اجرای گسترده سه ماژول dashboard_actions/next_steps/private_owner در tests.log: ۴۷آزمون،۳۵موفق/۳شکست/۹خطا. برای روشن‌شدن منشأ، dashboard_actions وnext_steps با منابع snapshot پیش از اصل اصلاح مالک خصوصی در یک overlay خصوصی بازپخش شدند: original-baseline.log،۳۵آزمون/همان۳شکست۹خطا. baseline-comparison.json نام و نوع تک‌تک۱۲مسئله باقی‌مانده را یکسان تأیید می‌کند؛ کل داشبورد یا کل suite موفق اعلام نمی‌شود. گزارش user property_file در آزمون تازه رفع شده و هیچ FieldError جدیدی در اجرای نهایی باقی نماند؛ مسائل fixture/انتظار قدیمی این دو ماژول اینجا اصلاح نشده‌اند.
verify_current.py اتصال تازه READ ONLY و GET واقعی view داشبورد با APIRequestFactory برای کاربران۱۶/۳۱/۳۲/۳۷: چهار پاسخ۲۰۰؛ ارجاع فایل۵۹ ASSIGNED با مسئول۳۲ و کار۲۵۱ محفوظ. verification.json شاهد محدود بدون محتوای شخصی پاسخ است. این آزمون view/API است؛ مرورگر و درخواست شبکه احرازشده از مرورگر اجرا نشد. check صفرایرادوصفرساکت؛ بررسی فاصله‌ها و معکوس patch موفق.

## فعال‌سازی، داده و تحویل
listener دقیق محلی۸۰۰۱ باهمانcommand/envاز۹۰۳۳۳۲به۱۰۱۵۱۴۸reloadشد. پس۱۲ثانیه توقف عادی کامل نشد و فقطPIDتطبیق‌شده قبلی با توقف اجباری بسته شد؛ runtime-reload.json شاهد است. پسreload بررسی خواندنی چهار حساب دوباره موفق بود. کل فرایندهای آزمون پایان یافته و خوشه خصوصی خاموش است.
در این نوبت هیچ ستون/فیلد/جدول/migration/schema، داده واقعی، مجوز، کارکنان، رنج، تنظیمات، وابستگی یاfrontend/build تغییر نکرد؛ repair نوبت قبل تکرار نشد و backup تازه برای تغییر داده انجام نشد چون تغییری در داده نبود. تغییرهای هم‌زمان محفوظ‌اند. commit/push/استقرار بیرونی انجام نشد. انتقال یک فایل محصول range_routing.py و فایل آزمون وreloadbackendکافی است؛ migration/build لازم نیست.
گزارش تازه docs/appraisal-owner-dashboard-fix-2026-12-05.fa.md و دو سند مرکزی WORK-STATUS وDEVELOPER-HANDOFF افزایشی ثبت شدند؛ گزارش‌های قبلی بازنویسی نشدند.
پوشه docs/data/appraisal-owner-dashboard-fix-2026-12-05/ شاملbefore/ سه snapshot (دو فایل اصلاح‌شده وsupply_assignment بدون تغییر)، source-manifest.json وchanges.patch؛ run_isolated.py/run_backend.py اجرای خصوصی وoverlayمنابع اصلی؛ isolated-runtime-path.txt وpostgres-init.log/postgres-runtime.log شواهد خوشه؛ red.log/tests.log/original-baseline.log/focused-green.log/baseline-comparison.json نتایج؛ reload_local.py/reload.log/check.log/runtime-reload.json فعال‌سازی؛ verify_current.py/verify.log/verification.json بررسی مستقل؛ delivery-check.json بررسیpatch/خاموشی؛ artifacts.json فهرست دقیق/hashهمه فایل‌هاست. ابزارهای آزمون از همان قفل مشترک استفاده کردند؛ هیچ اجرای موازی روی خوشه مشترک انجام نشد.
قدم بعد: کاربر داشبورد را تازه‌سازی کند.۱۲مسئله قدیمی دو ماژول درbaseline-comparison.jsonبرای پیگیری مستقل باقی‌اند؛ این تحویل فقط رفع FieldError گزارش‌شده و حفظ اصلاح قبلی را تأیید می‌کند.
