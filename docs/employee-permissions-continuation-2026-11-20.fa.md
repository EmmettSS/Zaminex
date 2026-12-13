# ادامه انطباق دسترسی کارکنان — ۲۰ نوامبر ۲۰۲۶

## دامنه و مرجع
ادامه مستقیم درخواست کاربر از [گزارش پیشین](employee-permissions-review-2026-11-20.fa.md). دو نمونه مدیر رنج و انطباق مجوز کارکنان بررسی و اصلاح می‌شوند. مرورگر ممنوع؛ داده و انتخاب مجوز کارکنان اصلی تغییر نمی‌کند. این سند فقط ادامه همین درخواست را ثبت می‌کند، نه همه تغییرهای git یا گفتگوهای دیگر.

## یافته‌های قطعی و اصلاح
- اتصال PostgreSQL اصلی با SELECT 1 موفق بود. probe نقش‌ها در تراکنش READ ONLY ثبت شد. مدیر رنج listing.edit/create/status ندارد اما کدهای قدیمی property_file.* را دارد؛ عضویت چندگروهی در داده بررسی‌شده دیده نشد. داده اصلی بازنویسی نشد.
- مجوز مرجع listing.* باقی است؛ grant قدیمی تیک خاموش را دوباره فعال نمی‌کند. هیچ تبدیل خودکار grant یا migration تازه انجام نشد. Role/Group از API ماتریس روی DB مستقل اعطا و لغو شدند.
- مدیر دارای property.edit در محدوده خودش، بدون تبدیل‌شدن به کارشناس مستقیم، ملک پرونده فعال/تکمیل‌شده را ویرایش می‌کند؛ نقش و مسئول قبلی عوض نمی‌شود. صف بررسی، موعد فعال، خروج از رنج/غیرفعال‌شدن رنج و قرارداد درحال امضا/قطعی همچنان قفل‌اند.
- ویرایش عرضه با listing.edit نیاز پنهان به listing.view ندارد؛ ساخت مجدد عرضه موجود، وضعیت و واگذاری، مجوز مستقل خود را می‌خواهند. PATCH قدیمی status را read-only می‌داند؛ تغییر واقعی از فرمان وضعیت آزموده شد.
- مقصد مجاز برای نقش غیرپیش‌فرض در جست‌وجوی صفحات قابل دسترسی است؛ نقش به‌تنهایی حق صفحه/عملیات نمی‌دهد. مجوز نامشخص، مجاز فرض نمی‌شود.
- قرارداد، انتقال و امضا در مرز سرویس نیز contract.manage و قلمرو می‌خواهند؛ عنوان مدیرکل جای grant نیست. قرارداد خواندنی از contract.view و ابزار تغییر از contract.manage استفاده می‌کند. قفل‌های امضا/قطعی/نسخه و تاریخچه حذف نشدند.
- مدیر داخلی با مجوز تغییر رمز، کارکنان مجاز پایین‌تر را می‌بیند؛ محدوده سراسری دیگر به set خالی تبدیل نمی‌شود. محدودیت سلسله‌مراتب کارکنان حفظ شد.
- گزارش، اعلان و داده مرتبط هر بخش از مجوز مشاهده خودش استفاده می‌کنند. اعلان بررسی ملک alias قدیمی را به property.review_decide نگاشت می‌کند و grant مؤثر گروه اضافی را هم می‌بیند؛ محدوده گیرنده حفظ می‌شود.
- انتخاب کانال خالی تاریخی با تغییر غیرمرتبط دوباره اعتبارسنجی/اجبار نمی‌شود؛ ایجاد تازه یا انتخاب صریح همچنان کانال معتبر می‌خواهد.

## سنجش واقعی و محدودیت‌ها
شواهد در `docs/data/employee-permissions-2026-11-20/continuation/` است. آزمون‌ها روی PostgreSQL18 مستقل127.0.0.1:55453 هستند؛ به دیتابیس اصلی آزمون یا نوشتن انجام نشد.
- ماتریس:۶۹مجوز ×۶نقش قابل‌ویرایش (مدیرکل، داخلی، رنج، کارشناس، مالی و سفارشی)، اعطا/لغو از API واقعی و sync گروه؛ همچنین union گروه‌ها و تازگی مجوز همان شیء کاربر.
- آزمون DB اختصاصی شامل۱۳APIخواندن برای هر نقش، دو API عرضه، ویرایش ملک زیررنج، خارج رنج و رنج غیرفعال، upsert/وضعیت/واگذاری مستقل، قرارداد دارای grant و خارج قلمرو، گزارش مدیر داخلی و اعلان است.
- اجرای متمرکز میانی۱۴۳/۱۴۳ موفق؛ اجرای کامل رابط پیش از آخرین اصلاح کوچک۱۵۲۰/۱۵۲۰ موفق. این اعداد شاهد همان اجرا هستند؛ نتیجه نهایی پایین همین سند اضافه می‌شود.
- اجرای نخست گسترده سرور۱۴۱۵آزمون با۲۸۷شکست/۳۵خطا بود؛ fixture قدیمی grantهای مشاهده جدید و داده مرجع کانال را نداشت. به همین دلیل در runner مستقل فقط در DB دورریختنی، پیش‌فرض جاری نقش‌ها و کانال‌های آزمون صریح فراهم شدند؛ هیچ guard محصول خاموش نشد.
- اجرای دوم به۴۹۱آزمون/۷شکست رسید و عمداً متوقف شد: یک اجرای DB با آن هم‌پوشانی و deadlock پیدا کرد. این اجرا شاهد نهایی نیست؛ سپس تمام اجراهای DB به‌صورت ترتیبی انجام شدند.
- اجرای بعدی۱۴۱۷آزمون،۳۹failure event/۳۶error event داشت؛ بخشی از این‌ها شمارش subtest تکراری‌اند. ایرادهای واقعی مجوز، گیرنده اعلان و قفل DISTINCT در scope قرارداد اصلاح شدند؛ تست‌های واحد دارای mock قدیمی با مرز مشترک جدید تطبیق یافتند. خطاهای family حذف‌شده و rollback migration برگشت‌ناپذیر، سبز فرض نشده‌اند.
- DB تازه نهایی از template با UTF8 وC.UTF-8 ساخته شد تا ضعف محیطی tokenization فارسی اجرای اول تکرار نشود.
- هیچ نتیجه خودکار، تأیید مرورگری یا پذیرش دستی کاربر محسوب نمی‌شود.

## فایل‌های همین ادامه
مسیر/hash checkpoint در `continuation/source-manifest.json` است. فایل‌ها از قبل ممکن است تغییرهای دیگر داشته باشند؛ کل diff فایل به این کار نسبت داده نمی‌شود. جدول، نوع تغییر همین ادامه را توصیف می‌کند.

| مسیر | نوع تغییر همین ادامه |
|---|---|
| `ZaminexB/apps/accounts/views.py` | رفع تبدیل محدوده سراسری مدیر داخلی به فهرست خالی؛ حفظ سقف سلسله‌مراتب کارکنان |
| `ZaminexB/apps/crm/views.py` | تفکیک guard مجوز عملیات از scope عرضه؛ قرارداد با grant واقعی و serializer متناسب |
| `ZaminexB/apps/crm/services/access.py` | scope مشترک قرارداد و کنترل مشترک مدیریت قرارداد؛ scope مالی مستقل از مشاهده صف قرارداد |
| `ZaminexB/apps/crm/services/inquiry_workflow.py` | جایگزینی سقف عنوان مدیرکل با grant مدیریت قرارداد و کنترل قلمرو در مرز سرویس؛ حفظ قفل‌ها |
| `ZaminexB/apps/crm/services/ownership_transfer.py` | اعمال همان grant و قلمرو برای طرح انتقال و بازبینی؛ قفل‌های امضا محفوظ |
| `ZaminexB/apps/crm/services/pipeline_board.py` | حذف منع دائمی مدیر داخلی؛ تفکیک بخش قرارداد و مالی گزارش طبق مشاهده واقعی |
| `ZaminexB/apps/crm/services/supply_workflow.py` | حفظ کانال خالی تاریخی در تغییر غیرمرتبط؛ اعتبارسنجی انتخاب صریح و ساخت تازه حفظ شد |
| `ZaminexB/apps/notifications/services.py` | گیرندگان اعلان از grant مؤثر گروه‌ها با نگاشت مجوز قدیمی و رعایت scope |
| `ZaminexF/src/shared/lib/permissions.tsx` | تشخیص صفحه دارای مجوز برای دسترسی جست‌وجو |
| `ZaminexF/src/shared/lib/navigation.ts` | مقصد دارای grant از جست‌وجو قابل دسترسی است؛ چیدمان پیش‌فرض نقش حفظ شد |
| `ZaminexF/src/features/crm/CrmPages.tsx` | مصرف permissions واقعی در router تو در توی کاریز |
| `ZaminexF/src/features/crm/pages/PipelinesPage.tsx` | بازکردن کاریز بر اساس pipeline.view و نه عنوان نقش |
| `ZaminexF/src/features/crm/pages/ContractsPage.tsx` | نمایش صف با contract.view و ابزار تغییر با contract.manage |
| `ZaminexF/src/features/crm/pages/InquiriesPage.tsx` | خواندن مرتبط با view هر بخش؛ تب قرارداد با پیام نبود مجوز و بدون درخواست غیرمجاز |
| `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` | خواندن مرتبط با view و الزام grant عملیات حتی با capability دریافتی سرور |
| `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx` | تفکیک خواندن بازدید/مذاکره/قرارداد از مجوز نوشتن |
| `ZaminexF/src/features/crm/pages/ViewingsPage.tsx` | خواندن معرفی و مذاکره از grant مشاهده همان بخش |
| `ZaminexF/src/features/crm/pages/ReportsPage.tsx` | بخش مالی/قرارداد طبق grant مشاهده، شامل مدیر داخلی |
| `ZaminexF/src/features/guide/guideContent.ts` | افزودن صفحه کانال موجود به راهنما برای پوشش مقصدهای قابل دسترس |
| `ZaminexB/apps/accounts/test_employee_permission_database.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/accounts/test_settings_role_policy.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/accounts/tests.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/activity/tests/test_activity_log_user_filter.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/activity/tests/test_dashboard_filters.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/analytics/tests/test_metrics.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/crm/tests/test_supply_lifecycle.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/crm/tests/test_contract_cancellation.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/crm/tests/test_financial_article_document.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/crm/tests/test_ownership_transfer.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/crm/tests/test_inquiry_workflow.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexB/apps/crm/tests/test_workflow.py` | آزمون واقعی مجوز/قلمرو یا تطبیق fixture و انتظار قدیمی با grant مستقل؛ assertion رفتار محفوظ است |
| `ZaminexF/src/app/pageAccessGuard.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/auth/Sidebar.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/contractCancellation.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/contractComplete.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/contractsGrouping.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/dealFormBuilder.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/dealMeetingActions.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/dealTypesNavigation.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/dealVersionUsage.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/dealWorkspace.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/dealsGrouping.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/inquiryShare.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/inquirySixFixes.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/inquiryStageSimplification.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/introductionComparison.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/introductionDealNavigation.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/ownerBuyerContract.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/pipelinesConsultant.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/pipelinesToolbar.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/relatedReadPermissions.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/reportsFilters.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/standaloneIntroductions.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/viewingActions.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/crm/viewingsPage.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/propertyFiles/propertyFilesExplore.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/propertyFiles/propertyFilesExplore.test.ts` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/propertyFiles/versionedWizard.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/settings/printLetterhead.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/tasks/pages/linkedFollowupTaskActions.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/features/tasks/pages/taskPropertyPicker.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/components/taskPostpone.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/lib/appNavigationGuard.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/lib/employeePermissions.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/lib/managementPermissions.runtime.test.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/lib/managementRoles.test.ts` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/lib/navPages.test.ts` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/lib/roleNavigation.test.ts` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |
| `ZaminexF/src/shared/testing/renderWithPermissions.tsx` | مجوز صریح fixture به جای default مجاز؛ جداسازی مشاهده/عملیات یا پوشش لغو و ناوبری؛ بعضی importها صرفاً همسان‌سازی شدند |

## مستندات و خروجی‌ها
`DESIGN.md` قاعده همسان مجوز رابط؛ این گزارش جزئیات ادامه؛ `docs/employee-permissions-review-2026-11-20.fa.md` پیوند ادامه؛ `docs/WORK-STATUS.fa.md` وضعیت جاری؛ `docs/DEVELOPER-HANDOFF.fa.md` تحویل افزایشی. فایل محصول حذف نشد. فهرست خروجی‌های ساخت و شواهد نهایی همراه hash جدا ثبت می‌شود.

## انتقال
منبع و build باید هم‌نسخه منتقل شوند؛ کدهای grant قدیمی مبنای اعطای مجوز نیستند و انتخاب فعلی ماتریس مرجع است. migration، تغییر تنظیمات اصلی، وابستگی تازه، تغییر داده/مجوز واقعی، restart سرویس اصلی، commit/push یا استقرار بیرونی انجام نشده است. نتیجه نهایی و اقدام باقی‌مانده پس از پایان اجراها ثبت می‌شود.

## تکمیل تفکیک مجوز کارکنان در همین نوبت
آزمون بدون DB ابتدا ۳۶ شکست زیرسناریو در دو API کارکنان بازتولید کرد: مسیر accounts بدون grant فهرست را می‌داد و مسیر CRM برای نوشتن staff.manage را به‌جای consultant.manage لازم می‌دانست. اکنون خواندن عمومی فهرست/جزئیات با staff.manage و ایجاد/تغییر/حذف با consultant.manage کنترل می‌شود؛ مسیر شخصی me و تغییر رمز مستقل‌اند، و ویرایش پروفایل خود همچنان سیاست profile.edit/بیو را دارد. سقف سلسله‌مراتب به StaffViewSet دوم نیز افزوده شد. هیچ grant واقعی تغییر نکرد. عنوان تیک staff.manage به «مشاهده فهرست کارکنان» روشن شد. دسترسی صفحه فهرست نیز با همان grant است؛ آزمون رابط ابتدا۵شکست و پس از اصلاح۴۱/۴۱موفق شد. آزمون مرزی بدون DB۱۲/۱۲موفق است.
فایل‌های تکمیلی نسبت به جدول بالا:
- `ZaminexB/apps/accounts/views.py`: تفکیک مشاهده فهرست از تغییر کارکنان؛ حفظ ویرایش شخصی و reset مستقل؛ رفع قلمرو سراسری مدیر داخلی.
- `ZaminexB/apps/accounts/permission_catalog.py`: شفاف‌سازی عنوان staff.manage به مشاهده فهرست کارکنان؛ کد و grantها تغییر نکردند.
- `ZaminexB/apps/crm/foundation_api.py`: تفکیک grant خواندن و نوشتن کارکنان و حفظ سقف سلسله‌مراتب در API دوم.
- `ZaminexB/apps/crm/services/foundation.py`: کنترل consultant.manage در مرز سرویس ثبت و ویرایش کارمند.
- `ZaminexB/apps/accounts/test_employee_permission_enforcement.py`: آزمون قرمز به سبز دو API کارکنان برای هر نقش و مجوز مستقل مشاهده/ویرایش.
- `ZaminexB/apps/accounts/test_staff_security.py`: اعطای صریح مشاهده فهرست به fixture آزمون سلسله‌مراتب مدیر رنج.
- `ZaminexF/src/shared/lib/permissions.tsx`: دسترسی فهرست کارکنان با staff.manage؛ تشخیص مقصد دارای grant برای جست‌وجو.
آزمون واقعی تازه برای همین جداسازی، revoke و سلسله‌مراتب در `ZaminexB/apps/accounts/test_employee_permission_database.py` اضافه شد؛ نتیجه نهایی پس از پایان اجرای جدا ثبت می‌شود. فهرست نهایی فایل‌های منبع و hash در source-manifest است.

## نتیجه نهایی اجرای همین ادامه — ۲۰ نوامبر ۲۰۲۶
- دو ایراد گزارش‌شده مدیر رنج در منبع اصلاح و روی PostgreSQL واقعی مستقل تأیید شدند: listing.edit خاموش اجازه تغییر عرضه نمی‌دهد؛ property.edit روشن امکان ویرایش ملک کارشناس زیررنج را طبق قلمرو و با حفظ قفل قرارداد/امضا/مهلت می‌دهد. واگذاری و وضعیت مجوز مستقل دارند؛ ویرایش مالکیت کارشناس را جابه‌جا نمی‌کند.
- اجرای متمرکز قبلی۱۴۳/۱۴۳موفق و اجرای نهایی کارکنان/ماتریس/امنیت/سازگاری API و foundation۱۶۸/۱۶۸موفق است (`backend-final-staff-verified.json`،۴۷٫۰۲۶ثانیه). این اجرا بعد از آخرین guard کارکنان است. اجرای اولیه همین مجموعه چهار اختلاف403/404داشت؛ آزمون‌ها با منع زودهنگامِ بدون grant و پنهان‌سازی مدیر بالاتر هماهنگ شدند، کنترل عدم تغییر داده حفظ شد.
- اجرای گسترده۱۵۸۲آزمون در۸۰۸٫۴۵۵ثانیه:۵failure event و۱۲error event، سبز سراسری نیست (`backend-final-regression.json`). این اجرا پیش از تکمیل guard کارکنان شروع شده بود؛ اجرای۱۶۸تایی مرجع نهایی آن بخش است. یک شکست فعالیت ناشی از انتظار قدیمی «فقط ادمین» بود؛ با اعطای صریح activity.view، فقط کاربر داخل قلمرو نمایش می‌یابد و revoke403می‌دهد؛ پس از اصلاح fixture،۱۲/۱۲آزمون فعالیت موفق (`backend-activity-verified.json`). اجرای گسترده دوباره تکرار نشد.
- موارد باز خارج اصلاح مجوز: جلوگیری از صورتحساب خودانتقال خراب تاریخی، mock مربوط به زنجیره queryset داشبورد، دو زیرسناریوی sync مهلت وظیفه، fixture فاقد self.admin، دو آزمون هم‌زمانی با کانال مرجع پاک‌شده، fixture/هدف migration با family حذف‌شده و rollback از migration برگشت‌ناپذیر accounts.0036. جزئیات دقیق هر test و وضعیت در `remaining-regression-triage.json` است. این‌ها موفق، رفع‌شده یا قطعاً پیش‌موجود نام‌گذاری نمی‌شوند؛ برای ادعای سبز سراسری باید جدا بررسی شوند.
- رابط: اجرای کامل پیش از آخرین تفکیک فهرست۱۵۴۳/۱۵۴۳موفق؛ اجرای نهایی۱۵۴۸تست شامل۱۵۴۷موفق و یک timeout حدود۵٫۰۹ثانیه در تست پرتعامل قرارداد (`frontend-final-staff.json`). اجرای مجدد همان فایل بدون تغییر محصول یا افزایش timeout،۳۵/۳۵موفق (`frontend-contract-timeout-rerun.log`). آزمون‌های هدفمند تغییر نهایی کارکنان۴۱/۴۱موفق؛ نتیجه اجرای کامل آخر «همه موفق» گزارش نمی‌شود.
- build نهایی همراه lint موفق،۱۲٫۰۸ثانیه (`build-final-staff.log`). هشدار chunk بزرگ باقی است. AST و whitespace فایل‌های ثبت‌شده موفق؛ system check اجرای نهایی DB بدون ایراد. typecheck مستقل و مرورگر اجرا نشد.
- PostgreSQL موقت همین کار پس از تأیید صفر اتصال آزمون متوقف شد (`test-postgres-stop.log`). هیچ تست فعالی از این ادامه باقی نیست؛ مسیر داده موقت `/tmp/zaminex-employee-permissions-continuation/data` فقط کمک بازاجراست، شاهد تحویل داخل پروژه حفظ شده است. دو DB آخر جدا بودند: test_employee_permissions_final_20261120 و test_employee_permissions_staff_20261120؛ هم‌پوشانی DB واحد در اجرای نهایی نبود.
- داده/انتخاب مجوز/تنظیمات DBاصلی، migration اصلی، وابستگی‌ها، restart سرویس اصلی، commit/push و استقرار بیرونی انجام نشد. probe اصلی فقط READ ONLY بود. build در پوشه static/frontend تولید شد و شامل منبع جاری مشترک با گفتگوهای هم‌زمان است؛ کل تغییر آن‌ها به این کار نسبت داده نمی‌شود.

## بسته تحویل و نقطه ادامه
فهرست نهایی۷۸فایل منبع و نوع اصلاح همین ادامه با hash در `source-manifest.json`؛۱۳۰فایل build جاری با hash در `build-files.json` و همه شواهد در `evidence-files.json` ثبت شدند. فایل `test_management_roles.py` نیز فقط انتظار پنهان‌شدن مدیر بالاتر را404می‌کند؛ assertion منع تغییر نقش و داده محفوظ است. فایل‌های منبع موجود ممکن است تغییرهای مستقل گفتگوهای دیگر داشته باشند؛ بازنویسی از snapshot یا reset انجام نشد.
برای انتقال، تغییرهای ثبت‌شده این کار و کارهای هم‌زمان را با منبع و build هم‌نسخه منتقل کنید؛ migration تازه‌ای برای این ادامه لازم نیست. grant قدیمی را خودکار به grant تازه تبدیل نکنید؛ تیک ماتریس مرجع است. پذیرش دستی با کاربر و رسیدگی جدا به شکست‌های فهرست‌شده برای ادعای سلامت سراسری باقی است. اصلاح دو باگ و مجموعه هدفمند تأیید شده‌اند؛ کل ارزیابی سراسری پروژه تمام‌شده اعلام نمی‌شود.
