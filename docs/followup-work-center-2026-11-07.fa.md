# اصلاح پیگیری، وظیفه و کشوی اعلان — ۷ نوامبر ۲۰۲۶

## خواسته و رفتار نهایی

کاربر اصلاح یافته‌های قبلی، کشوی اعلان از سمت چپ، دسته‌بندی کارها و تفکیک کار شخصی و مأموریت مدیر، تعویق کار شخصی و حفظ اصول معماری فعلی را خواست. کشو جای پنجره کوچک را گرفته است؛ اعلان و کار/پیگیری دو بخش دارند. فیلتر موضوع، منشأ و زمان/وضعیت با APIهای موجود کار می‌کنند و دریافت کارها صفحه‌بندی دارد. پیوند هر موضوع رکورد دقیق را باز می‌کند؛ تعویق در جزئیات همان رکورد انجام می‌شود. انتخابگر، تاریخ، پنجره، پیام و رنگ از اجزای موجود استفاده می‌کنند؛ انیمیشن کشو reduced-motion را رعایت می‌کند.

پیگیری نتیجه واقعی می‌گیرد و اقدام بعدی با موعد آینده قابل ثبت است. تکمیل/تعویق/بایگانی با وظیفه دقیق مرتبط همگام می‌شوند؛ تطبیق عنوان برای تغییر گروهی حذف شد. بایگانی کار باز مرتبط را لغو و بازیابی وضعیت مناسب را برمی‌گرداند؛ حذف دائمی رکوردهای مرتبط مسدود است. اقدام نامعتبر پس از تکمیل پنهان است. مخاطب از انتخابگر موجود اشخاص انتخاب می‌شود یا نام آزاد دارد. ارتباط شخص و موضوع پس از ثبت ثابت است؛ عنوان در فرمان تراکنشی با وظیفه همگام می‌شود. وضعیت داشبورد «نیازمند اقدام» نام دقیق دارد و تکمیل/بایگانی از پیش‌نمایش فعال حذف‌اند.

وظایف دستی تازه منشأ manual و تولیدشده در گردش کار منشأ workflow دارند. تعویق شخصی فقط با مجوز سرور، تاریخ آینده و پس از موعد فعلی، دلیل و کنترل نسخه انجام می‌شود؛ مأموریت گردش کار از موعد مستقل وظیفه قابل تغییر نیست. اختیار مدیرکل مطابق کنترل سرویس حفظ شده است. منشأ self مقایسه سازنده با مسئول رکورد است؛ اختیار تغییر به کاربر جاری بستگی دارد. فیلترها از دامنه مجاز سرور عبور نمی‌کنند. منطق حوزه اشخاص از ContactViewSet به مالک مشترک موجود منتقل شد؛ مجوز تازه‌ای ایجاد نشد.

## دیتابیس و محدودیت داده قدیمی

دو migration افزایشی ساخته شد: tasks.0007 (سابقه تعویق و منشأ nullable) و followups.0010 (سازنده nullable، وظیفه دقیق OneToOne nullable، شخص nullable و وضعیت قبل از بایگانی). روی دیتابیس اصلی اعمال نشده‌اند. داده قدیمی بازنویسی یا بر اساس نام حدس زده نشد؛ پیگیری تاریخی بدون ارتباط دقیق، همگام‌سازی خودکار با وظیفه تاریخی ندارد. منشأ نامعلوم صریح است؛ وظایف قدیمی مبهم گردش کار محافظه‌کارانه تعویق نمی‌پذیرند. این محدودیت باقی است و رفع عمومی داده تاریخی ادعا نمی‌شود.

## راستی‌آزمایی واقعی

- ۷۶ آزمون متمرکز فرانت در ۱۱ فایل موفق؛ شامل کشو، مقصد دقیق، فیلتر، نتیجه واقعی، حفظ ورودی خطا، بایگانی، تعویق، شخص مرتبط و تاریخ تهران.
- lint و build نهایی موفق. خروجی کامل سورس جاری ساخته شد و شامل تغییرات قبلی مخزن هم هست؛ آن تغییرات به این درخواست نسبت داده نمی‌شوند.
- اجرای نهایی کل فرانت: ۷۱۲ موفق، ۴۵ ناموفق در ۱۹ فایل و ۴ خطای محیط آزمون؛ کل suite سبز نیست. فهرست شکست‌ها پایین ثبت است و همگی به این تغییر نسبت داده نمی‌شوند. اجرای اولیه پیش از پایان ادغام ۷۰۵ موفق و ۴۸ ناموفق داشت؛ نتیجه نهایی بالا مرجع است.
- ۳۰ آزمون رگرسیون بک‌اند نوشته شد؛ PostgreSQL در دسترس نبود و این آزمون‌ها اجرا نشدند. compile و check مدل‌ها موفق؛ makemigrations --check --dry-run تغییر ثبت‌نشده پیدا نکرد ولی بررسی تاریخچه دیتابیس به علت اتصال ناموفق بود. showmigrations دیتابیس اصلی نیز OperationalError داد؛ migration اجرا نشد و دیتابیس به SQLite تغییر نکرد.
- مرورگر به صفحه ورود رسید؛ نشست فعال در دسترس نبود. مشاهده کشوی جدید با حساب واقعی و آزمون زنده سه نقش انجام نشد. نتیجه DOM خودکار تأیید مرورگری نیست.
- بازبینی مستقل شش ایراد مهم ادغام را پیدا کرد؛ اصلاح و بازبینی دوباره، مورد بحرانی تازه‌ای در همان دامنه پیدا نکرد. این نتیجه جای آزمون PostgreSQL را نمی‌گیرد.
- اسکن Impeccable سه سطح تغییرکرده نتیجه [] داشت. ممیزی ایستای عمومی Premium در ریشه فرانت ۷۱ مورد (۷۰ violation و یک مالکیت نامشخص) گزارش کرد؛ انطباق کل پروژه ادعا نمی‌شود و برای سبزکردن آن قراردادها تغییر داده نشدند.

## انتقال و فعال‌سازی

نسخه برای استفاده عملیاتی هنوز آماده تأیید نیست: ابتدا اتصال PostgreSQL واقعی برقرار، برنامه migration بررسی و migrationها با ابزار معمول Django اعمال شوند؛ سپس آزمون‌های followup/task و اشخاص و بررسی دستی سه نقش اجرا شوند. سورس و خروجی ساخت هم‌نسخه منتقل و سرویس طبق روش پروژه بارگذاری شود. قبل از migration کد جدید به سرویس عمومی ارائه نشود. commit، push، restart و استقرار خارجی در این نوبت انجام نشد. وابستگی و تنظیم محیط تغییر نکردند.

## مسیر دقیق فایل‌های محصول و آزمون همین نوبت

- `ZaminexB/apps/crm/services/__init__.py`
- `ZaminexB/apps/crm/services/access.py`
- `ZaminexB/apps/crm/services/followup_workflow.py`
- `ZaminexB/apps/crm/views.py`
- `ZaminexB/apps/followups/models.py`
- `ZaminexB/apps/followups/serializers.py`
- `ZaminexB/apps/followups/views.py`
- `ZaminexB/apps/followups/tests.py`
- `ZaminexB/apps/followups/test_workflow_safety.py`
- `ZaminexB/apps/followups/migrations/0010_followup_archived_task_status_followup_created_by_and_more.py`
- `ZaminexB/apps/tasks/access.py`
- `ZaminexB/apps/tasks/models.py`
- `ZaminexB/apps/tasks/serializers.py`
- `ZaminexB/apps/tasks/views.py`
- `ZaminexB/apps/tasks/services.py`
- `ZaminexB/apps/tasks/test_reschedule_safety.py`
- `ZaminexB/apps/tasks/migrations/0007_task_reschedule_history.py`
- `ZaminexF/src/app/App.tsx`
- `ZaminexF/src/shared/lib/types.ts`
- `ZaminexF/src/shared/lib/workItems.ts`
- `ZaminexF/src/shared/lib/notificationTarget.test.ts`
- `ZaminexF/src/shared/components/NotifDrawer.tsx`
- `ZaminexF/src/shared/components/NotifDrawer.runtime.test.tsx`
- `ZaminexF/src/shared/components/workNavigation.runtime.test.tsx`
- `ZaminexF/src/shared/components/TaskDetailModal.tsx`
- `ZaminexF/src/shared/components/taskPostpone.runtime.test.tsx`
- `ZaminexF/src/features/tasks/pages/TasksWorkspacePage.tsx`
- `ZaminexF/src/features/tasks/pages/TasksKanban.tsx`
- `ZaminexF/src/features/tasks/pages/MyTasksPage.tsx`
- `ZaminexF/src/features/tasks/pages/taskCategorization.runtime.test.tsx`
- `ZaminexF/src/features/tasks/pages/linkedFollowupTaskActions.runtime.test.tsx`
- `ZaminexF/src/features/followups/pages/FollowUpsPage.tsx`
- `ZaminexF/src/features/followups/pages/FollowUpsPage.runtime.test.tsx`
- `ZaminexF/src/features/followups/components/CreateFollowUp.tsx`
- `ZaminexF/src/features/followups/components/CreateFollowUp.runtime.test.tsx`
- `ZaminexF/src/features/dashboard/AdminDashboard.tsx`
- `ZaminexF/src/features/dashboard/pages/ConsultantDashboard.tsx`
- `ZaminexF/src/features/dashboard/dashboardWorkPreview.runtime.test.tsx`
- `ZaminexF/src/styles/index.css`

دلیل گروه‌ها: بک‌اند CRM مالک فرمان، تولید وظیفه و حوزه مشترک اشخاص؛ followups مالک رکورد، قرارداد API و چرخه؛ tasks مالک منشأ و تعویق مجاز؛ App اتصال API/تازه‌سازی/صفحه‌بندی و خواندن قالب صحیح اعلان؛ اجزای مشترک و صفحات، نمایش و اقدام؛ فایل‌های test رگرسیون رفتار. آزمون متنی قدیمی drawer در notificationTarget.test با آزمون تعامل واقعی NotifDrawer و workNavigation جایگزین شد، تست‌های مقصد حفظ شدند.

فهرست دقیق ۲۲۵ دارایی ساخته/ویرایش/حذف‌شده خروجی در [manifest تغییر ساخت](followup-work-center-build-files-2026-11-07.txt) است. فایل محصولی حذف نشد؛ حذف‌های manifest خروجی هش‌دار ساخت هستند.

## شکست‌های اجرای کامل فرانت

- src/app/pageRegistry.test.ts > page registry > registers every navigation destination
- src/features/activity/notificationsRecordsFilters.runtime.test.tsx > NotificationsRecordsPage filter bar > persists the applied filters in the page address
- src/features/guide/guideContent.test.ts > guide content > documents every page that appears in the sidebar
- src/features/guide/guideContent.test.ts > guide content > documents pages that are not reachable from the sidebar
- src/features/crm/PropertyRegisterLead.runtime.test.tsx > property registration lead step > submits a lead source the server accepts for every option in the dropdown
- src/features/crm/PropertyRegisterLead.runtime.test.tsx > property registration lead step > repairs a stale draft that stored a lead source the server rejects
- src/features/crm/PropertyRegisterLead.runtime.test.tsx > property registration lead step > treats a deactivated range as no range and lets the consultant choose between several
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > renders server schemas when switching through six transaction types
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > does not guess fields from a transaction name when the server schema is absent
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > shows and submits required server amounts for FULL_MORTGAGE
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > shows and submits required server amounts for RENT
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > shows and submits required server amounts for SALE
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > keeps the completed approval step and lets the manager edit only the title
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > groups the amount in threes while typing and writes it in Persian words under the field
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > submits the grouped amount as an integer term
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > property registration listing step price fields > blocks the submit with a Persian message when a required amount is missing
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > requires confirmation before publishing a new listing
- src/features/crm/PropertyRegisterListing.runtime.test.tsx > ticks the last step only after the saved listing is returned by the server
- src/features/crm/PropertyRegisterPage.runtime.test.tsx > property registration form upload and review ordering > persists hierarchical location, uses map coordinates, and does not submit review until image retry succeeds
- src/features/crm/PropertyRegisterPage.runtime.test.tsx > prefills the lead owner's phone without replacing a saved phone (null)
- src/features/crm/PropertyRegisterPage.runtime.test.tsx > prefills the lead owner's phone without replacing a saved phone ()
- src/features/crm/PropertyRegisterPage.runtime.test.tsx > prefills the lead owner's phone without replacing a saved phone (09129998877)
- src/features/crm/contractComplete.runtime.test.tsx > hides plates for dastdarmi and omits them when saving
- src/features/crm/contractComplete.runtime.test.tsx > uses only server role policy for adding a partnership party
- src/features/crm/contractSettings.runtime.test.tsx > edits any selected version without JSON and saves only its configuration
- src/features/crm/inquiryInitialFlow.runtime.test.tsx > uses Persian reference labels instead of technical names in needs
- src/features/crm/inquiryIntroductionFlow.runtime.test.tsx > registers viewing and follow-up on the same introduction using real request ids
- src/features/crm/pipelinesConsultant.runtime.test.tsx > managerial operations pipeline > blocks direct component access for consultant without fetching case data
- src/features/crm/pipelinesConsultant.runtime.test.tsx > managerial operations pipeline > blocks direct component access for finance without fetching case data
- src/features/crm/pipelinesToolbar.runtime.test.tsx > operations pipeline toolbar > lands the team/mine switch at the left end of the toolbar with an icon per option
- src/features/crm/pipelinesToolbar.runtime.test.tsx > operations pipeline toolbar > keeps every scroll panel the containing block of its screen-reader text
- src/features/crm/sharedContacts.runtime.test.tsx > allows a new distinct person with the same phone
- src/features/crm/sharedContacts.runtime.test.tsx > creates the child separately and resets the form only after successful save
- src/features/crm/sharedContacts.runtime.test.tsx > accepts Persian mobile digits and keeps the explicit shared-phone choice
- src/features/crm/viewingsPage.runtime.test.tsx > offers only interested introductions without an existing viewing
- src/features/propertyFiles/propertyFilesExplore.test.ts > staff propertyFile explorer routes > wires sidebar navigation and browser history to an independent explore route
- src/features/settings/printLetterhead.runtime.test.tsx > renders contract configuration independently without settings tabs
- src/shared/lib/roleNavigation.test.ts > approved role navigation > uses the approved consultant layout
- src/shared/lib/roleNavigation.test.ts > approved role navigation > uses the approved range_manager layout
- src/shared/lib/roleNavigation.test.ts > approved role navigation > uses the approved admin layout
- src/shared/lib/themeBundle.test.ts > built theme bundle > keeps light only surface literals out of the bundle
- src/shared/lib/themeSurfaces.test.ts > theme aware colors > never hardcodes light surfaces without a token
- src/shared/lib/themeSurfaces.test.ts > theme aware colors > gives every soft chip surface a dark counterpart
- src/shared/lib/themeSurfaces.test.ts > theme aware colors > gives every colored text accent a dark counterpart
- src/shared/lib/themeSurfaces.test.ts > theme aware colors > keeps white text inside brand fills on a theme token
