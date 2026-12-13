# حذف API قدیمی ارجاع — ۳ دسامبر ۲۰۲۶

وضعیت: تغییر سورس، خروجی ساخت و بررسی‌های قابل اجرا انجام شده‌اند؛ آزمون یکپارچه PostgreSQL و فعال‌سازی بک‌اند در این محیط مسدودند. مرورگر اجرا نشده است.

## خواسته و رفتار نهایی

کاربر حذف کامل API تکراری ارجاع را خواست. مسیر `/crm/api/range-routes/` و جزئیات/decide/pause-supply آن از router حذف و کلاس `RangeRouteViewSet` از سورس پاک شد؛ redirect یا مسیر سازگاری برای آن باقی نماند. آزمون resolver حذف چهار مسیر را تأیید می‌کند.

پنجره خودکار و مدیریت دستی درخواست اکنون از همان `/crm/api/inquiries/{id}/routing-setup/` استفاده می‌کنند: POST قبلی برای تکمیل اولیه محفوظ است، GET برای مشاهده/مدیریت مسئولیت موجود است و POST با mode=manage، تغییر مسئولیت‌ها را با نسخه هر ارجاع/مسئولیت در یک تراکنش ثبت می‌کند. خواندن GET از API قدیمی یا route_payload استفاده نمی‌کند؛ تطبیق پوشش به‌صورت گروهی و گزینه کارشناسان یک‌بار در هر رنج محاسبه می‌شود. هیچ cache مجوز/پوشش بین درخواست‌ها وجود ندارد. فرم مشترک حفظ شده و تفکیک دلخواه محلات در حالت مدیریت یک مسئولیت موجود عرضه نمی‌شود، چون تغییر مسئولیت باید همه پوشش همان گروه را یکجا رعایت کند؛ تفکیک مرحله اولیه محفوظ است.

مصرف‌کنندگان فعال عرضه به عملیات همان فایل عرضه منتقل شدند: GET/POST `/crm/api/property-files/{id}/referral/` و POST `/crm/api/property-files/{id}/pause-supply/`. داده و سرویس تجاری عرضه حذف نشده‌اند؛ کنترل مجوز و قلمرو و نسخه در سرور محفوظ است. مدل‌های ارجاع، سوابق، وظایف، پیگیری و داده زنده حذف یا تغییر نکردند. این حذف API است و migration ندارد.

## فایل‌های منبع و آزمون

| مسیر دقیق | دلیل |
|---|---|
| `ZaminexB/apps/crm/views.py` | حذف ViewSet قدیمی؛ افزودن GET/ثبت گروهی به routing-setup و انتقال عملیات عرضه به فایل عرضه. |
| `ZaminexB/apps/crm/urls.py` | حذف ثبت router قدیمی بدون alias/redirect. |
| `ZaminexB/apps/crm/services/inquiry_intake.py` | خواندن گروهی مسئولیت‌های موجود و ثبت اتمیک با مجوز، قلمرو و نسخه؛ استفاده مجدد از تطبیق گروهی پوشش. |
| `ZaminexB/apps/crm/tests/test_inquiry_responsibilities.py` | تطبیق GET همه پوشش‌ها/گروه‌ها و تغییر نماینده/غیرنماینده با API مشترک. |
| `ZaminexB/apps/crm/tests/test_range_routing.py` | انتقال آزمون قلمرو درخواست و خواندن/تغییر عرضه به APIهای مقصد. |
| `ZaminexB/apps/crm/tests/test_inquiry_intake.py` | نمایش نیازهای بدون مسئول در API مشترک، با حفظ نبود ایجاد کار قبل ارجاع. |
| `ZaminexB/apps/crm/tests/test_case_supply_referrals.py` | انتقال آزمون‌های عرضه به همان resource فایل عرضه، بدون حذف سناریوهای موجود. |
| `ZaminexF/src/shared/lib/requestPermissions.test.ts` | بررسی مجوز مستقل ارجاع عرضه و مدیریت درخواست در مسیرهای مقصد. |
| `ZaminexF/src/shared/lib/requestPermissions.ts` | حذف سیاست درخواست منبع قدیمی و تطبیق مجوز عملیات مقصد. |
| `ZaminexF/src/features/crm/inquiryResponsibility.runtime.test.tsx` | تطبیق پوشش یک مسئولیت و ارسال یک تصمیم با نسخه مسئولیت. |
| `ZaminexF/src/features/crm/caseReferralsModal.runtime.test.tsx` | تطبیق خواندن lazy عرضه با URL مقصد. |
| `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx` | تطبیق بارگذاری هنگام کلیک با routing-setup. |
| `ZaminexF/src/features/crm/inquiryInitialFlow.runtime.test.tsx` | تطبیق mock دریافت دستی و حفظ بررسی نبود خواندن قدیمی. |
| `ZaminexF/src/features/crm/rangeRoutes.runtime.test.tsx` | تطبیق قرارداد مشترک API و ثبت اتمیک؛ حفظ آزمون مشاهده، گزینه جاری، مقصد و تعارض. |
| `ZaminexF/src/features/crm/caseSupplyReferrals.runtime.test.tsx` | حفظ آزمون رفتارهای عرضه با URL فایل عرضه. |
| `ZaminexF/src/features/crm/components/RangeRoutesPanel.tsx` | حذف مصرف GET/decide قدیمی؛ استفاده از پاسخ مشترک routing-setup و یک POST اتمیک. |
| `ZaminexF/src/features/crm/components/CaseSupplyReferralsPanel.tsx` | انتقال خواندن/ارجاع/توقف عرضه به API فایل عرضه. |
| `ZaminexF/src/features/crm/components/useSavedNeedsRouting.tsx` | متادیتای پاسخ مشترک و جلوگیری از تفکیک ظاهریِ نامعتبر مسئولیت موجود. |
| `ZaminexB/apps/crm/tests/test_unified_routing_api.py` | چهار آزمون بدون DB برای حذف URL، بارگیری گروهی صد محله/لغو مجوز، رد شناسه خارج درخواست و لزوم مجوز پیش از خواندن؛ شش آزمون یکپارچه برای خواندن بی‌تغییر، ثبت اتمیک/rollback، نسخه، مجوز/قلمرو و رشدنکردن SQL با تعداد محله. |

## بررسی واقعی و محدودیت

- آزمون نهایی frontend: هشت مجموعه و ۱۵۶ آزمون موفق. اجرای اولیه ۱۵۵ موفق/یک شکست به علت ترتیب mock پاسخ جزئیات نسبت به routing-setup بود؛ mock اصلاح و اجرای کامل تکرار شد.
- چهار آزمون SimpleTestCase بدون DB موفق. runner این اجرای محدود، system check را اجرا نمی‌کند؛ نتیجه آن تأیید DB یا آزمون یکپارچه نیست.
- شش آزمون جدید یکپارچه و مجموعه‌های backend به‌روزشده نوشته شده‌اند ولی روی PostgreSQL اجرا نشده‌اند: ساخت خوشه خصوصی آغاز شد، ساخت Unix socket با Operation not permitted رد شد و PostgreSQL خاموش شد. اتصال DB اصلی نیز در محیط فعلی در دسترس نبود. زمان واقعی/شمار SQL جدید در DB زنده اندازه‌گیری نشده؛ آزمون واحد فقط یک فراخوانی bulk و یک بار گزینه کارشناس برای صد محله را اثبات می‌کند.
- lint/build موفق؛ build برابر ۸٫۰۳ ثانیه و هشدار اندازه chunk دارد. collectstatic موفق؛ ۱۳۹ فایل کپی/۱۶۱ بدون تغییر. `manage.py check --tag urls --tag models` بدون ایراد و بدون سکوت‌دادن check موفق. این بررسی جای check اتصال DB را نمی‌گیرد. syntax هشت منبع/آزمون Python و diff --check موفق.
- مرورگر، کل suite، commit/push، استقرار بیرونی و reload بک‌اند انجام نشده‌اند. PID متناظر سرویس زنده از محیط فعلی در دسترس نیست؛ سرویس دیگری متوقف نشد. هیچ تست یا خوشه خصوصی فعال از این نوبت باقی نیست.

## انتقال و ادامه

فایل‌های جدول و خروجی ساخت frontend باید هماهنگ منتقل شوند؛ build و collectstatic در این پوشه انجام شده‌اند. بک‌اند میزبان باید با فرمان/محیط فعلی خودش reload شود. قبل تأیید نهایی، آزمون‌های یکپارچه `apps.crm.tests.test_unified_routing_api.UnifiedRoutingApiTests` و چهار مجموعه backend جدول روی PostgreSQL قابل اتصال اجرا شوند. تست مرورگر فقط با درخواست صریح کاربر؛ بررسی دستی کاربر پس از reload و تازه‌سازی صفحه باقی است. migration، نصب وابستگی، تغییر کارکنان/رنج/عضویت/مجوز/تنظیمات یا پاک‌سازی داده لازم نیست.

## شواهد

`docs/data/retire-range-api-2026-12-03/` شامل before/ snapshot فایل‌ها پیش از این نوبت؛ changes.patch تغییر محدود؛ source-manifest.json و build-manifest.json مسیر/hash؛ frontend.log اجرای اولیه و frontend-final.log نهایی؛ backend.log شکست راه‌اندازی PostgreSQL؛ backend-unit.log و backend-unit-final.log؛ build.log، collectstatic.log، check-models-urls.log، syntax.log و diff-check.log است. ابزارهای جدید run_isolated.py/run_backend.py برای PostgreSQL خصوصی و run_unit.py برای واحدهای بدون DB هستند. isolated-runtime-path.txt فقط محل خوشه خصوصی ناموفق را ثبت می‌کند؛ خوشه خاموش است. خروجی PG در `/tmp/zaminex-api-retire-pg-3c6t17x6/postgres.log` به عنوان postgres-runtime.log در همین پوشه کپی شد تا شاهد موقت تنها مدرک نباشد. تغییرات پیشین/هم‌زمان به این نوبت نسبت داده نشده‌اند.

دو سند مرکزی WORK-STATUS و DEVELOPER-HANDOFF به‌صورت افزایشی به این گزارش ارجاع می‌دهند. artifacts.json فهرست دقیق/hash شواهد را نگه می‌دارد.
