# Property search implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement task-by-task.

**Goal:** اجرای طرح تأییدشده دو جست‌وجوی داخل صفحه با ویژگی‌های واقعی قابل جست‌وجو.
**Architecture:** schema از اتصال فعال فرم مشتق می‌شود؛ helperسرور برای فیلتر دامنه‌دار و renderer/پنل مشترک فرانت؛ مالک نتایج/مجوزهای دوصفحه حفظ.
**Tech Stack:** Django/DRF/PostgreSQL، React/TypeScript/Vitest و اجزای فعلی.
**Spec:** docs/superpowers/specs/2026-11-20-property-search-design.fa.md

## Global Constraints
- فارسی/RTLو هویت فعلی؛ بدون وابستگی تازه، مرورگر، DBاصلی یا تغییر داده کاربران.
- تغییرهای هم‌زمان حفظ؛ snapshotمحدود مسیرها جایگزینcheckoutتازه‌ای است که تغییرهای فعلی را ندارد؛ بدونcommit/push.
- کاربر اجرای طرح را صریحاً خواست؛ برنامه درهمین‌نوبت اجرا می‌شود و تأیید تکراری خواسته نمی‌شود.

## Review Focus
- تیک تغییرکرده ولی اتصال جست‌وجوی قدیمی: آزمونschemaبااتصال‌فرم فقط.
- false/صفر/اعشار/چندگزینه‌ای وAND: آزمونhelper وDBمستقل.
- ویژگی ملک درعرضه رویرابطه اشتباه: آزمونQuerySetواقعی.
- پاسخ دیررس/خطایschema: آزمونhookوپنل.
- draftدرمقابلapplied،حذفبازه،تغییرنوع وembeddedURL: آزمونruntimeدوصفحه.

### Task 1: schema و فیلترهای معتبر دامنه‌دار
Files: basics/views.py, basics/serializers.py; common/search_attributes.py (create); listings/views.py; basics/tests/test_search_redesign.py (create).
Interfaces: schema propertyFilters/dealFilters، metadatacategory/isFacility/inputType؛ apply_search_attributes(qs,params,property_type_id,deal_type_id) برایعرضه؛ legacyattr_*املاکحفظ.
- [x] تست قرمز برای schemaازفرمبدونsearchlinkوfilter_type=none.
- [x] تست قرمز برایفیلترعرضه،بازهاعشاری،چندگزینه‌ایORوfalseوورودینامعتبر.
- [x] پیاده‌سازی کمینه واجرای آزمون مرتبط رویDBمستقل.

### Task 2: پنل و قرارداد مشترک جست‌وجو
Files: shared/components/ui/DynamicSearchFilters.tsx; shared/components/search/SearchPanel.tsx (create); shared/lib/searchFilters.ts (create); shared/lib/useSearchPanel.ts (create); shared/components/search/SearchPanel.runtime.test.tsx (create).
Interfaces: AttributeValues=Record<string,string>؛ arrayچندگزینه‌ایبهJSONstring؛ propertyattr_*،fileattr_*؛ useSearchSchemaStateباloading/error/retry؛ شرط‌هایقابلحذفوگروهبندی.
- [x] تست قرمز برای label/واحد/false/انتخابچندتایی/خطابازه/خطایschemaوURL.
- [x] rendererمشترک،draft/appliedوvalidation،chipsوURLباnamespaceوعدمmutationدرembedded.
- [x] آزمونruntimeوhelperسبز.

### Task 3: اتصال هر دو صفحه
Files: features/properties/PropertiesPage.tsx; features/propertyFiles/components/PropertyFileExplorer.tsx; shared/lib/propertyFileExplore.ts; features/properties/propertySearch.runtime.test.tsx (create); features/propertyFiles/propertyFilesExplore.runtime.test.tsx.
- [x] تست قرمز ارسال ویژگی و عدم اعمالdraftتادکمهجست‌وجو.
- [x] جایگزینی پنل‌هایقدیمباحفظکارت/جدول/مجوز/معرفی وصفحه‌بندی؛city/districtازاجزایموجود؛ نمایشخطایواقعینتایج.
- [x] رگرسیون مرتبط؛تغییرنوع/بازگشتازجزئیات/embeddedوپاک‌کردنهمه.

### Task 4: بازبینی،ساختوتحویل
- [x] یکبازبینی مستقل طبقexecuting-plans؛ رفعیافته‌هایعملیباRED/GREEN.
- [x] آزمون‌هایمرتبط،lint/build،ASTوwhitespace؛شاهدها درdocs/data/search-redesign-2026-11-21.
- [x] DESIGN.md،گزارشاجرایی،WORK-STATUSوDEVELOPER-HANDOFFبه‌روز؛فهرستمسیر/hashوبuildثبت.

## نتیجه واقعی
اجرا کامل؛۳۷/۳۷سرور،۳۶/۳۶رابط متمرکز،checkpointگسترده۱۶۱۴/۱۶۱۴؛build۸٫۳۷ثانیه وassetصفر. محدودیتtypecheck/auditوبازاجرایbaselineدرگزارشتحویل ثبت‌اند. مرورگر/commit/استقرار بیرونی اجرا نشد.
