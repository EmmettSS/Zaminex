# گردش شش‌مرحله‌ای درخواست متقاضی و اصلاح یافته‌های ارزیابی — ۲ نوامبر ۲۰۲۶

## خواسته و نتیجه

کاربر خواست مسیر متقاضی مانند منطق ثبت ملک ساده شود، اما طبق ماهیت درخواست: شش مرحله «ثبت درخواست، تکمیل نیاز، معرفی فایل، بازدید، مذاکره، قرارداد». بخش آغازین سه باکس «اطلاعات درخواست»، «ارجاع به کارشناس» و «نیاز متقاضی» دارد. مدیر هنگام ثبت اولیه کارشناس و مهلت را انتخاب می‌کند؛ مشاور اجازه تعیین ارجاع ندارد. مشاور می‌تواند نیاز را هنگام ثبت یا پیش از تأیید مدیر ذخیره کند. ادامه گردش تا پذیرش و تعیین کارشناس مدیر بسته است. پذیرش کارتابل و ارجاع یک عملیات اتمیک‌اند. ارجاع مستقیم ACCEPTED است و مرحله مستقل قبول/رد مشاور حذف شده است. این تغییر به پنج مرحله ثبت ملک مرحله تازه اضافه نمی‌کند.

قواعد در بک‌اند اعمال می‌شوند: ثبت مدیر بدون کارشناس/مهلت و پذیرش مدیر بدون ارجاع رد می‌شود؛ ارجاع مشاور هنگام ساخت با ۴۰۳ رد می‌شود و بی‌صدا نادیده گرفته نمی‌شود. نامزدها مدیر رنج/مشاور فعال همان رنج‌اند. موعد گذشته، کارشناس نامعتبر و متقاضی نامعتبر خطای فارسی دارند. شکست اعتبارسنجی کل ثبت ناقص را برمی‌گرداند. پاسخ درخواست قابلیت ویرایش نیاز و ارجاع را از مجوزهای واقعی سرور اعلام می‌کند. فرانت وضعیت را از پاسخ واقعی می‌گیرد.

پرونده قدیمی PENDING برای مرحله‌نمایی به تکمیل نیاز می‌رود و در اولین عملیات مجاز، پذیرش اجباری عادی‌سازی می‌شود؛ وظیفه قدیمی پذیرش ارجاع آن نیز در همان عملیات تکمیل می‌شود. پذیرش API برای مشتری قدیمی، اگر ارجاع قبلاً مستقیم پذیرفته شده، تکرارپذیر است. داده‌های تاریخی به‌صورت گروهی بازنویسی نشدند؛ انصراف/تمدید مستقل درخواست متقاضی در این درخواست حذف نشده است. ممنوعیت انصراف کارشناس ملک مربوط به گزارش قبلی همین نوبت است.

## تطبیق با ارزیابی

- V06/V48: عنوان رسمی فارسی انواع معامله، منطقه و نوع ملک در انتخابگر/فیلتر خوانده می‌شود؛ نام فنی جای عنوان نمایش داده نمی‌شود. سازگاری با display_name و displayName قراردادهای موجود حفظ شده و رفتار معامله از نام انگلیسی حدس زده نمی‌شود.
- V49: درخواست تازه از پیش‌نویس قبلی، شخص را خودکار انتخاب نمی‌کند؛ انتخاب متقاضی باید صریح باشد. شرح و رنج پیش‌نویس قابل بازیابی‌اند.
- V50: ادامه همان شناسه درخواست را دریافت می‌کند؛ هنگام بارگذاری یا خطای دریافت درخواست مشخص، فرم ثبت تازه جای آن نشان داده نمی‌شود. پیشنهاد پرونده اخیر فقط در شروع درخواست تازه است.
- V11/V51: دریافت قرارداد و اطلاعات مرتبط از جزئیات اصلی جدا شده؛ قرارداد بدون مجوز اصلاً درخواست نمی‌شود و پیام فارسی محدودیت دارد. خطای داده مرتبط جزئیات اصلی و نیاز را نمی‌بندد. قواعد حوزه دسترسی سرور حفظ شده‌اند.
- V13: پیش از نیاز تأییدشده و پذیرش/ارجاع مدیر، بک‌اند تطبیق را خالی برمی‌گرداند؛ فرانت نیز آن را پیشاپیش درخواست نمی‌کند. این صرفاً پنهان‌کردن دکمه نیست.
- V10: آزمون تازه ثبت سرنخ ملک، رفتن به مرحله واقعی سرور را بدون تازه‌سازی مرورگر تأیید کرد؛ برای این سناریوی فعلی نیازی به اصلاح نمایشی اضافه نبود. درخواست متقاضی نیز بعد از ذخیره پاسخ سرور را دوباره دریافت می‌کند.
- برچسب‌های وضعیت درخواست/معرفی/نتیجه بازدید/قرارداد از TextChoices رسمی بک‌اند به پاسخ افزوده و در صفحات متقاضی استفاده شدند؛ کد فنی وضعیت به‌جای متن فارسی نشان داده نمی‌شود.

این تطبیق، نتیجه کد و آزمون خودکار است؛ پوشش یا رفع مرورگری یافته‌های تاریخی ادعا نمی‌شود. تمام مشکلات تمام بخش‌های محصول بررسی یا رفع نشده‌اند.

## مسیر دقیق فایل‌ها و دلیل

ویرایش‌شده:

- `ZaminexB/apps/crm/services/inquiry_workflow.py`: ایجاد و ارجاع اتمیک، کنترل شناسه و موعد، ذخیره نیاز اولیه ثبت‌کننده، سازگاری PENDING قدیمی، مرحله واقعی و قفل تطبیق پیش از نیاز.
- `ZaminexB/apps/crm/services/__init__.py`: ارجاع مستقیم متقاضی، وظیفه تکمیل نیاز با ارتباط درخواست، پذیرش تکرارپذیر؛ همچنین اجازه درخواست تمدید مدیر برای ارجاع قدیمی PENDING ملک تا قفل موعد بدون راه بازگشت نماند.
- `ZaminexB/apps/crm/services/supply_workflow.py`: منع رد ارجاع اجباری متقاضی و حفظ تقدم مجوز کارشناس بر کنترل موعد ملک.
- `ZaminexB/apps/crm/views.py`: پذیرش و ارجاع هم‌زمان، نامزدهای مجاز، ورودی فارسی و تبدیل خطای اعتبارسنجی ساخت درخواست به ۴۰۰؛ حذف آیتم قبول مسئول از کارتابل گردش مستقیم.
- `ZaminexB/apps/crm/serializers.py`: قابلیت‌های واقعی سرور و برچسب‌های رسمی فارسی وضعیت/نتیجه.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: آزمون ذخیره نیاز ثبت‌کننده پیش از پذیرش و منع شخص دیگر؛ هماهنگی پذیرش و ارجاع یکجا در آماده‌سازی گردش.
- `ZaminexB/apps/crm/tests/phase4_support.py`: آماده‌سازی مالی از گردش نهایی پذیرش/ارجاع با assertion نتیجه؛ مجوز یا منطق مالی تضعیف نشده است.
- `ZaminexB/apps/crm/tests/test_workflow.py`: گردش کامل با پذیرش و ارجاع یکجا.
- `ZaminexF/src/features/crm/lib/commercialDomain.ts`: شش مرحله، نگاشت حالات داخلی و قدیمی، راهنمای تازه و قرارداد قابلیت‌ها.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: سه باکس، ارجاع نقش مدیر، نیاز اولیه، درخواست دقیق، فرم تازه بدون شخص پیش‌فرض، اطلاعات مرتبط مستقل و پیام‌های فارسی.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: دریافت مستقل جزئیات اصلی از داده مرتبط، مجوز قرارداد، جلوگیری از تطبیق پیش از نیاز و عنوان‌های فارسی.
- `ZaminexF/src/features/crm/components/NeedsEditor.tsx`: عنوان رسمی فارسی از قرارداد داده‌های پایه به‌جای نام فنی.
- `ZaminexF/src/features/crm/components/AcceptPropertyLeadDialog.tsx`: استفاده همان پنجره نگهداری‌شده برای پرونده ملک یا متقاضی با مسیر و متن مخصوص هرکدام.
- `ZaminexF/src/features/crm/pages/InboxPage.tsx`: پذیرش متقاضی از پنجره انتخاب کارشناس/موعد، بدون پذیرش ناقص فوری.
- `ZaminexF/src/features/crm/commercialFlow.test.ts`: قرارداد شش مرحله و سازگاری حالات قدیمی.
- `ZaminexF/src/features/crm/inquiryApplicant.runtime.test.tsx`: حفظ آزمون انتخاب دقیق شخص؛ ثبت بدون ارجاع برای نقش مشاور، نه مدیر.
- `ZaminexF/src/features/crm/InboxAssignment.runtime.test.tsx`: آزمون پذیرش و ارجاع یکجای متقاضی در کارتابل.
- `ZaminexF/src/features/crm/PropertyRegisterLead.runtime.test.tsx`: آزمون حرکت مرحله بلافاصله پس از ذخیره ملک از پاسخ سرور.
- `ZaminexF/src/features/crm/pages/ContactsPage.tsx`: تکمیل ویژگی دسترس‌پذیری دکمه مودال در قرارداد واقعی Btn؛ توضیح سایر تغییرات آن در گزارش قبلی است.
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: امکان تمدید مدیر برای پرونده قدیمی PENDING در مرحله کارشناسی و نمایش تاریخ/ساعت دقیق تهران؛ سایر تغییرات در گزارش قبلی‌اند.
- `DESIGN.md`: ثبت تصمیم نهایی؛ `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل؛ `docs/audit-2026-10-30/STATUS.fa.md`: ثبت نتیجه توسعه بدون جلو بردن پوشش مرورگر.

ساخته‌شده:

- `ZaminexB/apps/crm/tests/test_inquiry_direct_assignment.py`: آزمون‌های API منع ارجاع مشاور، ایجاد اتمیک مدیر، پذیرش/ارجاع، برگشت ثبت ناقص، الزام ارجاع پذیرش و ادامه PENDING قدیمی بدون قبول/رد.
- `ZaminexF/src/features/crm/inquiryInitialFlow.runtime.test.tsx`: هفت آزمون تعداد مراحل، سه باکس، نقش مشاور، دریافت همان درخواست، نام فارسی، خطای درخواست بدون فرم جدید، جلوگیری از شخص پیش‌فرض و ارسال یکجای ارجاع مدیر (تعداد آزمون‌ها هفت است؛ بعضی سناریوها در یک آزمون‌اند).
- `docs/superpowers/plans/2026-11-02-inquiry-six-steps.fa.md`: برنامه و قرارداد اجرای درخواست.
- `docs/inquiry-six-steps-2026-11-02.fa.md`: همین گزارش.

سورس حذف نشده است. تغییرات پیشین مخزن به این درخواست نسبت داده نمی‌شوند. مسیر دقیق خروجی‌های ساخته/ویرایش/حذف‌شده build نهایی در انتهای گزارش است. جزئیات اصلاحات قبلی اشخاص/موعد/عرضه و ساخت قبلی همین نوبت در [گزارش آن درخواست‌ها](contacts-deadline-listings-2026-11-02.fa.md) ثبت است.

## راستی‌آزمایی و محدودیت

- آزمون‌های تازه ابتدا رفتارهای قبلی را شکست دادند؛ پس از اصلاح، کل CRM بک‌اند روی PostgreSQL تازه و مستقل **۱۷۰/۱۷۰ موفق** بود. کل بک‌اند خارج CRM اجرا نشد.
- کل فرانت **۵۲۵/۵۲۵ آزمون در ۵۷ فایل موفق**؛ lint و build نهایی موفق؛ check اصلی بدون مسئله. نتیجه makemigrations و کنترل نهایی مستندات در سند تحویل افزوده می‌شود.
- اجرای اولیه گسترده CRM هشت شکست داشت: آماده‌سازی آزمون‌های مالی و گردش کامل هنوز پذیرش بدون ارجاع می‌فرستاد. آماده‌سازی با گردش جدید و کنترل صریح موفقیت هماهنگ شد؛ هیچ assertion حذف یا تستی skip نشد. استفاده مجدد از دیتابیس موقتِ تخلیه‌شده پس از آن، خطاهای مجوز ایجاد کرد؛ بررسی فقط‌خواندنی نشان داد گروه‌های AGENT و RANGE_MANAGER صفر مجوز داشتند. به‌جای تغییر مجوز محصول، اجرای نهایی روی دیتابیس موقت تازه انجام شد. یک خطای باقی‌مانده ساخت با موعد نامعتبر نیز با تبدیل درست Django ValidationError به پاسخ ۴۰۰ رفع شد.
- هشدار قدیمی locale جستجوی فارسی فقط در دیتابیس مستقل آزمون باقی است. هشدار قدیمی‌بودن فرانت پس از ساخت نهایی در check اصلی وجود ندارد.
- مرورگر طبق دستور کاربر اجرا نشد؛ بررسی دیداری با کاربر است و پوشش CSV تاریخی جلو برده نشد.

## انتقال

تغییر دیتابیس اصلی، migration، تنظیمات یا وابستگی نداریم. داده قبلی کاربران بازنویسی یا پاک نشد. نسخه‌های قبلی کلاینت که پذیرش متقاضی را بدون کارشناس/مهلت می‌فرستند باید همراه بک‌اند به‌روز شوند؛ اکنون پاسخ ۴۰۰ می‌گیرند. بک‌اند و فرانت هم‌نسخه منتقل، خروجی build منتقل یا در مقصد ساخته و سرویس بک‌اند reload شود. build تمام وضعیت سورس موجود، شامل تغییرات پیشین، را بسته‌بندی می‌کند. commit، push و استقرار خارجی انجام نشده‌اند.

## مسیر دقیق خروجی ساخت نهایی نسبت به ساخت قبلی همین نوبت

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-B9cI3IXg.js`
- `ZaminexB/static/frontend/assets/ActionMenu-eRWeK8MA.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Ba7dQKdV.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CJlFY8Gs.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-DETS1U9I.js`
- `ZaminexB/static/frontend/assets/App-C9Sm1wih.js`
- `ZaminexB/static/frontend/assets/AreaChart-DA20NmS1.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CPIKZiXK.js`
- `ZaminexB/static/frontend/assets/Badge-DfATEoeP.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CuVTiif7.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CCc1nA59.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Cy_2TzAU.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CNE5v_dG.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DyMGFXdO.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CcNJKMYW.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BI7EIUzO.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-CYnsf35D.js`
- `ZaminexB/static/frontend/assets/CrmPages-CtK-fCVC.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DUxLvBNx.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-gu2A_vov.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CfF0rghy.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-pakusayL.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C-TNJvho.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BsHnwLng.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BfO5AdD_.js`
- `ZaminexB/static/frontend/assets/Input-DFbTMay3.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CBsAM4XC.js`
- `ZaminexB/static/frontend/assets/KpiCard-Cv2GEulI.js`
- `ZaminexB/static/frontend/assets/LocationSelect-D5rLwaEL.js`
- `ZaminexB/static/frontend/assets/LoginPage-DV2YI7gZ.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DAvo_QmR.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-ca8OYe3U.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BZSviDXn.js`
- `ZaminexB/static/frontend/assets/PageHeader-yzJ59vvE.js`
- `ZaminexB/static/frontend/assets/Pagination-DcmxiUMh.js`
- `ZaminexB/static/frontend/assets/PieChart-nyxkkWNW.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-V66TLWMQ.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-Cj7-QeWR.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DXJn34ct.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-aSi39zhk.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-UVwO0wYd.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-DxVtg-zp.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CAO6t612.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-C2FCt6UV.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CX4L6iiS.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-SLvdB4e8.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-YgVkrPTx.js`
- `ZaminexB/static/frontend/assets/RadarChart-C-ogQFtC.js`
- `ZaminexB/static/frontend/assets/SelectField-DNXKF9uA.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DBx9QRNX.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Dm9hhIYo.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CFPIu1s0.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DrzZ9Puj.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-yLaQ52DK.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-JR4lefUt.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-qF9BngHM.js`
- `ZaminexB/static/frontend/assets/TicketsPage-C6eQPTaQ.js`
- `ZaminexB/static/frontend/assets/YAxis-DDl_PXJz.js`
- `ZaminexB/static/frontend/assets/archive-CP3xXKN-.js`
- `ZaminexB/static/frontend/assets/arrow-left-BRH-GT04.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DkmFGURk.js`
- `ZaminexB/static/frontend/assets/building-DnO4LtMm.js`
- `ZaminexB/static/frontend/assets/chevron-up-DDbsxKOx.js`
- `ZaminexB/static/frontend/assets/circle-alert-zxVK3oyf.js`
- `ZaminexB/static/frontend/assets/clock-3-DMHxIh-i.js`
- `ZaminexB/static/frontend/assets/clock-CCQOM2Yb.js`
- `ZaminexB/static/frontend/assets/download-DhXdJj40.js`
- `ZaminexB/static/frontend/assets/eye-BtSnzp9P.js`
- `ZaminexB/static/frontend/assets/funnel-D9gfTPvI.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CIs8Qkzt.js`
- `ZaminexB/static/frontend/assets/history-DxBKobYy.js`
- `ZaminexB/static/frontend/assets/image-BE-efYhC.js`
- `ZaminexB/static/frontend/assets/index-dDA4-jUy.js`
- `ZaminexB/static/frontend/assets/layers-DqIsW9Ae.js`
- `ZaminexB/static/frontend/assets/leaflet-Ccv6q2BO.js`
- `ZaminexB/static/frontend/assets/list-BSGGVULa.js`
- `ZaminexB/static/frontend/assets/loader-circle-Cbc6QGU5.js`
- `ZaminexB/static/frontend/assets/mail-CduRmm5w.js`
- `ZaminexB/static/frontend/assets/main-CETLV3c9.js`
- `ZaminexB/static/frontend/assets/message-square-Bz9IFhPN.js`
- `ZaminexB/static/frontend/assets/pageQuery-t0f2uJqz.js`
- `ZaminexB/static/frontend/assets/pen-eP1cOg_q.js`
- `ZaminexB/static/frontend/assets/phone-DsYd7tla.js`
- `ZaminexB/static/frontend/assets/refresh-cw-xpOTHxPQ.js`
- `ZaminexB/static/frontend/assets/ruler-BfnLy5NW.js`
- `ZaminexB/static/frontend/assets/search-CIRACXJc.js`
- `ZaminexB/static/frontend/assets/send-CqViNNK8.js`
- `ZaminexB/static/frontend/assets/smartphone-RCXsphTL.js`
- `ZaminexB/static/frontend/assets/sparkles-DgMFWgxs.js`
- `ZaminexB/static/frontend/assets/tag-C_86meLG.js`
- `ZaminexB/static/frontend/assets/target-CY6RynI1.js`
- `ZaminexB/static/frontend/assets/trash-2-CdBT09jZ.js`
- `ZaminexB/static/frontend/assets/upload-BzvFFplQ.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-Cj54y2kt.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DFfPhPyF.js`
- `ZaminexB/static/frontend/assets/useRoles-B9_cegsb.js`
- `ZaminexB/static/frontend/assets/user-round-DvdUaks1.js`
- `ZaminexB/static/frontend/assets/x-DAFSytZp.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-VPePBIbu.js`
- `ZaminexB/static/frontend/assets/ActionMenu-15-QLhQi.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DtO1DrNE.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DOsH5-3x.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-8DAMc5vJ.js`
- `ZaminexB/static/frontend/assets/App-CPOHfmIM.js`
- `ZaminexB/static/frontend/assets/AreaChart-dKXagUng.js`
- `ZaminexB/static/frontend/assets/AttributesPage-ukkEG7N0.js`
- `ZaminexB/static/frontend/assets/Badge-D55_nmc5.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-C6nlNsou.js`
- `ZaminexB/static/frontend/assets/CityCombobox-xQ1oI_TB.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Bjru8VTW.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CYfOKlZv.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DuMeVab9.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-eCo7WqLu.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DLvmexjV.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BXJHh_rQ.js`
- `ZaminexB/static/frontend/assets/CrmPages-NF-fwK5i.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-fNyjAPfP.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DQB02WFx.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BFMKKspy.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BXSirESZ.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DHksDgbZ.js`
- `ZaminexB/static/frontend/assets/EmptyChart-D3ITrNPi.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DxyJZZrX.js`
- `ZaminexB/static/frontend/assets/Input-7kgb_uuI.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CenafE8h.js`
- `ZaminexB/static/frontend/assets/KpiCard-wBnKRuTU.js`
- `ZaminexB/static/frontend/assets/LocationSelect-r3md3pcD.js`
- `ZaminexB/static/frontend/assets/LoginPage-GrWtE63G.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CAiJrmf7.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BJmNcUxf.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DX5teNil.js`
- `ZaminexB/static/frontend/assets/PageHeader-Iyq3IwCH.js`
- `ZaminexB/static/frontend/assets/Pagination-BOvZyTBH.js`
- `ZaminexB/static/frontend/assets/PieChart-Cazq2o9Y.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-ByFw5xLB.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-BbfziyBZ.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Bbacf7TF.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-D1euPL4G.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Xct1IK19.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-Bv4-V8Kg.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BSS02b4Y.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CEoOUgF5.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DG67qROD.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Cc___yTL.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-Cgu--uhB.js`
- `ZaminexB/static/frontend/assets/RadarChart-CxaApvre.js`
- `ZaminexB/static/frontend/assets/SelectField-BwG5thX3.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DcD6rBPJ.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Cyl5loV5.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CjdtuQd5.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CWvuMo_M.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BpLiI80z.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CxcAcNDD.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-O8oLgJGp.js`
- `ZaminexB/static/frontend/assets/TicketsPage-4fg6_YpS.js`
- `ZaminexB/static/frontend/assets/YAxis-BugoDa7F.js`
- `ZaminexB/static/frontend/assets/archive-Cnq2tI5Y.js`
- `ZaminexB/static/frontend/assets/arrow-left-BiItanr9.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BxDN-80I.js`
- `ZaminexB/static/frontend/assets/building-Ce0qQhiX.js`
- `ZaminexB/static/frontend/assets/chevron-up-C9ULQQn1.js`
- `ZaminexB/static/frontend/assets/circle-alert-Bhn73xeX.js`
- `ZaminexB/static/frontend/assets/clock-3-CtIeM0Zt.js`
- `ZaminexB/static/frontend/assets/clock-Bi8O_Rs1.js`
- `ZaminexB/static/frontend/assets/download-Cud_xfx3.js`
- `ZaminexB/static/frontend/assets/eye-m8wfLskY.js`
- `ZaminexB/static/frontend/assets/funnel-haY-SdFw.js`
- `ZaminexB/static/frontend/assets/grip-vertical-3xD2YdPH.js`
- `ZaminexB/static/frontend/assets/history-bSUuHFjb.js`
- `ZaminexB/static/frontend/assets/image-BvzDBl3d.js`
- `ZaminexB/static/frontend/assets/index-CBGBCY-g.js`
- `ZaminexB/static/frontend/assets/layers-CCh4MDxQ.js`
- `ZaminexB/static/frontend/assets/leaflet-DET-bkWE.js`
- `ZaminexB/static/frontend/assets/list-BgIC64pl.js`
- `ZaminexB/static/frontend/assets/loader-circle-B2dxEFDh.js`
- `ZaminexB/static/frontend/assets/mail-DkpXySlv.js`
- `ZaminexB/static/frontend/assets/main-35qeVgD-.js`
- `ZaminexB/static/frontend/assets/message-square-DiQDNDqn.js`
- `ZaminexB/static/frontend/assets/pageQuery-TZ4cbb0l.js`
- `ZaminexB/static/frontend/assets/pen-DVux5paj.js`
- `ZaminexB/static/frontend/assets/phone-6vT-YEgx.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CqWKswiO.js`
- `ZaminexB/static/frontend/assets/ruler-CcZGSWri.js`
- `ZaminexB/static/frontend/assets/search-D7Hn2T_h.js`
- `ZaminexB/static/frontend/assets/send-BiO_Wk_U.js`
- `ZaminexB/static/frontend/assets/smartphone-B6BI_fAg.js`
- `ZaminexB/static/frontend/assets/sparkles-CPynwgJe.js`
- `ZaminexB/static/frontend/assets/tag-D3scCX6M.js`
- `ZaminexB/static/frontend/assets/target-B2mnrobL.js`
- `ZaminexB/static/frontend/assets/trash-2-DJs_9tQY.js`
- `ZaminexB/static/frontend/assets/upload-B5kMJ7Wr.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BmaTu2d5.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CUqK8YtP.js`
- `ZaminexB/static/frontend/assets/useRoles-RIz0BH3I.js`
- `ZaminexB/static/frontend/assets/user-round-W4J4kAja.js`
- `ZaminexB/static/frontend/assets/x-DrS9cBDR.js`


## تکمیل کنترل پایانی

`makemigrations --check --dry-run`: بدون تغییر مدل؛ migration لازم نیست. کنترل فاصله‌های diff سورس مرتبط و DESIGN.md موفق بود. پس از ساخت نهایی فقط مستندات تکمیل شدند. نتیجه نهایی check اصلی بدون مسئله است؛ بررسی مرورگری انجام نشده است.
