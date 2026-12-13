# بررسی نهایی مسیر ثبت ملک تا عرضه — ۳ دسامبر ۲۰۲۶

## دامنه مجاز و معیار پایان
درخواست صریح کاربر: بررسی و رفع باگ‌های قابل‌اثبات از ثبت/ارجاع/کارشناسی/نهایی‌سازی ملک تا ایجاد/تکمیل/انتشار عرضه؛ مدیر داخلی و مدیر رنج نیز ممکن است با مجوز و قلمرو معتبر کارشناس انتخاب شوند. بررسی فیلدها/جریان‌های قدیمی و تمام management commandها؛ حذف فقط پس از اثبات نبود مصرف فعلی و جایگزینی وابستگی‌ها. اطلاعات کارکنان/تنظیمات/رنج/عضویت/سوابق واقعی محفوظ؛ مرورگر طبق دستور اجرا نمی‌شود.

## فهرست اجرا
- [x] نقشه مسیر و ماتریس نقش نمایشی × مجوز مؤثر × قلمرو × حالت عملیات؛ بررسی مستقیم API و رگرسیون رابط برای انتخاب مدیر به‌عنوان کارشناس، ارجاع صرف، دوبارکلیک/نسخه کهنه/شکست میانی/تکمیل مجدد و عرضه معتبر.
- [x] فهرست فیلدهای مدل و قرارداد API/رابط در حوزه ملک/پرونده/عرضه؛ وابستگی‌ها در گزارش/چاپ/تسک/ادمین/فرمان/serializer و وضعیت داده و migration؛ قدیمی≠بی‌مصرف.
- [x] فهرست تمام فرمان‌های مدیریت پروژه با دسته فعال عملیاتی/مهاجرت یک‌باره/آزمایشی/منسوخ اثبات‌شده؛ حذف فقط موارد فاقد مصرف معتبر و ثبت جایگزین.
- [ ] برای هر باگ معتبر رگرسیون شکست‌خورده، اصلاح محدود و اجرای مجدد؛ برای حذف فیلد schema، ابتدا حذف مصرف کد و آزمون مهاجرت/برگشت در DB خصوصی؛ هیچ حذف داده اصلی بدون پشتیبان معتبر و هماهنگی نسخه اجرا نمی‌شود.
- [ ] بررسی نهایی مستقل، مجموعه آزمون مرتبط واقعی PostgreSQL/رابط، کنترل migration/schema، build/collectstatic، ثبت تمام یافته‌های رفع‌شده/حفظ‌شده/باز و مسیر دقیق تحویل.

## ترتیب و هماهنگی
ابتدا بررسی خواندنی به سه شاخه مستقل backend/frontend/legacy تقسیم شد؛ نوشتن کد و migrationهای مشترک با root هماهنگ و ترتیبی است. snapshot هر فایل قبل از اصلاح گرفته می‌شود؛ تغییرهای موجود مخزن به این کار نسبت داده نمی‌شوند. خوشه PostgreSQLآزمون جدا از DB اصلی؛ شاهدها زیر docs/data/registration-supply-closure-2026-12-03/. گزارش این پرونده و WORK-STATUS نقطه ادامه‌اند؛ تاریخچه افزایشی در DEVELOPER-HANDOFF حفظ می‌شود.

## محدودیت واقعی تأیید
آزمون مرورگر اجرا نمی‌شود؛ خروجی خودکار را تأیید بصری نمی‌نامیم. پایان فقط برای دامنه دارای شاهد ادعا خواهد شد؛ جزء مبهم/دارای مصرف معتبر یا شکست حل‌نشده صریح ثبت می‌شود. از کم‌بودن reference یا مقدار خالی نتیجه حذف فیلد گرفته نمی‌شود. مجوز و قلمرو نباید از نقش استنتاج شود.


## نتیجه نهایی کد و حدود تأیید
بررسی کد و اصلاح‌های دارای شاهد انجام شد؛ فعال‌سازی روی PostgreSQL اصلی هنوز مسدود است. اتصال DB اصلی و ساخت socket خوشه خصوصی در این محیط با Operation not permitted شکست خورد؛ آزمون مرورگر طبق دستور اجرا نشد. هیچ مهاجرت یا حذف داده اصلی و هیچ restart بک‌اند در این کار انجام نشد. کارهای هم‌زمان قبلی مستقل‌اند.

### باگ‌های رفع‌شده
- پذیرش مستقیم به هر دو مجوز case.accept_lead و case.assign نیاز دارد؛ عنوان مدیر جای مجوز نیست. مدیر داخلی/رنج واجد مجوز و قلمرو می‌تواند کارشناس باشد. تغییر مسئول ملک متصل نمی‌تواند از مسیر عمومی ملک، پرونده را دور بزند؛ مسئول تاریخیِ بدون تغییر محفوظ است.
- انتخاب مخاطب موجود فقط با contact.view و قلمرو معتبر؛ مسیر ایجاد شخص جدید از جستجوی ممنوع مستقل است. لغو مجوز انتخاب موجود را به ساخت خودکار شخص تکراری تبدیل نمی‌کند. طرف‌های موجودِ مجاز پرونده حفظ می‌شوند؛ شناسه نامعتبر/غیرمجاز، درصد نامعتبر و NaN با خطای اعتبارسنجی و rollback رد می‌شوند.
- پاسخ دیررس پس از خروج، تعویض پرونده/عرضه/نسخه یا لغو مجوز نمی‌تواند فرم، URL، مسئولیت، callback یا toast نشست تازه را تغییر دهد. مبلغ صفر معتبر است؛ منفی و عدد ناامن رد می‌شود.
- نسخه واقعاً استفاده‌شده نوع معامله با usage مرجع و قفل موجود غیرقابل‌تغییر است؛ پرچم تاریخی خالی دیگر امکان بازنویسی schema استفاده‌شده را نمی‌دهد و update_fields نیز پرچم را حفظ می‌کند.
- کارشناسی صرف به معنی وظیفه ایجاد عرضه نیست؛ فرمان قدیمی‌ای که از انتساب کارشناسی چند عرضه می‌ساخت حذف شد. ورودی desired_deal_type_ids پیش از نوشتن داده رد می‌شود.

### اجزای منسوخ و موارد عمداً محفوظ
پس از بررسی مصرف فعلی، پنج فرمان assign_appraisal_supply، install_sale_source_contract، install_other_source_contracts، seed_demo_data و seed_crm_demo حذف شدند. از ۲۶ فرمان اولیه، ۲۱ فرمان باقی است؛ باقی‌بودن به معنی اثبات استفاده روزانه همه آن‌ها نیست. install_company_contracts و seed_basics محفوظ‌اند. benchmark دیگر داده آزمایشی یا پاک‌سازی کاربران نمی‌سازد؛ کاربر فعال صریح می‌خواهد و نوشتن اتفاقی DB در تراکنش برگشت داده می‌شود. هیچ داده قدیمی آزمایشی پاک نشد.

دو ستون Property.is_shared و PropertyFile.review_requested_at و جدول مدل RegistrationRequestDealType از مدل/مصرف جاری بازنشسته شدند؛ حذف فیزیکی فقط در سه migration محافظت‌شده آماده است. پاسخ سازگار isShared=False و تاریخ review_requested_at خود Property همچنان مصرف معتبر دارند. تاریخ‌های عرضه، is_featured، نسخه‌های عددی قیمت/جغرافیا، آرشیوها و سابقه پرونده پس از یافتن مصرف حفظ شدند. فهرست token فیلدها ابزار بررسی است، نه اثبات نبود هیچ فیلد اضافی در کل دیتابیس.

### بررسی‌های واقعاً اجراشده
| بررسی | نتیجه |
|---|---|
| رابط، اجرای تجمیعی نهایی ۱۳ فایل | ۱۷۰ موفق |
| بک‌اند، اجرای نهایی ۲۲ ماژول روی SQLite حافظه‌ای | ۲۵۳ موفق؛ ۱ آزمون هم‌زمانی مخصوص PostgreSQL کنار گذاشته شد |
| قفل نسخه استفاده‌شده، مجموعه سازگار | ۶۰ موفق؛ با مجموعه بالا هم‌پوشانی دارد |
| benchmark بدون SQL | ۶ موفق |
| عملیات دقیق سه migration رفت/برگشت و محافظ داده | ۲ آزمون موفق روی SQLite؛ داخل مجموعه اصلی نیز هست |
| lint و build نهایی | موفق؛ هشدار اندازه chunk |
| collectstatic و fingerprint پنج منبع رابط/هش دارایی | موفق |
| makemigrations --check حوزه‌های تغییر | بدون تغییر مدل ثبت‌نشده؛ تاریخچه DB قابل بررسی نبود |
| PostgreSQL/هم‌زمانی/قفل واقعی/HTTP/مرورگر | تأیید نشده |

runner حافظه‌ای فقط رفتار را می‌سنجد: ذخیره ArrayField و containment در فرایند تست تطبیق داده شده و advisory lock شبیه‌سازی بی‌اثر دارد؛ شاهد صحت قفل/constraint و زنجیره تاریخی PostgreSQL نیست. تلاش وسیع‌تر ۶۱تایی یک خطای lock مخصوص SQLite داشت؛ تست هم‌زمانی ضعیف نشده و برای تأیید PostgreSQL باز است. شکست‌های واقعی اولیه و اصلاح fixtureهای قدیمی جدا در شواهد حفظ شده‌اند. بازبینی مستقل نهایی ایراد کدی باز دیگری در دامنه بررسی‌شده گزارش نکرد.

### فعال‌سازی باقی‌مانده — مسدود به محیط
۱. روی PostgreSQL قابل‌دسترسی آزمون‌های مرتبط، هم‌زمانی و زنجیره migration اجرا شود؛ موجودی زنده هر سه مقصد پیش از هر migrate خوانده شود. read_live_inventory.py ابزار فقط‌خواندنی است؛ خروجی فعلی verified=false است.
۲. پشتیبان معتبر و بازگردانی‌پذیر تهیه شود. هر ردیف جدول قدیمی، هر is_shared=True یا timestamp قدیمی غیرخالی مهاجرت را متوقف می‌کند؛ چنین داده‌ای نباید خودکار حذف شود و به بررسی/آرشیو معتبر نیاز دارد.
۳. نوشتن backend/worker قدیمی متوقف و نسخه کد و schema هماهنگ فعال شوند. سه مهاجرت مستقل‌اند؛ preflight هر سه باید پیش از آغاز انجام شود. محافظ PostgreSQL قبل از بررسی داده ACCESS EXCLUSIVE می‌گیرد؛ اعتبار آن در این محیط آزموده نشده است.
۴. فقط پس از مهاجرت موفق backend جدید اجرا و آزمون دود/بررسی دستی کاربر انجام شود. **اجرای backend جدید روی schema قدیمی مجاز نیست**؛ به‌ویژه ستون قدیمی is_shared ممکن است NOT NULL بدون default دیتابیسی باشد. ساخت رابط آماده و collect شده است، اما تأیید سرویس زنده یا بسته‌شدن کامل ثبت ملک ادعا نمی‌شود.

### فهرست دقیق فایل‌ها و شواهد تحویل
فهرست نهایی منبع، وضعیت وجود/حذف و SHA در [source-manifest.json](data/registration-supply-closure-2026-12-03/source-manifest.json) است. patchها و snapshotهای هر مرحله مستقل نگه داشته شده‌اند تا تغییرهای ازقبل‌موجود مخزن به این کار نسبت داده نشود. گزارش‌های backend-review.md، frontend-review.md، legacy-review.md، fixture-reconciliation.md، seed-retirement-review.md و final-review.md زیر همان پوشه دلیل هر تغییر را شرح می‌دهند. artifacts.json فهرست تمام شاهدهاست؛ خروجی‌های static/frontend و staticfiles/frontend شامل build جاری کارهای هم‌زمان نیز هستند، نه فقط تغییر این درخواست. تنظیمات/وابستگی جدیدی افزوده نشد؛ commit، push و استقرار بیرونی انجام نشد.

| مسیر دقیق | دلیل/وضعیت |
|---|---|
| `ZaminexB/apps/analytics/tests/test_metrics.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/basics/models.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/basics/tests/test_dynamic_seed_commands.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/common/management/commands/benchmark.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/common/management/commands/seed_demo_data.py` | حذف فرمان منسوخ اثبات‌شده؛ حذف‌شده |
| `ZaminexB/apps/common/tests/test_benchmark_read_only.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/common/tests/test_confirmed_backend_fixes.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/common/tests/test_phase5_caching.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/common/tests/test_retired_operational_commands.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/common/tests/test_security.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/admin.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/crm/management/commands/assign_appraisal_supply.py` | حذف فرمان منسوخ اثبات‌شده؛ حذف‌شده |
| `ZaminexB/apps/crm/management/commands/install_other_source_contracts.py` | حذف فرمان منسوخ اثبات‌شده؛ حذف‌شده |
| `ZaminexB/apps/crm/management/commands/install_sale_source_contract.py` | حذف فرمان منسوخ اثبات‌شده؛ حذف‌شده |
| `ZaminexB/apps/crm/management/commands/seed_crm_demo.py` | حذف فرمان منسوخ اثبات‌شده؛ حذف‌شده |
| `ZaminexB/apps/crm/migrations/0056_delete_registrationrequestdealtype.py` | مهاجرت محافظت‌شده حذف schema منسوخ |
| `ZaminexB/apps/crm/models.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/crm/serializers.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/crm/services/appraisal_supply.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/crm/services/supply_workflow.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/crm/tests/test_admin_settings.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_appraisal_auto_supply.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_case_supply_referrals.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_direct_assignment_policy.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_foundation.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_manager_appraisal_edit.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_manager_appraisal_finalize.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_optional_property_range.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_property_required_range_api.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_registration_contact_scope.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_registration_contract_migrations.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_registration_direct_grants.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_registration_party_boundary.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_supply_lifecycle.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_supply_pipeline.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/tests/test_supply_responsibility.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/crm/views.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/crm/workflow_policy.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/listings/migrations/0017_remove_propertyfile_review_requested_at.py` | مهاجرت محافظت‌شده حذف schema منسوخ |
| `ZaminexB/apps/listings/models.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/listings/tests.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/listings/views.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/properties/admin.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/properties/migrations/0034_remove_property_is_shared_alter_property_consultant.py` | مهاجرت محافظت‌شده حذف schema منسوخ |
| `ZaminexB/apps/properties/models.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/properties/serializers.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/properties/test_admin_consultant_scope.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/properties/test_consultant_field_scope.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/properties/test_property_options.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/properties/tests.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/properties/views.py` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexB/apps/reports/tests.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexB/apps/tickets/tests.py` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/crm/PropertyRegisterLead.runtime.test.tsx` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/crm/components/ContractContactPicker.tsx` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexF/src/features/crm/components/InlineSupplyEditor.tsx` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexF/src/features/crm/contractContactPicker.runtime.test.tsx` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/crm/inlineSupplySession.runtime.test.tsx` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/crm/lib/crmApi.ts` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexF/src/features/crm/lib/crmPatchFeedback.runtime.test.ts` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/crm/lib/supplyDomain.ts` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexF/src/features/crm/registrationContactPermissions.runtime.test.tsx` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/crm/registrationSupplyClosure.runtime.test.tsx` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |
| `ZaminexF/src/features/propertyFiles/pages/PropertyFileDetailPage.tsx` | اصلاح جریان ثبت/مجوز/پاسخ دیررس یا حذف مصرف منسوخ؛ جزئیات در گزارش‌های شاخه |
| `ZaminexF/src/features/propertyFiles/supplyRefresh.runtime.test.tsx` | آزمون رگرسیون/هماهنگی fixture با قرارداد جاری |


## ۳ دسامبر ۲۰۲۶ — ادامه در محیط دارای دسترسی؛ PostgreSQL و فعال‌سازی محلی انجام شد
این یادداشت وضعیت مسدودِ تحویل قبلی را با شواهد تازه اصلاح می‌کند؛ نتیجه‌های قبلی حذف نمی‌شوند. دامنه همان ثبت ملک تا عرضه و بازنشستگی‌های قبلاً بررسی‌شده است؛ مرورگر و استقرار بیرونی اجرا نشدند.

- اتصال اصلی برقرار شد. پیش‌بررسیِ هر سه مقصد صفر مقدار تاریخی غیرپیش‌فرض نشان داد؛ ۶ ملک، ۶ پرونده و ۶ عرضه پیش و پس محفوظ‌اند. اکنون هر سه بخش بازنشسته در schema غایب‌اند.
- زنجیره تاریخی migration روی PostgreSQL خصوصی از ابتدا موفق بود. اجرای نخست ۲۵۰ تست، ۲۴۹ موفق و یک خطای fixture داشت. آزمون منفرد خطا را بازتولید کرد: تست بستن پرونده فقط followup.manage می‌داد و case.assign لازم را نداشت. تنها تغییر منبع این نوبت افزودن همین grant به همان تست در `ZaminexB/apps/crm/tests/test_case_range_owner.py` است؛ کنترل مجوز محصول تغییر نکرد. snapshot و patch محدود محفوظ‌اند.
- اجرای نهایی واقعی PostgreSQL: **۳۲۹/۳۲۹ موفق، بدون skip**، در ۲۵ ماژول؛ شامل هم‌زمانی نهایی‌سازی، شماره نسخه‌های هم‌زمان، قفل نسخه استفاده‌شده، عملیات رفت/برگشت و محافظ داده هر سه migration، فرمان‌های بازنشسته و benchmark. مدت آزمون ۱۸۲٫۷۵۹ ثانیه؛ شاهد و فهرست ماژول‌ها در `postgres-continuation-final.log` و `postgres-continuation-labels.json`. این آزمون کل suite یا تأیید مرورگری نیست.
- پشتیبان خصوصی `backups/before-registration-supply-activation-20261203/database.dump` با SHA و فهرست آرشیو تأیید و روی DB خصوصی بازگردانی شد؛ شمار ۶/۶/۶ برابر بود. پس از توقف نویسنده‌ها، `quiesced.dump` تازه نیز تهیه و واقعاً بازگردانی شد. هر دو DB بازیابی موقت حذف و خوشه خصوصی متوقف شد. فایل‌های پشتیبان محرمانه و خارج Git هستند.
- worker پیامک متوقف و backend قدیمی خاموش شد؛ خاموشی عادی اتصال‌های باز را منتظر ماند و خاتمه تکمیلی لازم شد. سه migration `crm.0056`، `listings.0017` و `properties.0034` با OK روی DB اصلی اعمال شدند. migration اضافه‌ای در plan نبود.
- کنترل هش محتوا و تعداد همه جدول‌های باقی‌مانده، تغییر ناخواسته در `accounts_rolepermission` و ۸ پیوند تازه `auth_group_permissions` را آشکار کرد. علت، receiverهای موجود `ensure_permission_catalog` و `ensure_general_manager_permissions` در `ZaminexB/apps/accounts/signals.py` هنگام post_migrate است؛ این فایل در این نوبت تغییر نکرد. پیش از سرویس‌دهی، دو جدول دقیقاً از پشتیبانِ زمان توقف بازگردانده شدند. سپس محتوای **۱۱۰ جدول کاملاً برابر** با قبل بود؛ فقط جدول خالی بازنشسته، دو ستون پیش‌فرض حذف‌شده و دفتر migration از مقایسه مستثنی‌اند. اطلاعات کارکنان، رنج‌ها، عضویت، تنظیمات و مجوزهای قبلی محفوظ‌اند. شواهد before/after اولیه و final جدا نگه داشته شدند.
- backend محلی با PID۳۲۷۸۳۰ و worker با PID۳۲۷۸۳۲ راه‌اندازی شدند؛ `manage.py check` بدون مسئله و `migrate --check` موفق بود. `makemigrations --check --dry-run crm properties listings` نیز تغییر ثبت‌نشده نداشت. HTTP بدون ورود: robots.txt برابر۲۰۰؛ مسیرهای خصوصی۴۰۴ مطابق CRMEntryMiddleware. این فقط پاسخ‌گویی و محافظ ورودی است؛ آزمون نشست واردشده/فرم زنده یا مرورگر نیست.

### تحویل و اقدام بعدی
مرحله خودکار و فعال‌سازی محلی این پرونده تمام شد؛ بررسی دستی ثبت/کارشناسی/عرضه با کاربر است. frontend/build تازه اجرا نشد چون تغییر رابط تازه نداریم؛ ساخت و collect قبلی همان تحویل قبلی‌اند، نه نتیجه تازه این نوبت. dependency/config محصول تغییر نکرد؛ commit/push/استقرار بیرونی انجام نشد. هیچ فرایند تست یا خوشه خصوصی فعال نمانده؛ backend و worker عمداً فعال‌اند.

برای انتقال به مقصد دیگر: منبع و build تحویل قبلی، پشتیبان با بازیابی معتبر، preflight هر سه مقصد و توقف نویسنده‌های قدیمی لازم‌اند. اگر داده تاریخی غیرپیش‌فرض وجود داشت migration نباید دور زده شود. **post_migrate موجود می‌تواند مجوزها را دوباره تنظیم کند**؛ پیش و پس از migrate تنظیمات دسترسی را تطبیق دهید و افزایش خودکار مجوز را نپذیرید. اصلاح سراسری این receiverها در این نوبت انجام نشده و نباید انجام‌شده تلقی شود. فهرست دقیق فایل‌های همین نوبت در `docs/data/registration-supply-closure-2026-12-03/continuation-manifest.json` است؛ تغییرهای قبلی/گفتگوهای هم‌زمان به این نوبت نسبت داده نمی‌شوند.
