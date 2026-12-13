# هماهنگی معامله، رنج، نیاز و گردش‌ها — ۲۳ نوامبر ۲۰۲۶

درخواست کاربر نمونه‌محور نیست: همه مسیرهای وابسته به نوع معامله/بودجه/رنج/مسئول/محدوده داده بررسی و ناسازگاری تأییدشده اصلاح شوند. تصمیم صریح تازه: مشاور فقط در محدوده رنج‌های خودش درخواست ثبت کند. مجوز مؤثر عملیات همچنان جداگانه لازم است؛ عضویت جای مجوز نیست. نوع معامله و محله باید در همان رنج پوشش داشته باشند، نه ترکیب پوشش دو رنج. مدیر شرکت فقط با مجوز عملیات در قلمرو مدیریتی کار می‌کند. مرورگر ممنوع و سرور کاربر تغییر نمی‌کند.

طرح اجرا: سیاست مرکزی پوشش ثبت و گزینه‌های ثبت برای فرم‌ها؛ کنترل در سرویس برای درخواست مستقیم؛ نیاز و بودجه مستقل هر نوع معامله با پاک‌سازی ناسازگار هنگام تغییر نوع؛ تنها یک معامله مجاز به صورت متن معنادار؛ بررسی موازی عرضه/تطبیق/معرفی و فهرست/ارجاع/کار/اعلان؛ آزمون‌های نقض قلمرو و لغو مجوز و شواهد جدا. جست‌وجوی عمومی عرضه مجاز با محدودیت **ثبت** مشاور اشتباه گرفته نمی‌شود.

| مسیر | وضعیت شروع | اقدام |
|---|---|---|
| گزینه و ثبت متقاضی/ویرایش نیاز | در حال انجام | پوشش مرکزی + گزینه وابسته + بودجه/شرط متناسب |
| ثبت/ویرایش عرضه و ملک | در حال بررسی | کنترل پوشش عملیات در سرور و فرم |
| جست‌وجو/تطبیق/معرفی/معامله | در حال بررسی مستقل | دامنه عمومی خواندن از اختیار عملیات جدا |
| کارتابل/فهرست/گزارش | در حال بررسی مستقل | مجوز عملیات + قلمرو رابطه‌ای |
| وظیفه/پیگیری/اعلان | در حال بررسی مستقل | مسئول/قلمرو و لغو مجوز |

این سند زنده است؛ هیچ ردیف بررسی‌نشده تمام‌شده نیست. نتایج و فایل‌های دقیق در ادامه افزوده می‌شوند.


## نتیجه اصلاح‌های اجراشده

این کار اصلاح نمونهٔ متقاضی نیست؛ وابستگی‌های مشترک در مسیرهای زیر تغییر کرده‌اند. مشاهده دستی/مرورگر طبق دستور کاربر انجام نشده است.

| مسیر | رفتار اصلاح‌شده | شاهد |
|---|---|---|
| ثبت و ویرایش نیاز | مجوز مستقل عملیات؛ نوع معامله و هر محله در همان رنج فعال؛ نبود پوشش یا آماده‌نشدن گزینه‌ها مانع ثبت؛ انتخاب یگانه بدون انتخاب‌گر اضافی | test_registration_coverage، inquiryRegistrationCoverage، NeedsEditorCoverage |
| بودجه و شروط | سیاست نسخه ذخیره‌شده؛ نمایش فیلد و واحد مناسب؛ پیش‌پرداخت و درصد سهم؛ حذف مقادیر ناسازگار هنگام تغییر معامله؛ اعتبارسنجی درخواست مستقیم | test_preference_budget_snapshot، NeedsHistoricalPolicy، NeedsExtraFinancialLimits |
| نیاز قدیمی خارج از رنج | ردیف بدون تغییر حفظ می‌شود؛ تغییر یا حذف آن و دستکاری شروط/فراداده ممنوع است | foreign-legacy-final.log |
| ملک | ثبت/ویرایش و تکمیل کارشناسی فقط با محله مجاز؛ عدم دریافت گزینه برای عملیات فاقد مجوز | PropertyWizardCoverage و آزمون‌های ثبت ملک |
| عرضه | گزینه معامله با محله همان ملک سنجیده می‌شود؛ کنترل سرور و فرم؛ جست‌وجوی عمومی از اختیار ثبت جداست | test_supply_search_consistency، PropertyListingForm |
| تطبیق | مبلغ و شرط از نگاشت نسخه عرضه خوانده می‌شود؛ ستون قدیمی نامرتبط و نبود نگاشت، بودجه را بی‌اثر نمی‌کند | test_registration_coverage |
| کارتابل و فهرست | رنج، مسئول و معامله روی همان ارجاع فعال اعمال می‌شوند؛ مجوز inquiry.view مستقل؛ گزینه‌های فیلتر از داده مجاز کارتابل | test_pipeline_filter_consistency، test_flow_scope_consistency، آزمون‌های PipelinesPage |
| وظیفه | عنوان مدیر به‌تنهایی مجوز اقدام تولید نمی‌کند | test_flow_scope_consistency |
| اعلان | فهرست، شمارنده و خواندن با مجوز و قلمرو جاری شیء کنترل می‌شوند؛ لغو مجوز/تغییر مسئول/غیرفعال‌شدن ارجاع دوباره سنجیده می‌شود | notifications/tests/test_current_scope.py؛ مجموعه کامل اعلان۵۱/۵۱ |
| درخواست گزینه ثبت | مسیر تازه registration-options در کنترل مشترک پیش از ارسال ثبت شد؛ صرف scope.view مجوز آن نیست | preflight-red.log و preflight-green.log؛۴۷/۴۷ |
| ترک ثبت متقاضی | مشخصات تماس نوشته‌شده نیز تغییر ذخیره‌نشده محسوب می‌شود؛ خطای ذخیره آن را پاک نمی‌کند | inquiryContactDraftGuard |

## هم‌زمانی و حدود ادعا

کار مستقل «جداسازی کارشناسی و مسئولیت عرضه» در همین پوشه در حال اجراست. سیاست تازه supply_access متعلق به آن کار است؛ در این نوبت بازگردانده نشد. آزمون‌های خواندن عرضه با تصمیم تازه تطبیق یافتند: مسئول قدیمی به‌تنهایی اختیار ندارد، ارجاع/مسئول فعلی و پوشش جاری باید معتبر باشند. تغییرهای قدیمی و هم‌زمانِ کل worktree به این کار نسبت داده نمی‌شوند.

برای اعلان‌های تاریخی ناشناخته غیرمالی که پیوند استاندارد شیء ندارند، سیاست قبلیِ مخاطب حفظ شده؛ اعلان مالی ناشناخته بدون اثبات قلمرو برای همه نقش‌ها مخفی است. ارسال‌شده‌های پیامک قابل پس‌گرفتن نیستند. این بررسی اثبات پوشش دیداری همه صفحات/نقش‌ها یا سلامت کل بک‌اند نیست. اجرای گسترده‌تر قدیمی flow با۱۴ شکست یکسان در baseline مقایسه شد؛ شاهد comparison.txt حفظ شده و نتیجه آن موفق گزارش نمی‌شود.

بررسی‌های نهایی ترکیبی و ساخت در ادامه همین سند ثبت می‌شوند؛ تنها نتیجه اجراشده معتبر است.


## فهرست دقیق منبع‌ها و شاهد تحویل

فایل‌های مشترک شامل تغییرهای موازی‌اند؛ این فهرست صرفاً سهم مرتبط همین کار را بیان می‌کند. hash snapshot و شرح دقیق هر سهم در main-source-files.json و source-files.json دو زیرکار نگهداری شده است.

- `ZaminexB/apps/crm/serializers.py` — Only InquiryPreferenceSerializer additions: read-only pinned budget_policy and deal_type_name. Other changes may be concurrent.
- `ZaminexB/apps/crm/services/access.py` — Earlier scoped_property_file_queryset route-authority implementation; subsequently superseded by concurrent approved supply_access policy. Current hash includes later owners changes; do not attribute entire current file to this subtask.
- `ZaminexB/apps/crm/services/inquiry_budget.py` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexB/apps/crm/services/inquiry_workflow.py` — Only _unchanged_saved_need and early foreign/inactive preservation path; existing current policy validation is parent work.
- `ZaminexB/apps/crm/services/pipeline_board.py` — Inquiry permission selection; independent route range/type/responsible filters and authorized board filter candidates.
- `ZaminexB/apps/crm/services/registration_policy.py` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexB/apps/crm/services/supply_workflow.py` — Narrow change in explore_listings_queryset: reuse available_supply and available_routed_supply.
- `ZaminexB/apps/crm/tests/test_flow_scope_consistency.py` — Seven regression tests for pipeline inquiry permission, stage scope, permission revocation and reschedule flags.
- `ZaminexB/apps/crm/tests/test_listing_route_read_scope.py` — Route authority regressions; reconciled with latest approved supply_access policy, including legacy adoption and stale scalar/route mismatch.
- `ZaminexB/apps/crm/tests/test_pipeline_filter_consistency.py` — Eight regression tests for independent route range/type/responsible correlation and scoped candidates.
- `ZaminexB/apps/crm/tests/test_preference_budget_snapshot.py` — Regression: archived saved version policy remains exposed and read-only.
- `ZaminexB/apps/crm/tests/test_registration_coverage.py` — Only legacy custom-condition preservation fixture and rejection of condition removal/metadata mutation in existing foreign-row test.
- `ZaminexB/apps/crm/tests/test_supply_search_consistency.py` — Supply search hold/routing regressions and property composite listing-scope regression.
- `ZaminexB/apps/crm/views.py` — Only IntroductionViewSet and ViewingViewSet scope changes: managed ranges and assigned-viewing relationship. Other sections are shared concurrent work.؛ Narrow change in PropertyCrmViewSet.listings GET: filter files through scoped_property_file_queryset.
- `ZaminexB/apps/listings/tests_inquiry_explorer_grants.py` — Regression coverage for manager/nonmanager inquiry grant denial before read and granted out-of-scope rejection.
- `ZaminexB/apps/listings/views.py` — Require inquiry.view before inquiry-context explorer list/detail reads; preserve data-scope checks.
- `ZaminexB/apps/notifications/tests/test_current_scope.py` — رگرسیون لغو مجوز، تغییر مسئول و ناسازگاری ارجاع؛ فایل تازه
- `ZaminexB/apps/notifications/tests/test_delivery_regressions.py` — مجوز صریح فقط در fixture آزمون پیگیری؛ بدون تغییر مجوز محصول
- `ZaminexB/apps/notifications/views.py` — اعمال کنترل مشترک در فهرست، شمارنده و خواندن و حذف cache فاقد اعتبار قلمرو
- `ZaminexB/apps/notifications/visibility.py` — کنترل مرکزی مجوز و قلمرو جاری اعلان شناخته‌شده؛ فایل تازه
- `ZaminexB/apps/properties/views.py` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexB/apps/tasks/serializers.py` — Reschedule flags require effective task/followup permission rather than manager-name bypass.
- `ZaminexF/src/features/crm/PropertyRegisterAssignment.runtime.test.tsx` — Successful registration-options metadata in existing assignment request fixtures.
- `ZaminexF/src/features/crm/PropertyRegisterLead.runtime.test.tsx` — Successful registration-options metadata in relevant request fixtures while preserving denied-permission cases.
- `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx` — Successful registration-options fixture for shared listing form tests.
- `ZaminexF/src/features/crm/PropertyRegisterPage.runtime.test.tsx` — Explicit authorized case.appraise grant and successful registration-options metadata for appraisal fixtures.
- `ZaminexF/src/features/crm/components/InquiryNeedsSummary.tsx` — Only pinned budget mapping and saved type-name fallback. Financial limits are supply-agent work.؛ Pass published terms schema fallback to central budgetLabel; flow agents earlier pinned mapping/name changes are not attributed here.
- `ZaminexF/src/features/crm/components/NeedsDistrictPicker.tsx` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexF/src/features/crm/components/NeedsEditor.tsx` — Only saved budget_policy/deal_type_name row transport, pinned mapping/title fallback, reset on type change. Financial limits are supply-agent work.؛ Extra down_payment/owner_share financial_limits state, payload, blank detection, validation, pinned-schema fields and incompatible-target clearing. Flow agents prior budget_policy/name additions are not attributed here.
- `ZaminexF/src/features/crm/components/NeedsEditorCoverage.runtime.test.tsx` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexF/src/features/crm/components/NeedsExtraFinancialLimits.runtime.test.tsx` — Presale/share fields, Persian serialization, switch clearing, ordering and bounds, pinned schema summaries/editor, integer precision and blank omission.
- `ZaminexF/src/features/crm/components/NeedsHistoricalPolicy.runtime.test.tsx` — Three regressions for archived/nonselectable saved budget rendering.
- `ZaminexF/src/features/crm/contractArticleEditor.runtime.test.tsx` — Only lazy editor readiness timeout10000 and first test timeout15000; existing findByRole change was already present.
- `ZaminexF/src/features/crm/inquiryApplicant.runtime.test.tsx` — Replace unspecified permissions with explicit granted fixture; registration metadata and singleton expectations.
- `ZaminexF/src/features/crm/inquiryContactDraftGuard.runtime.test.tsx` — Contact-only, phone-only, description-only, existing-person-only unsaved navigation and successful/failed create regressions.
- `ZaminexF/src/features/crm/inquiryInitialFlow.runtime.test.tsx` — Explicit granted rendering and registration metadata; singleton selection expectations and explicit dirty needs action.
- `ZaminexF/src/features/crm/inquiryInitialLayout.runtime.test.tsx` — Explicit grants/metadata, singleton expectations, no-own-coverage denial, preserve incomplete-need validation with two-type fixture.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx` — Registration-options metadata for authorized needs revisit and related flow fixtures; preserve deliberate restricted providers.
- `ZaminexF/src/features/crm/inquiryReceptionVisibility.runtime.test.tsx` — Explicit granted rendering and valid registration metadata for historical visibility scenarios.
- `ZaminexF/src/features/crm/inquiryRegistrationCoverage.runtime.test.tsx` — Runtime coverage of same-range pairs, singleton, missing coverage, failed metadata, and manager without create grant.
- `ZaminexF/src/features/crm/inquirySixFixes.runtime.test.tsx` — Valid registration-options metadata in authorized behavior fixtures.
- `ZaminexF/src/features/crm/inquiryStageSimplification.runtime.test.tsx` — Registration metadata and two-type fixture retaining initial missing-type validation.
- `ZaminexF/src/features/crm/lib/commercialDomain.ts` — Optional saved budget_policy/deal_type_name fields on InquiryPreference. Other changes may be concurrent.؛ Append extra configured limits centrally in budgetLabel with optional schema fallback. Flow agents prior preference type additions are not attributed here.
- `ZaminexF/src/features/crm/lib/dealBehavior.ts` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexF/src/features/crm/lib/financialLimits.ts` — Shared noncore financial target metadata and precise Persian summary formatting; exclude commission_base.
- `ZaminexF/src/features/crm/lib/pipelineDomain.ts` — Optional typed filter_options board response.
- `ZaminexF/src/features/crm/lib/registrationCoverage.ts` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` — Only successful-create contact/selection/description resets and contact-aware InquiryDraftGuard dirty predicate; parent coverage/source edits are not attributed here.
- `ZaminexF/src/features/crm/pages/PipelinesPage.tsx` — Consume board candidates; remove separate directories; hide nonmeaningful/unsupported controls and clear filters.
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexF/src/features/crm/pipelinesConsultant.runtime.test.tsx` — Server candidate fixtures and expectations for removed staff-directory request.
- `ZaminexF/src/features/crm/pipelinesToolbar.runtime.test.tsx` — Regression: board candidates require no staff/scope/deal-type directory requests.
- `ZaminexF/src/features/crm/workflowPolicy.runtime.test.tsx` — Explicit inquiry read/manage grants and valid registration metadata for historical inquiry reception fixture.
- `ZaminexF/src/features/properties/components/AddPropertyWizard.tsx` — Use registration-filtered location tree; enforce coverage in location-step and draft submission; status/retry feedback.
- `ZaminexF/src/features/properties/components/EditPropertyWizard.tsx` — Use registration-filtered location tree and require valid covered district before progressing/submitting.
- `ZaminexF/src/features/properties/components/PropertyWizardCoverage.runtime.test.tsx` — Direct Add/Edit filtering and metadata-failure regressions plus correction of out-of-coverage existing district.
- `ZaminexF/src/features/properties/components/usePropertyRegistrationLocations.ts` — Shared direct-property registration metadata loader, effective operation grant gate, filtered location tree, district validation and retry.
- `ZaminexF/src/features/properties/pages/PropertyDetail.tsx` — Pass property districtId into shared listing form; later concurrent property-detail changes are not attributed here.
- `ZaminexF/src/features/propertyFiles/components/CreatePropertyFileWizard.tsx` — Pass selected property districtId into shared listing form; later concurrent wizard changes are not attributed here.
- `ZaminexF/src/features/propertyFiles/components/PropertyListingForm.tsx` — Narrow registration-options loading, fail-closed same-range deal/district filtering and submit validation; propertyDistrictId prop. Later concurrent supply-responsibility edits are not attributed here.
- `ZaminexF/src/features/propertyFiles/propertyListingForm.runtime.test.tsx` — Registration metadata fixtures and same-range pair, missing district, failed-coverage regressions.
- `ZaminexF/src/shared/lib/requestPermissions.test.ts` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `ZaminexF/src/shared/lib/requestPermissions.ts` — سیاست مرکزی/اتصال پوشش ثبت، بودجه یا آزمون مربوط؛ شرح رفتار در جدول بالا.
- `docs/data/supply-consistency-2026-11-23/supply_test_settings.py` — Isolated disposable PostgreSQL test configuration created for this subtask; no main database target.

خروجی ساخت زیر ZaminexB/static/frontend است؛ manifest دقیق مسیر/hash و تغییرهای خروجی در assets-after.json و assets-changes.json همین پوشه شواهد اصلی ثبت می‌شود. منبع حذف نشده است. schema/migration، وابستگی، مجوز کارکنان و تنظیمات اصلی تغییر مستقیم نکرده‌اند.


## بررسی‌های واقعی نهایی

- بک‌اند ترکیبی: **۱۳۳/۱۳۳ موفق** در۱۱۵٫۴۷۳ثانیه؛ `backend-final.log`، PostgreSQL موقت55484، بدون DB اصلی. شامل ثبت/بودجه/ارجاع/اعلان/کارتابل/جست‌وجو/خواندن عرضه است؛ کل بک‌اند اجرا نشده است. هشدار tokenizer فارسی محیط موقت باقی بود.
- مجوز درخواست گزینه ثبت: **۴۷/۴۷** در۲فایل؛ preflight-green.log؛ پیش از اصلاح۷ آزمون جدید شکست داشتند.
- بازاجرای۶فایل رابط مرتبط: **۵۰/۵۰ موفق**؛ affected-recheck.log؛ با۲worker و مهلت۱۵ثانیه. بررسی‌های موفق دیگر در پوشه‌های مستقلِ supply-consistency، flow-consistency و notification-scope-consistency حفظ شده‌اند؛ تعدادها هم‌پوشان‌اند و جمع نمی‌شوند.
- build نهایی شامل lint موفق؛۲۵٫۲۰ثانیه build، هشدار chunk بیش از۵۰۰کیلوبایت باقی است. build-source-check.json تطبیق hash۲۹۰منبع build با فایل جاری را با صفر اختلاف ثبت می‌کند. فایل‌های خروجی/hash و تغییر نسبت به snapshot آغاز در assets-after.json و assets-changes.json.
- اجرای گسترده رابط با زمان پیش‌فرض: **۱۷۴۵موفق و۲۱شکست در۲۵۸فایل**، full-frontend-final.log. تعداد زیادی timeout۵ثانیه‌ای و چند انتظار قدیمی مجوز/ناوبری در snapshot هم‌زمان داشت؛ موفقیت۵۰بازاجرای مرتبط جای موفقیت کل مجموعه نیست. بازاجرای گسترده با۲worker/مهلت۱۵ثانیه در full-frontend-stable.log ثبت می‌شود و نتیجه مستقل آن ملاک خواهد بود.
- py_compile چهار سرویس اصلی و diff-check بخش‌های اصلی موفق. مرورگر/تأیید دیداری/پیامک واقعی/استقرار/commit/push انجام نشده‌اند.

خوشه موقت همین کار پس از پایان تست‌های DB متوقف شد؛ cluster-stop.log شاهد است. سرویس موجود کاربر و DB اصلی متوقف، restart یا تغییر داده نشده‌اند. schema/migration یا وابستگی تازه لازم نیست. برای انتقال، backend و build هم‌نسخه منتقل و فرایند backend مقصد توسط مسئول اجرا reload شود؛ سرور قدیمیِ بدون reload کد Python تازه را خودکار دریافت نمی‌کند. تأیید دیداری کاربر باقی است.


### اصلاح تکمیلی مسیر قدیمی ثبت تک‌معامله
در بازبینی نهایی روشن شد مسیر قدیمی create_inquiry محله‌های ورودی را فقط کنترل می‌کرد و به نیاز ساخته‌شده متصل نمی‌کرد؛ شناسه True نیز می‌توانست به شناسه عددی تبدیل شود. `ZaminexB/apps/crm/services/inquiry_workflow.py` اکنون شناسه نوع/محله را بدون تبدیل ضمنی می‌پذیرد، اعتبار محله فعال را کنترل و رابطه districts را ذخیره می‌کند. یک رگرسیون به `ZaminexB/apps/crm/tests/test_registration_coverage.py` افزوده شد: legacy-red.log شکست واقعی پیش از اصلاح و legacy-final.log **۱۶/۱۶ موفق** پس از اصلاح را ثبت می‌کنند. بررسی۵۵آزمون در legacy-green.log،۵خطای fixture عرضه فعال بدون ارجاع معتبر داشت؛ تغییر هم‌زمان guard انتشار پس از اجرای۱۳۳آزمون وارد شد، بنابراین نتیجه۱۳۳ قبلی به snapshot جدید تعمیم داده نمی‌شود. تطبیق fixtureهای ارجاع/اعلان با قانون جدید در حال بررسی است؛ قانون محصول تضعیف نمی‌شود.
خوشه موقت برای همین رگرسیون دوباره باز شد؛ پایان واقعی آن پس از بازآزمون ثبت خواهد شد. build-delivery.log ساخت تازه worktree مشترک است؛ نتیجه نهایی جدا افزوده می‌شود.


### مرز صریح کار هم‌زمان — دستور کاربر،۲۳نوامبر۲۰۲۶
کاربر گفتگوی «توضیح دسترسی ملک و عرضه» با شناسه6b0406d8-dc98-83eb-94d1-21ef8fbf68d2 را مشخص کرد و تأکید کرد تغییرهای آن دست‌کاری نشود. منطق/رابط supply-responsibility مالک کار جداست؛ بازگردانی یا اصلاح آن در این کار مجاز نیست. صرفاً fixture آزمون‌های متعلق به ارجاع/اعلان همین کار با قانون جاری هماهنگ می‌شوند. build تصویر worktree مشترک است، نه انتساب تغییر منبع آن گفتگو. پیش از اقدام بعدی، بخش‌های تازه آن کار در اسناد خوانده شوند و مجوز تازه برای تغییر آن از این هماهنگی استنتاج نشود.


### نتیجه نهایی مسیر قدیمی و سازگاری fixtureها
مسیر ثبت تک‌معامله و کل آزمون‌های پوشش ثبت: **۱۶/۱۶ موفق** (legacy-final.log). دو مجموعه ارجاع و اعلان پس از تطبیق fixture با قانون انتشار جاری: **۳۹/۳۹ موفق**، docs/data/supply-consistency-2026-11-23/range-publish-fixtures-final.log. این دو مجموعه با آزمون۱۳۳قبلی هم‌پوشانی دارند و جمع نمی‌شوند. فایل‌های آزمون تازه‌ویرایش‌شده: `ZaminexB/apps/crm/tests/test_range_routing.py` و `ZaminexB/apps/crm/tests/test_range_route_alerts.py`؛ پیش‌نویس ساخته، ارجاع/مسئول واقعی تعیین و سپس با save عادی فعال می‌شوند؛ مجوز property_file.assign فقط در fixture مثبت آزمون صریح شد. guard انتشار و منطق کار موازی تغییر نکرد. منبع/hash دقیق در manifest زیرکار supply ثبت است. خوشه موقت دوباره پس از پایان آزمون‌ها بسته شد؛ cluster-stop-final.log.
build تحویل شامل lint موفق؛ build-delivery.log،۵۴٫۹۲ثانیه، هشدار chunk باقی. assets-after.json و assets-changes.json به همین خروجی نهایی به‌روز شدند؛ build-source-check.json تطبیق۲۹۰منبع با صفر اختلاف در زمان بررسی را ثبت می‌کند. تغییر منبع بعدیِ گفتگوهای موازی نیازمند ساخت تازه همان گفتگو است؛ نتیجه snapshot به فایل‌های آینده تعمیم داده نمی‌شود.


## پایان بررسی این نوبت — نتیجه واقعی و نقطه ادامه
بازاجرای گسترده با۲worker و مهلت۱۵ثانیه تمام شد: **۱۷۶۱ موفق و۸ شکست در۲۵۸فایل (۶فایل ناموفق)**،۴۱۹٫۱۷ثانیه؛ full-frontend-stable.log. شکست‌های timeout اجرای قبلی تکرار نشدند. موارد باقی‌مانده:

- src/features/crm/nextStepContract.runtime.test.tsx > focuses contract preparation on the selected deal without creating it
- src/features/settings/settingsTabs.runtime.test.tsx > SettingsPage inline tabs integration > renders workflow settings and deal types directly inside SettingsPage via AppRouter without leaving Settings tabs
- src/features/settings/settingsTabs.runtime.test.tsx > SettingsPage inline tabs integration > lists roles as access-table columns and creates a custom role column from the table header
- src/features/settings/settingsTabs.runtime.test.tsx > SettingsPage inline tabs integration > separates login method, security and SMS while preserving unsaved SMS edits
- src/features/settings/systemNotifications.runtime.test.tsx > registers an admin-only settings route
- src/shared/lib/managementRoles.test.ts > independent management roles > shows company-wide supply for both managers
- src/shared/lib/navPages.test.ts > shared navigation registry > keeps management intake together and support independent
- src/shared/lib/roleNavigation.test.ts > approved role navigation > keeps the exact managerial overview and consultant daily flow

شاهد ماشین‌خوان: remaining-frontend-failures.json. این۸نتیجه بدون baseline مستقلِ همان snapshot به این کار یا گذشته نسبت داده نمی‌شوند؛ اختلاف انتظار تست با مجوز/ناوبری فعلی و انتخاب قرارداد باید جدا علت‌یابی شود. موفقیت کلی رابط ادعا نمی‌شود. آزمون‌های اختصاصی همین تغییر و بازاجرای مرتبط موفق‌اند، اما «هیچ ناسازگاری در تمام محصول وجود ندارد» اثبات نشده است. کار اصلاح منبع در مسیرهای جدول انجام‌شده؛ بررسی بصری اجرا نشده؛ نتیجه کل frontend باز و نیازمند پیگیری هماهنگ با صاحبان کارهای موازی است.

هیچ آزمون/ساخت/سرور تازه‌ای از این کار فعال نمانده؛ خوشه موقت بسته است و سرویس کاربر حفظ شد. build تحویل و نسخه backend محلی ثبت‌اند؛ commit، push، reload سرویس موجود و استقرار انجام نشد. قدم بعد: هماهنگی بر مبنای مرز صریح کاربر با گفتگوی supply-responsibility و بررسی۸شکست ثبت‌شده، بدون تغییر منطق/رابط متعلق به آن گفتگو. در انتقال backend/build هم‌نسخه لازم است؛ migration این تغییر نیاز نیست.
