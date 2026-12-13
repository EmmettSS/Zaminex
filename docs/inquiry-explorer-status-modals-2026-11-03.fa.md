# وضعیت معرفی در اکسپلور و مودال بازدید/پیگیری — ۳ نوامبر ۲۰۲۶

## گزارش کاربر و اصلاح

کاربر تصویر اکسپلور داخل درخواست را فرستاد: با وجود اصلاح قبلی پیشنهادهای تطبیق، روی کارت اکسپلور هنوز «معرفی به این متقاضی» دیده می‌شد. اصلاح قبلی روی MatchPanel بود و کارت و جزئیات اکسپلور از آن وضعیت استفاده نمی‌کردند؛ این مورد به کش یا نیاز به refresh نسبت داده نشد. سپس کاربر خواست ثبت بازدید و پیگیری در مودال باشد.

اکنون explore با inquiry_id پس از همان کنترل دسترسی درخواست و تقاطع فایل‌های مجاز، وضعیت معرفی همان درخواست/فایل را در سرور با دو Exists مشخص می‌کند: already_introduced برای OPEN و previously_introduced برای هر سابقه. این annotate فقط در زمینه درخواست مجاز اعمال می‌شود؛ درخواست نامعتبر/خارج دسترسی همان قواعد قبلی را دارد. اکسپلور مستقل اطلاعات سابقه درخواست دیگر را نمی‌گیرد و فیلدها پیش‌فرض false دارند. query جدا به‌ازای هر کارت اضافه نشده است.

کارت و مودال جزئیات از label مشترک استفاده می‌کنند: معرفی باز «قبلاً معرفی شده» و دکمه غیرفعال؛ سابقه بسته بدون معرفی باز «معرفی مجدد»؛ بدون سابقه «معرفی به این متقاضی». مودال جزئیات چه از اکسپلور و چه از پیشنهاد تطبیق، همان وضعیت شناخته‌شده را دریافت می‌کند. بررسی نهایی available-listings پیش از ارسال و idempotency بک‌اند همچنان حفظ است؛ stale شدن صفحه اجازه ساخت معرفی OPEN تکراری نمی‌دهد. عنوان معرفی در اکسپلور عمومی بدون زمینه درخواست تغییر نکرده است.

ثبت بازدید و پیگیری روی معرفی اکنون AccessibleModal موجود را باز می‌کند، با همان API و شناسه‌های واقعی نوبت قبل. فرم پس از موفقیت بسته می‌شود و نتیجه در همان معرفی/پیگیری‌ها تازه است. خطای ذخیره، اطلاعات و مودال را حفظ می‌کند؛ بستن/انصراف هنگام ذخیره غیرفعال است. پیام موفقیت فقط یک‌بار در صفحه اعلام می‌شود و پیام خطا داخل مودال است.

بررسی نشان داد guard بارگذاری در InquiriesPage هنگام refresh، حتی محتوای دریافت‌شده را unmount می‌کرد؛ با مودال، این باعث از دست‌رفتن فرم باز می‌شد. اکنون محتوای موجود برای همان URL هنگام تازه‌سازی حفظ می‌شود؛ URL تازهٔ بدون داده هنوز بارگذاری و خطا هنوز حالت خطا دارد. دادهٔ درخواست دیگر به‌عنوان دادهٔ درخواست جدید استفاده نمی‌شود.

## مسیر دقیق فایل‌های همین نوبت و دلیل

- `ZaminexB/apps/listings/views.py`: Exists وضعیت معرفی در explore زمینه درخواست، پس از احراز دسترسی فعلی.
- `ZaminexB/apps/listings/serializers.py`: دو فیلد خواندنی افزایشی در StaffPropertyFileCardSerializer با پیش‌فرض false برای زمینه عمومی.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: گسترش چرخه باز/بسته/معرفی مجدد با بررسی همان پرچم‌ها از API واقعی اکسپلور.
- `ZaminexF/src/shared/lib/propertyFileExplore.ts`: نوع اختیاری پرچم‌ها و تابع مشترک inquiryIntroductionLabel.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx`: متن و غیرفعال‌بودن دکمه کارت و انتقال وضعیت همان کارت به جزئیات.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileDetailModal.tsx`: دکمه معرفی با وضعیت همان درخواست، بدون تغییر رفتار اکسپلور عمومی.
- `ZaminexF/src/features/crm/components/IntroductionFilePicker.tsx`: انتقال وضعیت معرفی از تطبیق به پنجره جزئیات مشترک.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: ثبت بازدید/پیگیری در AccessibleModal، بستن فقط پس از موفقیت و حذف پیام موفقیت تکراری.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: حفظ محتوای موجود حین refresh برای جلوگیری از بسته‌شدن فرم/مودال باز.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: آزمون مودال بازدید/پیگیری و انصراف؛ انتظار بسته‌شدن واقعی مودال پس از ذخیره پیش از اقدام بعدی.
- `ZaminexF/src/features/propertyFiles/explorerIntroductionState.runtime.test.tsx`: فایل تازه؛ سه متن واقعی کارت، عدم ارسال دوباره معرفی باز، معرفی مجدد و دکمه غیرفعال جزئیات واقعی.
- `DESIGN.md`: قرارداد یکسان اکسپلور/تطبیق و فرم مودالی.
- `docs/inquiry-explorer-status-modals-2026-11-03.fa.md`: همین گزارش و دارایی‌های ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود واحد تحویل.

تغییرات قبلی مخزن به این نوبت نسبت داده نمی‌شوند. migration، ساختار دیتابیس، داده اصلی، تنظیمات یا وابستگی تازه تغییر نکرده‌اند. فیلدهای API افزایشی و خواندنی هستند؛ کنترل دسترسی قبلی حذف نشده است. بک‌اند و فرانت هم‌نسخه با build خروجی یا ساخت در مقصد و reload سرویس بک‌اند منتقل شوند. مرورگر طبق دستور کاربر اجرا نشده و تصویر ارسالی شاهد گزارش خود کاربر است؛ تأیید مرورگری تازه ادعا نمی‌شود. commit، push یا استقرار خارجی انجام نشده است. نتیجه واقعی بررسی و همه خروجی‌های ساخته/ویرایش/حذف‌شده در ادامه می‌آیند.


## سه اصلاح تکمیلی به درخواست کاربر

پس از درخواست مودال، کاربر هم‌خوانی مرحله/تب، جلوگیری از دو بازدید برای یک درخواست و فایل عرضه و بازگشت منوی درخواست‌ها به فهرست را خواست. پیش‌فرض معرفی‌شده اکنون فقط مرحله matching است؛ ورود به درخواست مرحله viewings، تب بازدیدها را باز می‌کند و ثبت بازدید موفق نیز صریحاً همین تب را انتخاب می‌کند. معرفی موفق پیش از ثبت بازدید همچنان معرفی‌شده را باز می‌کند؛ انتخاب دستی تب مجاز است.

در schedule_viewing، ابتدا ردیف Inquiry قفل می‌شود و سپس معرفی؛ همه ایجادهای بازدید همین درخواست، حتی معرفی‌های متفاوت، با هم سریالی می‌شوند. پس از کنترل دسترسی قبلی، تکرار دقیق معرفی/زمان بازِ قبلی همان رکورد را برمی‌گرداند؛ هر بازدید دیگر برای همان inquiry و property_file، حتی از معرفی مجدد و حتی با زمان متفاوت، با خطای فارسی رد می‌شود. داده‌های قدیمی دارای تکرار حذف نمی‌شوند؛ migration یا constraint دیتابیس افزوده نشده و این قاعده در سرویس تراکنشی ایجاد اعمال می‌شود. هر مسیر فعلی ایجاد بازدید از همین سرویس استفاده می‌کند.

در کارت معرفی، وجود بازدید روی همان درخواست/فایل با عنوان بازدید ثبت شده مشخص و ایجاد تازه غیرفعال است؛ ویزارد نیز ثبت دوباره همان فایل را غیرفعال می‌کند. این قاعده به نوع زمان باز/تمام‌شده محدود نشده است.

InquiriesPage قبلاً فقط شناسه غیرخالیِ ورودی را کپی می‌کرد؛ null شدن شناسه پس از کلیک منو را نادیده می‌گرفت. اکنون null نیز انتخاب داخلی را پاک می‌کند و منوی درخواست متقاضیان، فهرست را باز می‌کند. آزمون rerender با initialRecordId=null این رفتار را پوشش می‌دهد.

فایل‌های تکمیلی همین نوبت:

- `ZaminexB/apps/crm/services/inquiry_workflow.py`: قفل درخواست پیش از معرفی و جلوگیری از ایجاد بازدید دوم برای زوج درخواست/عرضه، همراه حفظ تکرار دقیق idempotent.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: تکرار دقیق همان بازدید، رد زمان متفاوت و رد دورزدن از معرفی مجدد با حفظ یک رکورد.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: هماهنگی مرحله بازدید و انتخاب تب پس از ثبت؛ پاک‌کردن انتخاب وقتی شناسه ورودی null می‌شود؛ تشخیص بازدید همان فایل در معرفی‌های متفاوت.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: اعلام نوع اقدام موفق به والد و دکمه بازدید ثبت شده/غیرفعال.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: غیرفعال‌کردن ثبت بازدید فایل دارای بازدید قبلی در ویزارد نیز.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: انتخاب تب بازدید پس از ثبت، بازگشت دستی به معرفی برای پیگیری و بازگشت منو به فهرست.


آزمون رد بازدید دوم نشان داد create بازدید، خطای ValidationError سرویس Django را به پاسخ ۴۰۰ تبدیل نمی‌کرد؛ خطا تا API بالا می‌رفت. `ZaminexB/apps/crm/views.py` نیز در همین نوبت فقط برای افزودن convert_errors به ViewingViewSet.create تغییر کرد؛ پیام تکرار اکنون خطای اعتبارسنجی فارسی API است. خود schedule_viewing نیز transaction.atomic صریح دارد تا بدون Idempotency-Key و بدون تکیه به تراکنش تست، قفل درخواست و ایجاد وظیفه/بازدید تراکنشی باشند.


برای رفع ابهام تصویر تکمیلی کاربر، بالای جزئیات نشان صریح «مرحله پرونده: …» از همان deriveInquiryStep و INQUIRY_STEPS ویزارد اضافه شد؛ عنوان دکمهٔ بالایی به «مشاهده مراحل درخواست» تغییر کرد تا با اقدام مرحله جاری هم‌معنا و گمراه‌کننده نباشد. آزمون ورود به پرونده دارای stage=viewings تأیید می‌کند تب بازدیدها و نشان مرحله بازدید نمایش داده شوند و default معرفی آن را بازنویسی نکند. اطلاعات قدیمی دارای دو بازدید دست‌نخورده ماند؛ اصلاح قاعده، بازدید تازه را مسدود می‌کند و سابقه را پاک نمی‌کند.


## نتیجه بررسی نهایی

۴۲ آزمون بک‌اند در apps.crm.tests.test_inquiry_workflow و apps.listings.tests_staff_explorer روی پایگاه مستقل موفق شدند؛ پاسخ پرچم‌های اکسپلور، عدم افشای زمینه غیرمجاز در قواعد قبلی، چرخه معرفی، بازدید تکراری/معرفی مجدد و اکسپلور مستقل پوشش دارند. مجموعه کامل فرانت ۵۷۰ آزمون در ۶۸ فایل موفق شد. پس از تغییر کوچک نشان مرحله/عنوان دکمه و افزودن آزمون ورود به مرحله بازدید، ۱۹ آزمون مرتبط در دو فایل موفق؛ تکرار کل مجموعه پس از این تغییر کوچک انجام نشد. lint/build نهایی، manage.py check محیط اصلی پس از build و diff-check موفق بودند.

در اجرای اولیه، آزمونِ رد بازدید دوم، خطای تبدیل‌نشده API را آشکار کرد؛ پس از افزودن convert_errors و transaction.atomic صریح و اجرای مجدد، هر ۴۲ آزمون موفق شدند. آزمون مودال نیز خالی‌شدن فرم در refresh و پیام موفقیت دوگانه را آشکار کرد؛ هر دو علت اصلاح شدند. هشدار locale فقط در پایگاه مستقل آزمون ماند؛ هشدار build قدیمیِ شروع تست با build نهایی برطرف شد.

مرورگر و کل بک‌اند خارج دو گروه نام‌برده اجرا نشدند. داده اصلی و بازدیدهای تکراری قدیمی حذف/تغییر نکرده‌اند؛ migration، تنظیمات و وابستگی تازه نداریم. commit، push و استقرار خارجی انجام نشدند.

## خروجی‌های ساخت از ابتدای همین نوبت تا build نهایی

تمام مسیرهای زیر خروجی Vite هستند؛ manifest و importهای وابسته با هش‌های جدید هماهنگ شده‌اند. خروجی ساخت سایر تغییرات از قبل موجود سورس را نیز بسته‌بندی می‌کند؛ آن تغییرات به این نوبت نسبت داده نمی‌شوند.

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-CB7mXx1D.js`
- `ZaminexB/static/frontend/assets/ActionMenu-Bmx2YLAG.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-iY9D6Nur.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-kF0Ed1Si.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-C92MLA-0.js`
- `ZaminexB/static/frontend/assets/App-Dxc8kQWu.js`
- `ZaminexB/static/frontend/assets/AreaChart-Crz0epOM.js`
- `ZaminexB/static/frontend/assets/AttributesPage-Cr6M61zM.js`
- `ZaminexB/static/frontend/assets/Badge-BdcEiBRo.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-Dz_fjRQp.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CsusWKtb.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DJaApKqx.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DKHfkr3s.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-C1HwKOcq.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DujSVmcx.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-D4kZxqmi.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-ChLcfCt8.js`
- `ZaminexB/static/frontend/assets/CrmPages-AkbEsLVq.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-BNOcFmd6.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-KIMA62ej.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BupHH9kk.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-M5CUF0qX.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C3mBa313.js`
- `ZaminexB/static/frontend/assets/EmptyChart-DIpYjFmD.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CRbOWYpj.js`
- `ZaminexB/static/frontend/assets/Input-BGvJDgI4.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-Cm0_ngbb.js`
- `ZaminexB/static/frontend/assets/KpiCard-DKqhp-ol.js`
- `ZaminexB/static/frontend/assets/LocationSelect-B-yqf1qx.js`
- `ZaminexB/static/frontend/assets/LoginPage-CvFPBm1m.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DRPDBmNA.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-B1erDz4D.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DnE3sQmQ.js`
- `ZaminexB/static/frontend/assets/PageHeader-DmyeoA8p.js`
- `ZaminexB/static/frontend/assets/Pagination-BGmq3JwV.js`
- `ZaminexB/static/frontend/assets/PieChart-BaJlscWc.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CfeHaHek.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CsbS-F0X.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-utjJBKql.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CqLTF_3-.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-2E_0llnf.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DhXRLOz8.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CFM9wNeG.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CL1wA_Qq.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CSJiukuw.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-B_TVZuZc.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Ca_tKddL.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BIC55TZ6.js`
- `ZaminexB/static/frontend/assets/RadarChart-CHZuY6EN.js`
- `ZaminexB/static/frontend/assets/SelectField-DKziZnH6.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CKtO0ZDE.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BL_0zpI7.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-AcdwVihx.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BDqCq-xG.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CU-9qTe5.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BLFIYGj0.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-D458aTcm.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CzErXMUx.js`
- `ZaminexB/static/frontend/assets/YAxis-Bel8MnKK.js`
- `ZaminexB/static/frontend/assets/archive-6YC9LyGZ.js`
- `ZaminexB/static/frontend/assets/arrow-left-O8GCbYy_.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CK2zpt6B.js`
- `ZaminexB/static/frontend/assets/building-Bgsf32Lm.js`
- `ZaminexB/static/frontend/assets/chevron-up-DhaQo9AM.js`
- `ZaminexB/static/frontend/assets/circle-alert-BgvRfUlX.js`
- `ZaminexB/static/frontend/assets/clock-3-a-UwlzPm.js`
- `ZaminexB/static/frontend/assets/clock-BvuHlkkK.js`
- `ZaminexB/static/frontend/assets/download-DbdishTk.js`
- `ZaminexB/static/frontend/assets/eye-CBn28LY_.js`
- `ZaminexB/static/frontend/assets/funnel-Xa8RypTQ.js`
- `ZaminexB/static/frontend/assets/grip-vertical-BYPS22vb.js`
- `ZaminexB/static/frontend/assets/history-B6OBWirK.js`
- `ZaminexB/static/frontend/assets/image-DbM7LVBT.js`
- `ZaminexB/static/frontend/assets/layers-4ysyERcV.js`
- `ZaminexB/static/frontend/assets/leaflet-CIBhSfGz.js`
- `ZaminexB/static/frontend/assets/list-QBwK0CDf.js`
- `ZaminexB/static/frontend/assets/loader-circle-yzWJjPMw.js`
- `ZaminexB/static/frontend/assets/mail-qGoE0ejU.js`
- `ZaminexB/static/frontend/assets/main-TN2qYjV5.js`
- `ZaminexB/static/frontend/assets/message-square-B-HOsPGv.js`
- `ZaminexB/static/frontend/assets/pageQuery-rWIbuKel.js`
- `ZaminexB/static/frontend/assets/pen-BGSSKWxh.js`
- `ZaminexB/static/frontend/assets/phone-cR-UU1aw.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CohQ7uhJ.js`
- `ZaminexB/static/frontend/assets/ruler-Cllhmmh4.js`
- `ZaminexB/static/frontend/assets/search-BLwf7o1t.js`
- `ZaminexB/static/frontend/assets/send-Bs97f_O2.js`
- `ZaminexB/static/frontend/assets/smartphone-qxn814L9.js`
- `ZaminexB/static/frontend/assets/sparkles-BGZlVOVD.js`
- `ZaminexB/static/frontend/assets/tag-CpG-PzXP.js`
- `ZaminexB/static/frontend/assets/target-Dixe2AOS.js`
- `ZaminexB/static/frontend/assets/trash-2-DtlWfSkm.js`
- `ZaminexB/static/frontend/assets/upload-CltciDdr.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-D4ng5uHw.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CPZwlHIZ.js`
- `ZaminexB/static/frontend/assets/useRoles-DMAkkaNH.js`
- `ZaminexB/static/frontend/assets/user-round-BfnxKKMI.js`
- `ZaminexB/static/frontend/assets/x-Deqcfbxi.js`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-Br0VH6iR.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BU5uTvGV.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-BsVj3G5L.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-C1CTOr7R.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B-fuxcgK.js`
- `ZaminexB/static/frontend/assets/App-CfYwhYcS.js`
- `ZaminexB/static/frontend/assets/AreaChart--q0UeSaB.js`
- `ZaminexB/static/frontend/assets/AttributesPage-C1VxQJmx.js`
- `ZaminexB/static/frontend/assets/Badge-DdLmdYS2.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CF2vFcKY.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DqlBOU-f.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DyEScIwo.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Cw-ah0Za.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Dj1JkBpf.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-OnAxrRIX.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BzExDGTZ.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-CpA3Rb3L.js`
- `ZaminexB/static/frontend/assets/CrmPages-Bqp1qnad.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-C_dDz8KX.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CAvVhRbl.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-8VorVRLE.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-Ceq839mG.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CrBlr6Pw.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BNYU2Ql3.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-D0JLacSj.js`
- `ZaminexB/static/frontend/assets/Input-DR8EkXjl.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BByoVjVM.js`
- `ZaminexB/static/frontend/assets/KpiCard-BFQFc944.js`
- `ZaminexB/static/frontend/assets/LocationSelect-U7KUFXvs.js`
- `ZaminexB/static/frontend/assets/LoginPage-BtS2S1-p.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Bx49aguv.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-KSnKnyy9.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DztqMWm8.js`
- `ZaminexB/static/frontend/assets/PageHeader-BhJrdOaq.js`
- `ZaminexB/static/frontend/assets/Pagination-U53yfVFt.js`
- `ZaminexB/static/frontend/assets/PieChart-Dq7-GWvD.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DG6GC9Fw.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CkXA4-oX.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-B7Oy3bGD.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CJDCfeT0.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-TVXwwe5n.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DiNG0_Fz.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-Wdw9Ba3Q.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-hLhW6WIN.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-_HhVr9Ei.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DWttRz1z.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CzXADI7R.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DxDZNiyy.js`
- `ZaminexB/static/frontend/assets/RadarChart-BHPL-rRx.js`
- `ZaminexB/static/frontend/assets/SelectField-C7VwydUO.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DQiRQyz-.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CO_R0CVB.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-LuPr7kDE.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DYQhRQRs.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CeFw5tGf.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-P_4q35Cd.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-I1Zo8ow-.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CFa6bl0r.js`
- `ZaminexB/static/frontend/assets/YAxis-BZKa-auA.js`
- `ZaminexB/static/frontend/assets/archive-DKGqxjYV.js`
- `ZaminexB/static/frontend/assets/arrow-left-BdBHpy9A.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-II6SD_xj.js`
- `ZaminexB/static/frontend/assets/building-78YLU8eZ.js`
- `ZaminexB/static/frontend/assets/chevron-up-UuzMBPbx.js`
- `ZaminexB/static/frontend/assets/circle-alert-BYBTRcTb.js`
- `ZaminexB/static/frontend/assets/clock-3-CP0T0imz.js`
- `ZaminexB/static/frontend/assets/clock-C5Hqsujb.js`
- `ZaminexB/static/frontend/assets/download-BvaVP5cD.js`
- `ZaminexB/static/frontend/assets/eye-CaHaaD5B.js`
- `ZaminexB/static/frontend/assets/funnel-bYVFr45q.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CrHgn7we.js`
- `ZaminexB/static/frontend/assets/history-BULwO3OD.js`
- `ZaminexB/static/frontend/assets/image-BzDzU_kB.js`
- `ZaminexB/static/frontend/assets/layers-CHL2hWiE.js`
- `ZaminexB/static/frontend/assets/leaflet-DE7UOxCt.js`
- `ZaminexB/static/frontend/assets/list-BEYhsI07.js`
- `ZaminexB/static/frontend/assets/loader-circle-bQJwLhhf.js`
- `ZaminexB/static/frontend/assets/mail-8fEyeTuD.js`
- `ZaminexB/static/frontend/assets/main-DLw7uL9V.js`
- `ZaminexB/static/frontend/assets/message-square-BdXoql0w.js`
- `ZaminexB/static/frontend/assets/pageQuery-7FEa2DsB.js`
- `ZaminexB/static/frontend/assets/pen-CjtJshnA.js`
- `ZaminexB/static/frontend/assets/phone-CuDbNeLY.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BZ7_1A1Y.js`
- `ZaminexB/static/frontend/assets/ruler-Njvnw_Oa.js`
- `ZaminexB/static/frontend/assets/search-Cn76b0RP.js`
- `ZaminexB/static/frontend/assets/send-D3vLXMLF.js`
- `ZaminexB/static/frontend/assets/smartphone-BeRuMltw.js`
- `ZaminexB/static/frontend/assets/sparkles-BHiXU4FG.js`
- `ZaminexB/static/frontend/assets/tag-C6SJw974.js`
- `ZaminexB/static/frontend/assets/target-MpRonhrG.js`
- `ZaminexB/static/frontend/assets/trash-2-BnPo4dOS.js`
- `ZaminexB/static/frontend/assets/upload-YtEU-4FE.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-D-s35UZj.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B4s9K0nP.js`
- `ZaminexB/static/frontend/assets/useRoles-B1xboyKp.js`
- `ZaminexB/static/frontend/assets/user-round-DZHJ5MvY.js`
- `ZaminexB/static/frontend/assets/x-D6B8RzUY.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
