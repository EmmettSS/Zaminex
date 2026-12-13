# رفع سراسری سطح فرم و مرز کنترل‌ها — ۱۵ نوامبر ۲۰۲۶

خواسته: کل فرانت برای مشکل تصویر کمیسیون بررسی و موارد هم‌خانواده اصلاح شود. این درخواست مجوز اصلاح محصول است و ادامه صرفِ گزارش UI/UX قبلی نیست. مرورگر طبق دستور کاربر اجرا نشد.

## نتیجه در سورس
- ۲۳ کاربرد Card layout که فرم/جزئیات/فهرست مستقل بودند به panel پیش‌فرض برگشتند؛ دو کامپوننت Card از نظر معنی variant تغییر نکردند.
- مرز کنترل از border-border تزئینی به border-input معنایی منتقل شد؛ زمینه ورودی روشن سفید شد تا فعال و قابل ویرایش دیده شود. مرز روشن #7c889b و تیره #71849e است. dark background ورودی #283242 حفظ شد.
- ورودی‌های مرکب دستیار تطبیق و فیلتر اعلان‌ها اصلاح شدند؛ جست‌وجوی comboboxها مرز/focus گرفت. در صفحه عمومی با زمینه تیره اختصاصی فقط مرز جست‌وجو/انتخاب نوع از white/10 به white/60 رفت تا هویت همان صفحه حفظ شود.
- جست‌وجوی مدیریت نوع/کاربری ملک className=pr-9 داشت که کل استایل Input مشترک را جایگزین می‌کرد؛ اکنون از prop رسمی icon و استایل کامل همان Input استفاده می‌کند.
- رنگ border عمومی کارت/جدول، متن، گردش کسب‌وکار، API، مجوز و ذخیره فرم‌ها تغییر نکردند.

## پوشش و محدودیت
فهرست استاتیک ۳۲۶ فایل محصول TS/TSX/CSS، ۴۶۶ کاربرد input/textarea/select/Input/UnifiedSelect و تمام ۲۶ Card layout استخراج شد. این شمارش پوشش مسیرهای اجرایی یا تأیید دیداری تمام صفحات نیست. ۱۰۵ recipe کنترل به border-input متصل شد؛ تغییر توکن موجود، مصرف‌کنندگان قبلی border-input را نیز پوشش می‌دهد.
سه layout باقی‌مانده با بررسی محتوا موجه‌اند: DealBehaviorManager ظرف کارت‌های پایه و مودال است؛ DealVersionBuilder گروه sectionهای قاب‌دار است؛ CommissionReceipt داخل WorkspaceDialog دارای bg-card و padding است. جست‌وجوی توکار CommandPalette/ذی‌نفع/چندانتخابی و قسمت‌های ساعت، ظرف بصری خودشان را دارند؛ Inputهای credential در Login مخفی‌اند. این موارد به فرم بدون قاب روی زمینه صفحه تعمیم داده نشدند.

آزمون سراسری جدید اجازه نمی‌دهد Card مستقل دوباره layout شود یا recipe دارای مرز و bg-input-background از توکن مرز کنترل خارج شود. آزمون عددی پالت نسبت حداقل ۳ را در برابر صفحه، کارت و زمینه کنترل می‌سنجد؛ تأیید کامل WCAG/دیداری نیست.

## فایل‌های محصول همین درخواست و دلیل
- `ZaminexF/src/app/components/ui/checkbox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/activity/pages/NotificationsRecordsPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/attributes/pages/AttributesPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/consultants/components/AddConsultantPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/consultants/components/EditConsultantPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/consultants/pages/ConsultantsPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/components/CaseListings.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/components/CommissionBeneficiaries.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/components/CommissionPolicies.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/components/ContactChoice.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/components/CrmUIKit.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/components/InquiryShareLink.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/components/MatchPanel.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/components/PropertyAppraiserPicker.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/components/PropertyVideoUpload.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/components/VersionedTermsFields.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/pages/ContractsPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/pages/CrmSettingsPage.tsx` — تکمیل وضوح سطح کنترل
- `ZaminexF/src/features/crm/pages/DealsPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/pages/PipelinesPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/districts/pages/DistrictsPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/followups/components/FollowUpDialog.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/properties/PropertiesPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/properties/components/AddPropertyWizard.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/properties/components/EditPropertyWizard.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/properties/pages/MyPropertiesPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/properties/pages/PropertyDetail.tsx` — بازگرداندن سطح 3 پنل مستقل؛ مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/property-types/pages/PropertyTypesPage.tsx` — استفاده درست از icon و استایل کامل Input مشترک
- `ZaminexF/src/features/propertyFiles/components/MatchAssistantDrawer.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/propertyFiles/components/PropertyFileDetailModal.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/propertyFiles/components/PropertyListingForm.tsx` — بازگرداندن سطح 1 پنل مستقل
- `ZaminexF/src/features/propertyFiles/components/StatusChangeModal.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/propertyFiles/pages/PropertyFilesPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/propertyFiles/pages/PublicPropertyFileDetailPage.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/propertyFiles/pages/PublicPropertyFilesPage.tsx` — تقویت مرز کنترل روی hero تیره
- `ZaminexF/src/features/settings/components/CRMEntrySettings.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/settings/components/SmsSettings.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/settings/components/SystemNotificationsSettings.tsx` — بازگرداندن سطح 2 پنل مستقل
- `ZaminexF/src/features/settings/pages/SettingsPage.tsx` — بازگرداندن سطح 2 پنل مستقل؛ مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/tasks/pages/TasksKanban.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/tickets/components/PropertyTicketModal.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/features/tickets/pages/TicketsPage.tsx` — بازگرداندن سطح 2 پنل مستقل؛ مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/AdminPasswordChangeModal.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/NotifDrawer.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/Pagination.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/PasswordResetModal.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ReviewReasonModal.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/content/TiptapEditor.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/ActivityUserCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/AttributeCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/CategoryCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/CityCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/ConsultantCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/ContactCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/DealTypeCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/DealTypeListCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/DistrictCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/DynamicAttributeFields.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/DynamicSearchFilters.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/Foundation.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/Input.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/JalaliDateInput.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/LocationSelect.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/MultiConsultantCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/MultiPropertyCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/PriceRangeFilter.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/PropertyCombobox.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/PropertyMapPicker.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/SelectField.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/Time24Input.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/UnifiedSelect.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/shared/components/ui/UtmCoordinateInput.tsx` — مرز خوانای کنترل/جست‌وجو با توکن مشترک
- `ZaminexF/src/styles/theme.css` — زمینه و توکن مرز کنترل با کنتراست عددی قابل بررسی.

## آزمون و مستندات
- `ZaminexF/src/shared/lib/themePalette.test.ts` — آزمون کنتراست مرز کنترل در دو پالت.
- `ZaminexF/src/shared/lib/formSurfaces.test.ts` — guard سراسری سطح کارت و recipe کنترل‌ها؛ فایل تازه.
- `DESIGN.md` — ثبت تصمیم پایدار و مسیر مالکیت توکن به کامپوننت.
- `docs/superpowers/plans/2026-11-15-form-surface-repair.md` — برنامه اجرای درخواست؛ فایل تازه.
- `docs/WORK-STATUS.fa.md` و `docs/DEVELOPER-HANDOFF.fa.md` — وضعیت جاری و تحویل افزایشی.
- همین گزارش و `docs/data/form-surface-repair-2026-11-15.json` — مسیر دقیق تغییرها و SHA256 خروجی build.

## انتقال
منبع و کل `ZaminexB/static/frontend/` باید هم‌نسخه منتقل شوند. build حاوی تغییرهای قبلی workspace و تغییر هم‌زمان یادآور قرار نیز هست؛ این‌ها متعلق به این درخواست نیستند. App.tsx و appointmentReminders.ts/test.ts که هم‌زمان تغییر کرده‌اند ویرایش این کار نیستند. DB، migration، وابستگی، تنظیم سرویس، restart، commit/push و استقرار بیرونی این درخواست ندارد. مرورگر/پذیرش دستی انجام‌نشده و با کاربر است.

## نتیجه بررسی‌ها
نتیجه واقعی نهایی:

### بررسی نهایی واقعی
- آزمون قرمز اولیه: ۴ شکست/۳۲ موفق؛ شکست‌ها مرز شفاف/کم‌کنتراست و سطح layout و recipeهای ضعیف بودند. پس از اصلاح ۳۶/۳۶ موفق.
- هدفمند نهایی: ۸ فایل، ۷۱/۷۱ موفق در ۱۹٫۸۸ثانیه؛ Input، UnifiedSelect، ساعت، تاریخ در مودال، کمیسیون، نوع ملک و دو guard سراسری. اجرای هدفمند قبلی یک timeout در اسکن AST داشت؛ با کنارگذاشتن فایل‌هایی که اصلاً توکن ورودی ندارند سرعت اسکن اصلاح شد، حد تست کم یا زیاد نشد.
- کل فرانت: ۲۰۷ فایل، ۱۳۳۳ آزمون؛ ۱۳۲۴موفق/۹شکست در۲۰۳٫۳۹ثانیه. مجموعه سبز نیست.
- مقایسه نسخه قبل: همان ۸ فایل ناموفق روی snapshot پیش از این درخواست، ۶۵موفق/۸شکست داشتند؛ ۸ شکست جاری از قبل تکرار شدند. شکست افزوده contractComplete به مهلت۵ثانیه خورد؛ اجرای مستقل سورس فعلی همان فایل ۳۴/۳۴ در۳۹٫۴۸ثانیه موفق بود. تست‌ها حذف/skip نشدند.
- build تحویل شامل lint کامل خروج۰؛ Vite۳۱٫۶۶ثانیه موفق با هشدار chunk بزرگ. lint مستقل فایل guard نیز موفق. ۱۲۷ فایل خروجی ساخته شدند؛ فهرست وSHA256 درmanifest است.
- 21st review پیش/پس:۱۱۰error/۴۹warning؛۲۵۲→۲۵۳suggestion،صفرsignatureتازه؛ یک تکرار از همان قاعده overflow قاب موجود است. این auditسبز نیست و یافته‌های عمومی نامرتبط برای این درخواست اصلاح نشده‌اند.
- مرورگر، تست بک‌اند، DB/migration، SMS، استقرار بیرونی، commit/push و restart اجرا نشدند.

شکست‌های کل مجموعه، با نام واقعی:
- `src/app/pageAccessGuard.runtime.test.tsx` — page access guard keeps the operations pipeline address and its board for the admin
- `src/features/crm/contractArticleEditor.runtime.test.tsx` — updates generated prose live, preserves edits, and confirms regeneration
- `src/features/crm/contractComplete.runtime.test.tsx` — keeps source tabs free of legacy general forms and duplicate subject fields
- `src/features/crm/contractsGrouping.runtime.test.tsx` — offers separate specific terms and payment details and translates the family label
- `src/features/crm/inquiryApplicant.runtime.test.tsx` — inquiry registration applicant picker offers the applicant as a searchable picker with each person listed once
- `src/features/crm/inquiryApplicant.runtime.test.tsx` — inquiry registration applicant picker submits the chosen applicant id to the inquiries endpoint
- `src/features/guide/guideContent.test.ts` — guide content documents every page that appears in the sidebar
- `src/features/settings/settingsTabs.runtime.test.tsx` — SettingsPage inline tabs integration renders workflow settings and deal types directly inside SettingsPage via AppRouter without leaving Settings tabs
- `src/shared/lib/themeSurfaces.test.ts` — theme aware colors gives every colored text accent a dark counterpart

تطبیق اثرانگشت نهایی build با سورس: 1 عدم‌تطابق؛ فهرست درmanifest. این بررسی فایل‌های واردشده بهbundle است، نه تمام مسیرهای اجرا.


### تکمیل همگام‌سازی خروجی همین درخواست
پس از build تحویل، گفتگوی هم‌زمان `ZaminexF/src/features/crm/pages/CrmSettingsPage.tsx` را بازچینی کرد؛ تغییرهای چیدمان/متن و import تاریخ در آن به این درخواست منتسب نیستند. سهم این کار مرز کنترل بود؛ نسخه تازه صفحه همان `inputCls` اصلاح‌شده مشترک را استفاده می‌کند. برای همگام‌سازی، Vite build نهایی دوباره خروج۰در۳۷٫۴۱ثانیه داشت؛ lint هدفمند همین صفحه خروج۰و guard/paletteنهایی۳۶/۳۶در۵٫۴۱ثانیه موفق بود. عدم‌تطابق اثرانگشت نهایی درلحظه بررسی: 0. این یادداشت نتیجه میانی عدم‌تطابق یک فایل را به‌روز می‌کند؛ کلsuiteدوباره اجرا نشد و نتیجه۱۳۲۴/۹همان اجرای مستند بالاست.

شمار خروجی build آخر پس از همگام‌سازی تغییر هم‌زمان ۱۲۶فایل است؛ عدد۱۲۷بالا مربوط به buildپیش از آن بود. manifestنهایی دقیقاً۱۲۶مسیر باSHA256دارد.
