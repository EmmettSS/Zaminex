# شناخت ساختار فعلی زمینکس — ۱۰ نوامبر ۲۰۲۶

درخواست کاربر: اجرای Graphify و شناخت پروژه پیش از مشخص‌کردن تغییر اصلی. این نوبت شناخت ایستای سورس است؛ اصلاح محصول یا ممیزی کامل انجام نشده است.

## اجرای واقعی

- `graphify .` اجرا شد و به دلیل نبود کلید API برای تحلیل اسناد/تصاویر با خروج ۱ متوقف شد.
- استخراج محلی با دو worker به محدودیت محیط (`Operation not permitted`) برخورد کرد؛ اجرای تک‌پردازشی موفق شد.
- فرمان موفق در ریشه: `graphify . --code-only --no-cluster --max-workers 1`؛ ۱۱۰۲ فایل کد شناسایی شد و خروجی خام ۱۳۱۷۶ گره و ۴۵۷۱۶ رابطه داشت.
- `graphify cluster-only . --no-label --no-viz` موفق شد؛ خروجی خوشه‌بندی ۱۳۱۷۶ گره، ۴۲۰۷۰ رابطه و ۵۹۱ اجتماع دارد. تعداد رابطه پس از تبدیل گراف تغییر می‌کند؛ با تعداد رابطه خام یکی نیست.
- `graphify tree --root . --label Zaminex --output graphify-out/GRAPH_TREE.html` موفق شد. نمودار در مرورگر باز یا آزمایش نشد.
- نقشه قبلی مربوط به ۳۰ اکتبر بود. نقشه جدید نسخه فعلی درخت کاری را تحلیل می‌کند، نه فقط آخرین commit.

## نقاط ورود و ارتباط بخش‌ها

| بخش | مسیرهای اصلی | ارتباط و نکته |
|---|---|---|
| پوسته و مسیریابی | `ZaminexB/config/urls.py`، `ZaminexB/config/views.py`، `ZaminexF/src/app/App.tsx`، `ZaminexF/src/shared/lib/appRouting.ts` | Django پوسته را سرو می‌کند؛ React مسیر و صفحه را مدیریت می‌کند. |
| ارتباط فرانت و API | `ZaminexF/src/shared/lib/apiClient.ts`، `ZaminexF/src/features/crm/lib/crmApi.ts`، `ZaminexB/apps/crm/urls.py` | نشست/CSRF، خطای فارسی و در مسیرهای CRM کلید جلوگیری از اجرای تکراری وجود دارد. |
| نقش و حوزه داده | `ZaminexB/apps/accounts/permissions.py`، `scoping.py`، `scope_memberships.py`، `ZaminexB/apps/crm/services/access.py` | مجوز اقدام و حوزه مشاهده داده جدا هستند؛ مدیرکل، مدیر رنج و مشاور نباید با یک شرط رابط یکسان فرض شوند. |
| ملک و عرضه | `ZaminexB/apps/crm/services/supply_workflow.py`، `services/__init__.py`، `ZaminexB/apps/properties/models.py`، `ZaminexB/apps/listings/models.py` | پرونده ثبت ملک با خود ملک و فایل عرضه موجودیت‌های جدا دارد؛ مسیر پذیرش/ارجاع، کارشناسی، بررسی و عرضه است. صفحه اصلی `PropertyRegisterPage.tsx` است. |
| درخواست متقاضی | `ZaminexB/apps/crm/services/inquiry_workflow.py`، `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`، `components/NeedsEditor.tsx` | درخواست و نیاز به فایل عرضه متصل می‌شوند؛ سپس معرفی، بازدید، مذاکره و قرارداد. مرحله از وضعیت موجودیت‌های مرتبط استخراج می‌شود. |
| قرارداد | `ZaminexB/apps/crm/models.py`، `services/inquiry_workflow.py`، سرویس‌های `contract_*` و `company_contract*` | ساخت از مذاکره توافق‌شده؛ snapshot اطلاعات و قالب، طرفین، امضا و قطعی‌سازی. قطعی‌سازی عرضه ملک را متوقف و مسیر مالی را متصل می‌کند. لغو پیش‌نویس مسیر مستقل دارد. |
| امور مالی | `ZaminexB/apps/crm/services/finance_workflow.py`، `commission_policy.py`، `ZaminexF/src/features/crm/pages/FinancePage.tsx` | مطالبه، سهم ذی‌نفع، دریافت، پرداخت و تخصیص جدا هستند؛ سهم قابل پرداخت با وصول مرتبط است. |
| کارها و پیگیری‌ها | `ZaminexB/apps/tasks/`، `apps/followups/`، `apps/crm/services/followup_workflow.py`، `apps/notifications/` | جریان پرونده وظیفه و اعلان می‌سازد؛ دسترسی و موعد و تعویق باید در مسیر مشترک خود حفظ شوند. |
| پیامک و معرفی بیرونی | `ZaminexB/apps/crm/services/sms_notifications.py`، `inquiry_shares.py`، `ZaminexB/apps/accounts/notification_sms.py` | صف پیامک از ارسال سرویس جداست. تصمیم نهایی ارجاع کارشناس TYPE/CODE است؛ معرفی متقاضی لینک جدا دارد. |
| خروجی قابل نمایش | `ZaminexF/vite.config.ts` → `ZaminexB/static/frontend/` | تغییر سورس فرانت به‌تنهایی نسخه سرو‌شده Django را عوض نمی‌کند؛ خروجی build و fingerprint باید هم‌نسخه باشند. در این نوبت build اجرا نشد. |

روابط `create_property_case`، `create_contract`، `queue_assignment` و `record_payment` با `graphify explain` و اتصال صفحات ثبت/NeedsEditor با `graphify query` بررسی و با بخش‌های سورس تطبیق داده شدند. این کار شناخت مسیرهای اصلی است، نه خواندن خط‌به‌خط تمام کد.

## حدود اعتبار و ادامه

نقشه کد محلی است؛ ۸۵۶ سند/تصویر/مقاله عمداً وارد تحلیل معنایی نشدند. parser SQL نصب نیست و یک فایل SQL سهمی در گراف ندارد. dependency نصب نشد. نقشه شامل تست‌ها و خروجی ساخته‌شده فرانت هم هست؛ هنگام تحلیل تغییر بعدی باید روابط سورس اصلی از خروجی minify تفکیک شوند. روابط استخراج‌شده و استنباطی دلیل صحت رفتار اجرایی نیستند.

سند تحویل، به‌ویژه تصمیم‌های اخیر ارجاع مدیرکل، پیامک و انتخاب مناطق، مرجع تصمیم‌هاست. هیچ اتصال DB، migration، تست، تماس پیامکی، مرورگر، تغییر داده، build، commit یا استقرار انجام نشد. پوشش ممیزی UI/UX جلو برده نشد. قدم بعد دریافت شرح بخش اصلی مدنظر کاربر و دنبال‌کردن دقیق همان مسیر در این نقشه و سورس است.

خروجی‌ها: `graphify-out/graph.json`، `manifest.json`، `GRAPH_REPORT.md`، `GRAPH_TREE.html` و فایل‌های کمکی Graphify. فهرست دقیق مسیرهای خروجی نوشته‌شده در [graphify-files-2026-11-10.json](graphify-files-2026-11-10.json) ثبت شده است.
