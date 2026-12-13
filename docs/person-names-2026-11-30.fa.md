# اصلاح سراسری مسیرهای نام اشخاص — ۳۰ نوامبر ۲۰۲۶

خواسته: نمایش نام شخص به‌جای نام کاربری؛ تصویر کاربر در «قدم بعدی» پرونده کارشناسی staff4 نشان می‌داد. این درخواست اجازه صریح اصلاح محصول است. مرورگر اجرا نشد.

علت: next_steps از str(user) استفاده می‌کرد و نمایش پیش‌فرض مدل User نام ورود بود؛ مسیرهای دیگر فقط first_name/last_name حساب را می‌خواندند، درحالی‌که نام کامل در ConsultantProfile.full_name است. helper قبلی CRM فقط بخشی از مسیرها را پوشش داده بود.

بعد: accounts.names مرجع نام است: نام کامل پروفایل، سپس نام کامل حساب، سپس «نام و نام خانوادگی ثبت نشده». نام پروفایل قدیمی که عین username است نام واقعی محسوب نمی‌شود. CRM helper قبلی همان تابع را بازصادر می‌کند؛ User.__str__ نیز همین قاعده را دارد ولی get_username و ورود تغییر نکرده‌اند. پیگیری‌های قدیمی اسم جاری شخص مرتبط را می‌خوانند و نیاز به بازنویسی DB ندارند. سوابق دارای actor مرتبط، اسم جاری را نشان می‌دهند؛ در فقدان actor، snapshot تاریخی باقی می‌ماند. متن آزاد/رویداد ذخیره‌شده و اسم حساب حذف‌شده بازنویسی نشده است.

مسیرهای اصلاح‌شده شامل next step عرضه/متقاضی/مذاکره/بازدید، کارت و انتخاب‌گر کارکنان، کارها، پیگیری، پیام و تیکت، اعلان جدید، گزارش فعالیت، نقشه، خروجی چاپ، مالی و صفحه عمومی فایل است. فیلد صریح «نام کاربری» در ورود/مدیریت حساب باقی است. ادعای پذیرش بصری تمام صفحات یا استقرار مطرح نیست.

## فایل‌های منبع و دلیل تغییر

- `DESIGN.md` — ثبت قرارداد نام نمایشی برای توسعه‌های بعدی.
- `ZaminexB/apps/accounts/models.py` — نام نمایشی در تبدیل ضمنی مدل/ذخیره نام پیگیری؛ اطلاعات ورود و schema تغییر ندارد.
- `ZaminexB/apps/accounts/names.py` — مرجع مشترک نام پروفایل/نام حساب و پیام فقدان نام؛ حذف fallback ورود و تشخیص نام قدیمی کپی‌شده از username.
- `ZaminexB/apps/accounts/presentation.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/accounts/profile_history.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/accounts/serializers.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/accounts/signals.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/accounts/staff_activity.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/accounts/test_person_names.py` — آزمون بازتولید و رگرسیون نام، اعلان، next step، سابقه، پیگیری و شناسه ورود.
- `ZaminexB/apps/activity/models.py` — نام نمایشی در تبدیل ضمنی مدل/ذخیره نام پیگیری؛ اطلاعات ورود و schema تغییر ندارد.
- `ZaminexB/apps/activity/views.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/analytics/views.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/common/views.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/crm/foundation_api.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/crm/offer_views.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/crm/services/commission_policy.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/crm/services/contact_relationships.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/crm/services/finance_workflow.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/crm/services/next_steps.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/crm/services/pipeline_board.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/crm/services/sms_notifications.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/crm/staff_names.py` — حفظ import سازگار CRM و ارجاع به مرجع accounts.
- `ZaminexB/apps/followups/models.py` — نام نمایشی در تبدیل ضمنی مدل/ذخیره نام پیگیری؛ اطلاعات ورود و schema تغییر ندارد.
- `ZaminexB/apps/followups/serializers.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/followups/views.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/listings/serializers.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/notifications/models.py` — نام نمایشی در تبدیل ضمنی مدل/ذخیره نام پیگیری؛ اطلاعات ورود و schema تغییر ندارد.
- `ZaminexB/apps/notifications/services.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/properties/serializers.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/properties/views.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/reports/printing.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/tasks/history.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexB/apps/tasks/serializers.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/tickets/serializers.py` — خواندن نام شخص از مرجع مشترک به‌جای fallback نام ورود؛ حفظ مجوز و قلمرو؛ برخی joinهای نام پروفایل برای جلوگیری از query تکی اضافه شدند.
- `ZaminexB/apps/tickets/services.py` — اتصال نام شخص در خروجی/پیام/تاریخچه به مرجع مشترک؛ قواعد کسب‌وکار و مجوز تغییر نکردند.
- `ZaminexF/src/features/consultants/pages/ConsultantsPage.tsx` — حذف نمایش نام ورود در برچسب شخص/گزینه؛ حفظ فیلدهای صریح مدیریت حساب.
- `ZaminexF/src/features/properties/pages/MyPropertiesPage.tsx` — حذف نمایش نام ورود در برچسب شخص/گزینه؛ حفظ فیلدهای صریح مدیریت حساب.
- `ZaminexF/src/features/propertyFiles/pages/PropertyFilesPage.tsx` — حذف نمایش نام ورود در برچسب شخص/گزینه؛ حفظ فیلدهای صریح مدیریت حساب.
- `ZaminexF/src/features/settings/pages/SettingsPage.tsx` — حذف نمایش نام ورود در برچسب شخص/گزینه؛ حفظ فیلدهای صریح مدیریت حساب.
- `ZaminexF/src/features/tickets/pages/TicketsPage.tsx` — حذف نمایش نام ورود در برچسب شخص/گزینه؛ حفظ فیلدهای صریح مدیریت حساب.
- `ZaminexF/src/shared/components/ui/ConsultantCombobox.runtime.test.tsx` — رگرسیون نام واقعی و فقدان نام بدون نمایش username در انتخاب‌گر مشترک.
- `ZaminexF/src/shared/components/ui/ConsultantCombobox.tsx` — حذف نمایش نام ورود در برچسب شخص/گزینه؛ حفظ فیلدهای صریح مدیریت حساب.

## بررسی واقعی

- ۲۴/۲۴ آزمون Python متمرکز موفق: apps.accounts.test_person_names، apps.crm.tests.test_staff_display_name و apps.crm.tests.test_next_steps.DealNextStepTests. اجرا با django.setup و unittest و SimpleTestCase بدون اتصال/تغییر DB انجام شد؛ این تست PostgreSQL یا کل suite سرور نیست.
- شاهد شکست قبل اصلاح در red.log، legacy-red.log و user-label-red.log و نتیجه نهایی در final-backend.log. history-red.log خطای موقت اصلاح همین نوبت را ثبت می‌کند که رفع و در آزمون نهایی پوشش داده شد.
- ۳۰/۳۰ تست چهار فایل رابط در JSDOM موفق: ConsultantCombobox.runtime، ticketAudit.runtime، ticketDetails.runtime و smsSettings.runtime؛ focused-ui.log. مرورگر نیست.
- lint و build موفق؛ build.log و build-files.json. هشدار اندازه chunk موجود است. fingerprint خروجی با منبع جاری تطبیق داده شد؛ verification.json.
- اجرای گسترده رابط: ۱۹۳۰ موفق و ۳۱ شکست در ۶ فایل از ۲۷۹ فایل؛ frontend-tests.log. فایل‌های شکست commercialFlow، inquiryGuidance، inquiryIntroductionFlow، inquiryStageSimplification، viewingsPage و guideContent هستند. baseline پیش از اصلاح برای این اجرای گسترده در این گفتگو گرفته نشد؛ منشأ شکست‌ها به این اصلاح یا کار قبلی نسبت داده نمی‌شود و کل suite سبز اعلام نمی‌شود.
- AST منابع Python اصلاح‌شده موفق؛ بازبینی diff نسبت به snapshot همین نوبت انجام شد. typecheck مستقل، کل suite سرور، تست DB و مرورگر اجرا نشدند.

## تحویل و حدود

DB اصلی، داده قبلی، migration، تنظیمات، وابستگی و مجوز کارکنان تغییر نکردند. منابع و خروجی build هماهنگ باید منتقل و backend با روش معمول مقصد reload شود. بازبینی دستی نمایش افراد با خود کاربر است. commit/push/استقرار یا reload سرویس محلی انجام نشد. هیچ تست یا build فعال باقی نیست. تغییرات گسترده قبل از شروع و کار هم‌زمان حذف رنج محفوظ‌اند و به این کار منتسب نیستند.

فهرست دقیق فایل‌های منبع در changed-files.json و source-files.json؛ تمام خروجی‌های ساخت در build-files.json؛ snapshot پیش از اصلاح و patch در docs/data/person-names-2026-11-30/. فایل‌های docs/WORK-STATUS.fa.md و docs/DEVELOPER-HANDOFF.fa.md افزایشی به‌روز می‌شوند. فهرست تمام فایل‌های شاهد همین نوبت در evidence-files.json ثبت است.
