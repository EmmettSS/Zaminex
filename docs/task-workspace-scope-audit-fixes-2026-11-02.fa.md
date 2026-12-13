# تخته پیش‌فرض کارهای من و اصلاح یافته‌های مرتبط — ۲ نوامبر ۲۰۲۶

## خواسته و رفتار قبل/بعد

کاربر خواست کارهای من ابتدا تخته باشد و V14/V16/V25/V30/V31/V45 اصلاح شوند؛ درباره ساده‌سازی و کاربرد کاریز نیز نظر خواست. حذف کاریز درخواست نشده است. این نوبت پیشنهاد ماندن نمای مدیریتی جریان پرونده‌ها و کاهش تکرار وظایف ارائه شد؛ منو/مراحل کاریز حذف نشده‌اند.

پیش از اصلاح، my-tasks پیش‌فرض فهرست بود؛ فهرست مدیر فقط مسئول خودش را می‌دید ولی تخته کل تیم را. اکنون ورود عادی تخته و مسئول من را باز می‌کند؛ انتخاب صریح view در URL محترم است. کنترل دامنه من/تیم مجاز بالای هر سه نما مشترک است و تعویض نما دامنه را حفظ می‌کند. مشاور حتی با scope=team دامنه تیم نمی‌گیرد؛ نبود شناسه کاربر کارهای بی‌مسئول را مال من تلقی نمی‌کند. مجوز و دامنه مجاز سرور مبنای مجموعه داده است و انتخاب فرانت مجوز تازه نمی‌دهد.

شمار دامنه با توضیح پیش از فیلتر داخلی نما نمایش داده می‌شود؛ باز شامل در انتظار و در حال انجام است، لغوشده و تکمیل‌شده جدا هستند. فهرست دیگر با تغییر tasks اصلی پاسخ فیلترشده خود را از دست نمی‌دهد. خطای دریافت وظایف به جای پاسخ خالی موفق، خطا و تلاش دوباره دارد؛ بارگذاری و خطا شمار قطعی صفر نمی‌سازند.

فرم ایجاد وظیفه قبلاً فهرست املاک مجاز را دوباره بر اساس کارشناس انتخابی فیلتر می‌کرد؛ مدیر رنج با انتخاب خودش انتخابگر خالی می‌دید. این فیلتر اضافه و پاک‌شدن ملک با تعویض کارشناس برداشته شد؛ serializer سرور همچنان دسترسی به کارشناس و ملک را کنترل می‌کند.

پنجره جزئیات وظیفه، ایجاد وظیفه و جست‌وجوی صفحات از WorkspaceDialog مشترک با Radix موجود استفاده می‌کنند؛ فوکوس در پنجره می‌ماند، Escape می‌بندد و فوکوس به آغازگر برمی‌گردد. کلیک بیرون نمی‌بندد. تأیید حذف وظیفه پنجره تودرتوی استاندارد است تا با محدودیت فوکوس والد غیرقابل کلیک نشود. این تغییر ادعای اصلاح همه پنجره‌های محصول نیست.

گزارش CRM قبلاً وظایف را با دامنه‌ای جدا از API وظایف می‌شمرد. اکنون apps.tasks.access.scoped_task_queryset مالک مشترک است؛ تیم مجاز و دسترسی پرونده متصل برای هر دو یکسان اعمال می‌شوند. شاخص وظایف شخصی مشاور فقط assigned_to خودش است. عنوان شاخص، مطابق داده واقعی «کارهای عقب‌افتاده» است؛ کلیدهای API قدیمی حفظ‌اند. کلیک شاخص گزارش به /app/my-tasks/?view=board&scope=mine|team&overdue=1 می‌رود؛ کارهای تمام/لغوشده در نتیجه نیستند و فیلتر در هر سه نما حفظ می‌شود. پیام انتقال وضعیت نیز فارسی شد؛ فیلتر باز تخته دیگر لغوشده را باز نمی‌شمارد.

## مسیر دقیق فایل‌ها و دلیل تغییر

- `ZaminexB/apps/tasks/access.py` — فایل جدید؛ منبع مشترک دامنه مجاز وظایف و دسترسی پرونده.
- `ZaminexB/apps/tasks/views.py` — استفاده از همان دامنه به‌جای منطق تکراری؛ فیلترهای قدیمی scope و وضعیت/تاریخ حفظ‌اند.
- `ZaminexB/apps/crm/services/access.py` — واگذاری دامنه وظایف گزارش/کاریز به مالک مشترک.
- `ZaminexB/apps/crm/services/pipeline_board.py` — عنوان دقیق شاخص کار، شخصی‌بودن کارهای شاخص مشاور.
- `ZaminexB/apps/crm/tests/test_phase4_insights.py` — آزمون تطبیق شمار عقب‌افتاده گزارش و فهرست مجاز برای مدیرکل/مدیر رنج/مشاور و کنارگذاشتن تمام/لغوشده.
- `ZaminexF/src/app/App.tsx` — انتشار خطای واقعی دریافت، انتقال خطا به workspace؛ مدیریت خطای فراخوانی اولیه.
- `ZaminexF/src/features/tasks/pages/TasksWorkspacePage.tsx` — تخته پیش‌فرض، کنترل دامنه مشترک، شمارهای تعریف‌شده، فیلتر عقب‌افتاده و تلاش دوباره.
- `ZaminexF/src/features/tasks/pages/MyTasksPage.tsx` — مصرف دامنه مشترک، عنوان من/تیم، حذف بازنویسی پاسخ فیلتر توسط داده اصلی.
- `ZaminexF/src/features/tasks/pages/TasksKanban.tsx` — عنوان دامنه واقعی، انتخابگر ملک بدون فیلتر اضافی، پنجره استاندارد، پیام وضعیت فارسی و تعریف درست باز.
- `ZaminexF/src/shared/components/WorkspaceDialog.tsx` — فایل جدید؛ مالک مشترک فوکوس، Escape، بازگشت فوکوس و کلیک بیرون.
- `ZaminexF/src/shared/components/TaskDetailModal.tsx` — پنجره استاندارد و تأیید حذف تودرتو با دسترسی صفحه‌کلید.
- `ZaminexF/src/shared/components/CommandPalette.tsx` — مصرف همان پنجره برای جست‌وجو، حذف شنونده تکراری Escape.
- `ZaminexF/src/features/crm/pages/ReportsPage.tsx` — انتقال دامنه و فیلتر واقعی عقب‌افتاده به مقصد شاخص.
- `ZaminexF/src/features/tasks/pages/taskWorkspace.runtime.test.tsx` — فایل جدید؛ تخته پیش‌فرض، ثبات دامنه در سه نما، محدودیت مشاور، شناسه خالی، فوکوس و Escape/بازگشت.
- `ZaminexF/src/features/tasks/pages/taskPropertyPicker.runtime.test.tsx` — فایل جدید؛ باقی‌ماندن ملک مجاز با کارشناس متفاوت از مسئول ملک.
- `DESIGN.md` — ثبت تصمیم تجربه و منبع مشترک.
- `docs/task-workspace-scope-audit-fixes-2026-11-02.fa.md` — همین گزارش.
- `docs/DEVELOPER-HANDOFF.fa.md` — نقطه ورود تحویل.

تغییرات قبلی مخزن، از جمله تغییرات TasksCalendar و چرخه کارشناسی نوبت قبل، به این نوبت نسبت داده نمی‌شوند. API موجود سازگار است؛ migration، تغییر داده اصلی، تنظیمات یا وابستگی تازه نداریم. مرورگر طبق دستور کاربر اجرا نمی‌شود؛ شواهد ارزیابی ظاهری قدیمی به‌عنوان دوباره‌آزمایی موفق بازنویسی نمی‌شوند. انتقال بک‌اند/فرانت هم‌نسخه و build یا ساخت در مقصد و reload سرویس لازم است. commit، push و استقرار خارجی انجام نشده‌اند. نتیجه واقعی بررسی‌ها و فهرست دارایی‌های build در ادامه افزوده می‌شود.


## تصمیم تکمیلی کاربر و اجرای ساده‌سازی کاریز — ۳ نوامبر ۲۰۲۶

پس از پیشنهاد بالا، کاربر صریحاً «اعمال کن» گفت و سپس ادامه کار را خواست؛ بنابراین یادداشت قبلی مبنی بر پیشنهادبودن ساده‌سازی، با اجرای زیر تکمیل می‌شود. کاریز اکنون نمای مدیریتی است؛ مدیرکل و مدیر رنج از منو و آدرس مستقیم وارد می‌شوند، مشاور و مالی به صفحه خود هدایت می‌شوند. API نیز مشاور/مالی را با ۴۰۳ رد می‌کند؛ صرفاً پنهان‌سازی فرانت نیست. دامنه مجاز رنج حفظ است. کاریز پنج جریان سرنخ، عرضه، درخواست متقاضی، مذاکره و قرارداد دارد؛ کاریز وظایف از registry سرور حذف و endpoint قدیمی برای مدیر با پیام فارسی ۴۰۰ بازنشسته است. لینک فرانت kind=tasks به کارهای من می‌رود. خود Task، سوابق، وظایف، تقویم و API اصلی کارها حذف نشده‌اند. توضیح بالای کاریز و راهنمای پنل این جدایی را روشن می‌کنند.

فایل‌های تکمیلی همین نوبت:

- `ZaminexB/apps/crm/services/pipeline_board.py` — علاوه بر اصلاح شاخص، محدودیت مدیریتی و پنج جریان بدون تکرار وظایف، پیام بازنشستگی endpoint.
- `ZaminexB/apps/crm/tests/test_phase4_insights.py` — انتظار پنج جریان، رد API مستقیم مشاور و مالی، حفظ API اصلی کارها، دسترسی مدیر رنج و عدم مشاهده عرضه رنج دیگر. انتظارهای قدیمیِ دسترسی مشاور به کاریز طبق تصمیم جدید کاربر جایگزین شدند؛ کنترل دسترسی حذف نشده است.
- `ZaminexF/src/shared/lib/navigation.ts` — کاریز فقط در منوی مدیرکل/مدیر رنج.
- `ZaminexF/src/shared/lib/permissions.tsx` — همان محدودیت در guard آدرس مستقیم، مستقل از داشتن pipeline.view در نقش غیرمدیریتی.
- `ZaminexF/src/shared/lib/navPages.test.ts` — انتظار منو و آدرس بر اساس تصمیم تازه، حفظ ترتیب سایر مدخل‌ها.
- `ZaminexF/src/app/pageAccessGuard.runtime.test.tsx` — ورود مدیر رنج، هدایت مشاور/مالی و لینک قدیمی کاریز وظایف. جستجوی مبهم /دسترسی/ با پیام مشخصِ نبود دسترسی جایگزین شد؛ متن منوی «مدیریت کاربران و دسترسی» نباید شکست کاذب بسازد.
- `ZaminexF/src/features/crm/pages/PipelinesPage.tsx` — توضیح مدیریتی و هدایت لینک کاریز وظایف به کارهای من؛ مراحل و فرمان‌های واقعی پرونده حفظ‌اند.
- `ZaminexF/src/features/guide/guideContent.ts` — مالک مدیریتی و توضیح پنج جریان/کارهای من.

همچنین کنترل تیم در workspace صریحاً برای هر دو نقش admin و range_manager است و آزمون هر دو نقش دارد. تغییرات گزارش قدیمی ارزیابی بازنویسی نمی‌شوند؛ تأیید مرورگری تازه نداریم.

- `ZaminexF/src/features/crm/pipelinesConsultant.runtime.test.tsx` — انتظارهای دسترسی مشاور طبق تصمیم تازه با هشت آزمون منع مشاور/مالی، پنج جریان مدیران، کنترل تیم/مسئول، حالت خالی و توضیح جدایی جایگزین شدند؛ محدودیت داده در تست بک‌اند نیز بررسی شد.
- `ZaminexF/src/features/crm/pipelinesToolbar.runtime.test.tsx` — تعیین نقش صریح مدیر برای آزمون toolbar؛ نقش نامشخص مجوز مدیریتی تلقی نمی‌شود.

خود مؤلفه Pipelines نیز برای نقش غیرمدیریتی قبل از بارگذاری داده، پیام و مسیر کارهای من می‌دهد؛ App guard و API لایه‌های مستقل کنترل هستند. پنجره جست‌وجو دکمه بستن صریح کنار Esc دارد.


## بررسی نهایی واقعی — ۳ نوامبر ۲۰۲۶

- `ZaminexF/src/features/tasks/pages/taskLoadError.runtime.test.tsx` فایل تازهٔ همین نوبت است: شکست دریافت وظایف نباید حالت «وظیفه‌ای نیست» بسازد. شمار مشترک در خطا پنهان و تخته/تقویم ناموفق به‌عنوان فهرست خالی نمایش داده نمی‌شوند.
- ۵۱ آزمون بک‌اند شامل apps.tasks.tests، apps.tasks.test_tasks_scale و apps.crm.tests.test_phase4_insights روی پایگاه مستقل PostgreSQL موفق شدند؛ کنترل دسترسی هر سه نقش، عدم دسترسی مالی/مشاور به کاریز، حفظ کارهای من و تطبیق شاخص گزارش با فهرست پوشش دارند.
- مجموعه کامل فرانت: ۵۶۱ آزمون در ۶۵ فایل موفق. پس از اصلاح کوچک نمایش خطای دریافت، ۶ آزمون مرتبط در دو فایل (شامل یک آزمون تازهٔ خطا) موفق؛ تکرار کل مجموعه پس از این اصلاح کوچک انجام نشد.
- lint/build نهایی موفق؛ خروجی ساخت شامل همه اصلاحات نهایی این نوبت است. بررسی whitespace فایل‌های مرتبط موفق.
- اجرای اولیه فرانت همراه build/بک‌اند چند توقف زمانی داشت؛ آزمون‌های مربوط در اجرای محدود موفق و مجموعه کامل بدون اجرای سنگین هم‌زمان موفق شد. شکست‌های انتظار قدیمی دسترسی مشاور/تعداد شش کاریز با تصمیم صریح جدید کاربر اصلاح و دوباره بررسی شدند؛ آزمون‌ها skip نشده‌اند.
- هشدار locale/pg_trgm در پایگاه مستقل آزمون وجود داشت؛ تنظیمات دیتابیس اصلی تغییر نکرد. هشدار build قدیمی در شروع تست، مربوط به پیش از build نهایی بود.
- مرورگر، موبایل و کل بک‌اند خارج گروه‌های نام‌برده اجرا نشدند؛ تأیید دیداری کل ارزیابی ادعا نمی‌شود. داده اصلی تغییر نکرده، migration/config/dependency جدید نداریم؛ commit/push/deploy خارجی انجام نشده است.

## دارایی‌های ساخت از ابتدای همین نوبت تا خروجی نهایی

همه فایل‌های زیر خروجی Vite هستند؛ علت تغییر manifest، نام‌های هش و importهای وابسته، بسته‌بندی سورس فعلی است. خروجی شامل دیگر تغییرات از قبل موجود سورس نیز می‌شود؛ آن تغییرات به این نوبت نسبت داده نمی‌شوند.

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-C_hMlCTN.js`
- `ZaminexB/static/frontend/assets/ActionMenu-7bKnVNhB.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-EC0Bujqk.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DahoQ3qL.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-0aE_ZU1J.js`
- `ZaminexB/static/frontend/assets/App-BpSkwA9P.js`
- `ZaminexB/static/frontend/assets/AreaChart-CmHQ6WnA.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BwlCWXlP.js`
- `ZaminexB/static/frontend/assets/Badge-DprHl2pu.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CUFUKWfX.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BdVpC6SS.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DU4GMj7m.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DjpWW7wQ.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DRtzQagE.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-6EnqEG_w.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-_tXbidM_.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Byz9g4C_.js`
- `ZaminexB/static/frontend/assets/CrmPages-lr3TiAKC.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-TIwPTRDI.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-B27VMrmI.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-jRo89L_S.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BB5_NY_n.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DPMMtuyT.js`
- `ZaminexB/static/frontend/assets/EmptyChart-CThaFSlS.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CfVgxMAT.js`
- `ZaminexB/static/frontend/assets/Input-HUoS70Ac.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-ZXWkYD19.js`
- `ZaminexB/static/frontend/assets/KpiCard-CidQNVn6.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DrpbjUQF.js`
- `ZaminexB/static/frontend/assets/LoginPage-CF5xuyPX.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DD4_flIX.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-OSn2Tar0.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-sVtVSwFr.js`
- `ZaminexB/static/frontend/assets/PageHeader-CbySQmca.js`
- `ZaminexB/static/frontend/assets/Pagination-x0s3cIkX.js`
- `ZaminexB/static/frontend/assets/PieChart-DB0H9nkn.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DjdFGiou.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-Ch1hqxEY.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-qw5dnDwh.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-EEYSDF3J.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DG_x-4WY.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-D38LFQqF.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-Cf2td-ib.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BCnSlNNF.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-Hwl6Nz5j.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BaeBMVJp.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DI3fB6e4.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CvI_8T0X.js`
- `ZaminexB/static/frontend/assets/RadarChart-xYR882V-.js`
- `ZaminexB/static/frontend/assets/SelectField-he_FOkwv.js`
- `ZaminexB/static/frontend/assets/SettingsPage-LQLc-uyF.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BWu_V8BH.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BVx5R3Nn.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BLHUD_Qf.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-V7uT6IPU.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DeSB4RfT.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Ds-VuMVS.js`
- `ZaminexB/static/frontend/assets/TicketsPage-C6gFtnn7.js`
- `ZaminexB/static/frontend/assets/YAxis-CztWMVCa.js`
- `ZaminexB/static/frontend/assets/archive-Bq212SO6.js`
- `ZaminexB/static/frontend/assets/arrow-left-Bo5VbywA.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-D8UeK-J3.js`
- `ZaminexB/static/frontend/assets/building-xETPldVh.js`
- `ZaminexB/static/frontend/assets/chevron-up-Bg7MtiD6.js`
- `ZaminexB/static/frontend/assets/circle-alert-BJYodOuX.js`
- `ZaminexB/static/frontend/assets/clock-3-C429BVej.js`
- `ZaminexB/static/frontend/assets/clock-BcllL4lF.js`
- `ZaminexB/static/frontend/assets/download-f3PuThyP.js`
- `ZaminexB/static/frontend/assets/eye-DX-mNFeI.js`
- `ZaminexB/static/frontend/assets/funnel-Cs8qcdcV.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CbnB7JqF.js`
- `ZaminexB/static/frontend/assets/history-DC5SLv-4.js`
- `ZaminexB/static/frontend/assets/image-VUqe_3KT.js`
- `ZaminexB/static/frontend/assets/layers-DCv3hCw0.js`
- `ZaminexB/static/frontend/assets/leaflet-BsSXAHkL.js`
- `ZaminexB/static/frontend/assets/list-BoFZjGu-.js`
- `ZaminexB/static/frontend/assets/loader-circle-Dtuw_JZB.js`
- `ZaminexB/static/frontend/assets/mail-CePzIACI.js`
- `ZaminexB/static/frontend/assets/main-CDGrSFEt.css`
- `ZaminexB/static/frontend/assets/main-CLz9UEW4.js`
- `ZaminexB/static/frontend/assets/message-square-D8VK4eOu.js`
- `ZaminexB/static/frontend/assets/pageQuery-N-xAGKk6.js`
- `ZaminexB/static/frontend/assets/pen-BY_lVa91.js`
- `ZaminexB/static/frontend/assets/phone-WU1UX0ih.js`
- `ZaminexB/static/frontend/assets/refresh-cw-De7ZOPCS.js`
- `ZaminexB/static/frontend/assets/ruler-DZ4-GR4k.js`
- `ZaminexB/static/frontend/assets/search-DteMPsuT.js`
- `ZaminexB/static/frontend/assets/send-BZx6iKl7.js`
- `ZaminexB/static/frontend/assets/smartphone-CPG4_eRf.js`
- `ZaminexB/static/frontend/assets/sparkles-DTOdn6tW.js`
- `ZaminexB/static/frontend/assets/tag-BJgrK9TQ.js`
- `ZaminexB/static/frontend/assets/target-B6padFdL.js`
- `ZaminexB/static/frontend/assets/trash-2-ZQhuTksL.js`
- `ZaminexB/static/frontend/assets/upload-tgRNfVOR.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-s4nnu_zs.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BMITvv3P.js`
- `ZaminexB/static/frontend/assets/useRoles-C_4Yy6Wm.js`
- `ZaminexB/static/frontend/assets/user-round-bCacUhsa.js`
- `ZaminexB/static/frontend/assets/x-BQH83ZK5.js`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-swBA2mjW.js`
- `ZaminexB/static/frontend/assets/ActionMenu-Btjzu2Bn.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-TNiML9ki.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CMMpahUC.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Bcyzp_zo.js`
- `ZaminexB/static/frontend/assets/App-B1zAXh1q.js`
- `ZaminexB/static/frontend/assets/AreaChart-BDfspfIe.js`
- `ZaminexB/static/frontend/assets/AttributesPage-I44lsFyB.js`
- `ZaminexB/static/frontend/assets/Badge-CV8gB7YR.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BKBxNwGO.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CxmYGLhe.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BJaB430p.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-B8PSduO8.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CzCJdI8v.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-D2KNbsZz.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-ZWk-FRNJ.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BEemo0cj.js`
- `ZaminexB/static/frontend/assets/CrmPages-C5WEyGQq.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DuGdMI5l.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-8AOvG0T-.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-M7pFi3dx.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DgFURaZC.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-Da8Xf_Q-.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BQ48nLbk.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-TmELlC2K.js`
- `ZaminexB/static/frontend/assets/Input-CN1D2Vuc.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-8HcrN9cD.js`
- `ZaminexB/static/frontend/assets/KpiCard-Pp5e-ThY.js`
- `ZaminexB/static/frontend/assets/LocationSelect-BOZsnxEx.js`
- `ZaminexB/static/frontend/assets/LoginPage-DgB9QhZX.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B7gX6xPQ.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-B7Fr9vkh.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-C2Q2WnYp.js`
- `ZaminexB/static/frontend/assets/PageHeader-CMI4waQH.js`
- `ZaminexB/static/frontend/assets/Pagination-C9uqEtCh.js`
- `ZaminexB/static/frontend/assets/PieChart-BDNYTkgW.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BbuxoH3b.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DgyBvMDs.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CC_d3ss7.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-B-J275bf.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BFEM1zEm.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-Dyj0pza3.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BsKUFuqU.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BilND4jS.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DIbGCxtz.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-ZkRPG58S.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Dc4jqR4h.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-ByTQjui1.js`
- `ZaminexB/static/frontend/assets/RadarChart-Bb2nqVpe.js`
- `ZaminexB/static/frontend/assets/SelectField-BBhNVTIa.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CxNtUNRo.js`
- `ZaminexB/static/frontend/assets/StatusBadge-cQVzy7b1.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CI0GCskR.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Be77kk_Z.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CtehPKp4.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-FFFibA86.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Cs1-U1jN.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BpUoJM0s.js`
- `ZaminexB/static/frontend/assets/YAxis-kaAqqCy2.js`
- `ZaminexB/static/frontend/assets/archive-BCwGW9ot.js`
- `ZaminexB/static/frontend/assets/arrow-left-YNE1X0p6.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CrUsGjxl.js`
- `ZaminexB/static/frontend/assets/building-t35RJQiN.js`
- `ZaminexB/static/frontend/assets/chevron-up-BLE_4BDN.js`
- `ZaminexB/static/frontend/assets/circle-alert-CzOZYcTE.js`
- `ZaminexB/static/frontend/assets/clock-3-CkAFTSFp.js`
- `ZaminexB/static/frontend/assets/clock-CGblCJq2.js`
- `ZaminexB/static/frontend/assets/download-WTd4cLV0.js`
- `ZaminexB/static/frontend/assets/eye-DfFWqYEU.js`
- `ZaminexB/static/frontend/assets/funnel-BMLylV_t.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Cy62lZwr.js`
- `ZaminexB/static/frontend/assets/history-BK5B5Xat.js`
- `ZaminexB/static/frontend/assets/image--SpYVNhv.js`
- `ZaminexB/static/frontend/assets/index-DzeiFoAE.js`
- `ZaminexB/static/frontend/assets/layers-BI5PaoPT.js`
- `ZaminexB/static/frontend/assets/leaflet-BWwfcU_u.js`
- `ZaminexB/static/frontend/assets/list-oJrSLg_-.js`
- `ZaminexB/static/frontend/assets/loader-circle-CvDZ1U-i.js`
- `ZaminexB/static/frontend/assets/mail-3vaU3cFU.js`
- `ZaminexB/static/frontend/assets/main-BZK388Wb.css`
- `ZaminexB/static/frontend/assets/main-CTEPRkog.js`
- `ZaminexB/static/frontend/assets/message-square-DrB9300Z.js`
- `ZaminexB/static/frontend/assets/pageQuery-DPqQgNuV.js`
- `ZaminexB/static/frontend/assets/pen-COS1sv6F.js`
- `ZaminexB/static/frontend/assets/phone-CoNhrZj2.js`
- `ZaminexB/static/frontend/assets/refresh-cw-Cvb_MLwk.js`
- `ZaminexB/static/frontend/assets/ruler-_8PBKQ_z.js`
- `ZaminexB/static/frontend/assets/search-BQSLyBfw.js`
- `ZaminexB/static/frontend/assets/send-awirAH5t.js`
- `ZaminexB/static/frontend/assets/smartphone-BFxzGtkG.js`
- `ZaminexB/static/frontend/assets/sparkles-CyQS8-RV.js`
- `ZaminexB/static/frontend/assets/tag-CKEGwnGh.js`
- `ZaminexB/static/frontend/assets/target-64cx61Q-.js`
- `ZaminexB/static/frontend/assets/trash-2-ca1BTvh3.js`
- `ZaminexB/static/frontend/assets/upload-CMS_zHYr.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-niPobH4S.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-C56zhEcU.js`
- `ZaminexB/static/frontend/assets/useRoles-CbwINEIk.js`
- `ZaminexB/static/frontend/assets/user-round-9uNKXd6m.js`
- `ZaminexB/static/frontend/assets/x-Ch-u9ifu.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

بررسی نهایی `manage.py check` محیط اصلی پس از build نیز بدون ایراد موفق شد.
