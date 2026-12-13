# کارت عکس‌دار معرفی و بازدید، جست‌وجوی مبلغ بازه‌ای — ۳ نوامبر ۲۰۲۶

## خواسته و رفتار نهایی
کاربر برای تشخیص ملک، کارت‌های معرفی و سپس بازدید را عکس‌دار و مشابه فایل‌های عرضه خواست و اقدام‌های توافق‌شده را زیر آن خواست. کارت مشترک اکنون تصویر اصلی واقعی ملک، عنوان، نوع معامله/ملک، شهر/محله، متراژ و مبلغ فعلی فایل دارد. عکس بر اساس همان serializer اکسپلور (sort_order و شناسه) انتخاب می‌شود؛ نبود/خرابی عکس، «بدون تصویر» دارد. وضعیت علاقه، بسته/باز، زمان/نتیجه بازدید و همه اقدام‌ها زیر کارت باقی‌اند. پیگیری آخر ردیف است و قبل از بازخورد مجاز می‌ماند؛ ثبت بازدید همچنان علاقه‌مندی لازم دارد. مبلغ با برچسب «مبلغ فعلی فایل» از snapshot زمان معرفی متمایز است؛ snapshot قدیمی حذف یا بازنویسی نشده است.

کارت در تب‌های معرفی و بازدید جزئیات درخواست، مراحل چهار/پنج ویزارد، فهرست معرفی مستقل و بازدیدهای منتخب آن و کارت بازدید روز انتخاب‌شده در تقویم به‌کار رفته است. لیست‌های اصلی درخواست/ویزارد کارت دو ستونه دارند؛ خود خانه‌های کوچک تقویم و خلاصه امروز/هفته، خلاصه متنی‌اند و به کارت عکس‌دار روز منتخب ختم می‌شوند.

کاربر علت نبود فیلتر مبلغ و ثابت‌بودن متراژ را پرسید؛ فرم اکسپلور واقعاً فیلدهای صریح دارد و از تنظیمات ویژگی‌ها خودکار تولید نمی‌شود. سپس جست‌وجوی بازه‌ای خواست، موقتاً selectbox پیشنهاد داد و نهایتاً input تایپی را ترجیح داد. نتیجه نهایی input است: حداقل/حداکثر فروش، ودیعه و اجاره ماهانه، کنار حداقل/حداکثر متراژ موجود. مبلغ‌ها تومان، با Input isPrice مشترک، کاما و عبارت فارسی‌اند. خالی = بدون محدودیت؛ هر بازه مستقل و همه فیلترهای واردشده با AND اعمال می‌شوند. جست‌وجوی درخواست همچنان شرط نوع معامله مجاز و دسترسی خود درخواست را حفظ می‌کند.

## منطق سرور
API اکسپلور `saleMin/saleMax`، `depositMin/depositMax` و `rentMin/rentMax` می‌پذیرد. حدهای مرزی شامل‌اند؛ فیلتر پیش از شمارش و pagination روی ستون واقعی فایل اعمال می‌شود. عدد منفی/نامعتبر و حداقل بزرگ‌تر از حداکثر با ۴۰۰ فارسی رد می‌شود. متراژ هم بازه وارونه را رد و ورودی خالی/فاصله را بی‌محدودیت می‌داند. مبلغ نامعلوم/توافقی با عدد مقایسه‌پذیر نیست و با فیلتر عددی حذف می‌شود؛ این تصمیم نسبت به helper قدیمیِ سقف مبلغ که null را نیز عبور می‌داد اصلاح رفتاری است.

`property_file_card` افزایشی و read-only در پاسخ Introduction و Viewing است؛ همان PublicPropertyFileSerializer موجود، بدون اطلاعات خصوصی مالک/نشانی داخلی، استفاده می‌شود. مجوز و scope خود endpointها تغییر نکرده‌اند. select_related و prefetch تصاویر از دریافت جداگانه تصویر/ملک برای هر کارت جلوگیری می‌کند. API در پاسخ ایجاد نیز تصویر واقعی را می‌دهد؛ فرانت داده نمایشی جعلی یا درخواست جداگانه برای هر کارت نمی‌سازد.

## فایل‌های این نوبت و دلیل
- `ZaminexB/apps/crm/serializers.py`: فیلد خواندنی property_file_card روی معرفی و بازدید، با serializer موجود فایل عرضه.
- `ZaminexB/apps/crm/views.py`: بارگیری مرتبط ملک/نوع/محله/کارشناسان و prefetch تصاویر در queryset معرفی و بازدید؛ دسترسی‌ها حفظ‌اند.
- `ZaminexB/apps/listings/views.py`: تبدیل سقف‌های مبلغ به بازه شش‌پارامتری با اعتبارسنجی و مقایسه واقعی، رد بازه وارونه متراژ؛ حذف ثابت سقف بی‌مصرف.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: آزمون معرفی و بازدید با تصویر واقعیِ مسیر ذخیره‌شده و یکسان‌بودن payload کارت. هیچ فایل تصویری واقعی به داده اصلی اضافه نشده است.
- `ZaminexB/apps/listings/tests_staff_explorer.py`: آزمون هر سه بازه مبلغ، شامل مرز، حذف مبلغ نامعلوم، رد منفی/وارونه و متراژ وارونه/خالی.
- `ZaminexF/src/features/crm/components/PropertyFileActivityCard.tsx` (جدید): کارت مشترک تصویر/مشخصات و محل children برای اقدام‌ها، بارگیری lazy، alt فارسی و fallback تصویر.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: جایگزینی رکورد متنی تب معرفی/بازدید با کارت عکس‌دار دو ستونه؛ حفظ اقدام‌ها و وضعیت‌ها.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: کارت مشترک در معرفی‌شده‌ها و بازدید ویزارد؛ حفظ شرط مرحله/مرور خواندنی و اقدام‌ها.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: کارت عکس‌دار برای فهرست معرفی مستقل و بازدیدهای منتخب همان صفحه؛ انتخاب معرفی و اقدام‌ها حفظ‌اند.
- `ZaminexF/src/features/crm/pages/ViewingsPage.tsx`: کارت عکس‌دار رکوردهای روز منتخب؛ خود تقویم/خلاصه‌های کوتاه تغییر کارکرد ندارند.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx`: شش ورودی مبلغ تایپی با Input isPrice مشترک و ارسال همان فیلترهای اعمال‌شده.
- `ZaminexF/src/shared/lib/propertyFileExplore.ts`: شش کلید مبلغ و پیش‌فرض خالی در نوع فیلتر اکسپلور؛ builder موجود پارامترها را منتقل می‌کند.
- `ZaminexF/src/features/crm/propertyActivityCards.runtime.test.tsx` (جدید): نمایش عکس واقعی/اقدام زیر آن، fallback خرابی عکس و ارسال حدود مبلغ خام تومان همراه inquiry_id به جست‌وجوی واقعی.
- `DESIGN.md`، همین گزارش و `docs/DEVELOPER-HANDOFF.fa.md`: ثبت تصمیم نهایی تایپی و قرارداد کارت/جست‌وجو.

تغییرات قبلی مخزن به این نوبت نسبت داده نمی‌شوند.

## انتقال و داده
مدل، migration، داده اصلی، تنظیمات و وابستگی تغییر نکردند. تصاویر قبلی استفاده می‌شوند و فایل رسانه‌ای جدید برای محیط اصلی ساخته نشده است. بک‌اند و فرانت هم‌نسخه منتقل و سرویس بک‌اند reload شود؛ خروجی build محلی یا ساخت در مقصد لازم است. مسیر media موجود باید مانند قبل قابل ارائه باشد. commit، push یا استقرار خارجی انجام نشده است. فیلترها از پنل قابل ساخت/تنظیم نشده‌اند؛ این نوبت فرم مشخص فعلی را تکمیل می‌کند.

## بررسی‌های واقعی
۵۲ آزمون گروه‌های apps.crm.tests.test_inquiry_workflow و apps.listings.tests_staff_explorer روی پایگاه مستقل موفق شدند. پس از آخرین تکمیل اعتبارسنجی بازه متراژ، آزمون بازه‌های مبلغ/متراژ دوباره مستقل و موفق اجرا شد. ۴۹ آزمون هدفمند رابط/دامنه موفق و سپس مجموعه کامل فرانت شامل ۵۸۰ آزمون در ۷۰ فایل با دو worker موفق شد. lint/build نهایی (۹٫۸۹ ثانیه)، check محیط اصلی پس از build و diff-check موفق بودند. هنگام جایگزینی پوسته کارت، یک خطای موقت JSX در lint شناسایی و قبل از آزمون‌های موفق اصلاح شد؛ suppress/skip اضافه نشده است. هشدار locale قدیمی pg_trgm در پایگاه مستقل باقی است؛ هشدار build قدیمی هنگام شروع آزمون با ساخت نهایی رفع شد. مرورگر طبق دستور کاربر و کل بک‌اند خارج گروه‌های نام‌برده اجرا نشدند؛ تأیید ظاهری مرورگر ادعا نمی‌شود.

## مسیر دقیق دارایی‌های خروجی ساخت
خروجی Vite در ZaminexB/static/frontend بازسازی شد؛ تغییر hash و importها ناشی از این ساخت است.

ساخته‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-UXSK62yb.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CoyEgBWG.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CEH4iisv.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BNNIBW-L.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B38-29Ko.js`
- `ZaminexB/static/frontend/assets/App-CVlFzVio.js`
- `ZaminexB/static/frontend/assets/AreaChart-BedvgPZr.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BYZwQgRU.js`
- `ZaminexB/static/frontend/assets/Badge-ppcT8kC7.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-Dch9Ystj.js`
- `ZaminexB/static/frontend/assets/CityCombobox-B9w3YPY8.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Dw8T6n7g.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-B-MsxudD.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DjW6wkPQ.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BJs6jT8A.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CWHBpQ-8.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DWCjC_UW.js`
- `ZaminexB/static/frontend/assets/CrmPages-CnnRwK-w.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CBWXNPTh.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-BUKgTswm.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-L5sTXaLr.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CRHoXvgE.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C7vf6FUg.js`
- `ZaminexB/static/frontend/assets/EmptyChart-B6Cxf0N7.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-GTct1Iww.js`
- `ZaminexB/static/frontend/assets/Input-CW1aZP5K.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BvPYUOef.js`
- `ZaminexB/static/frontend/assets/KpiCard-D44kxASk.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DIX97m5Y.js`
- `ZaminexB/static/frontend/assets/LoginPage-ieKxp78d.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-D1EUotie.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-6GAII5JH.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DCn8lnTL.js`
- `ZaminexB/static/frontend/assets/PageHeader-Cxtagqjd.js`
- `ZaminexB/static/frontend/assets/Pagination-Sch4H3TV.js`
- `ZaminexB/static/frontend/assets/PieChart-TlERiwLr.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-qHFtIeCY.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CGnBvzEC.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BoAQbFRx.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DNgUqWnq.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-D25Hjxbt.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-D2IcMZJx.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-cJmNkqwt.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Bhix-ybt.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DxXeiOaG.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-mqwausug.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BFpEwtRw.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-ZpoulPyO.js`
- `ZaminexB/static/frontend/assets/RadarChart-CoWvyJag.js`
- `ZaminexB/static/frontend/assets/SelectField-8rJKNRTw.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Ir5d_epG.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BJvJKOvk.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-uDP83BOv.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Cyccszao.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-B8j4YA-p.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-tPyExsAl.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-oUlii5Di.js`
- `ZaminexB/static/frontend/assets/TicketsPage-7UQKKuD7.js`
- `ZaminexB/static/frontend/assets/YAxis-JloGaPAJ.js`
- `ZaminexB/static/frontend/assets/archive-CBG5p-hr.js`
- `ZaminexB/static/frontend/assets/arrow-left-Cw_MLHRl.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BMU8j98f.js`
- `ZaminexB/static/frontend/assets/building-DP5TSfeP.js`
- `ZaminexB/static/frontend/assets/chevron-up-Dh5jsJnB.js`
- `ZaminexB/static/frontend/assets/circle-alert-OijYdx6X.js`
- `ZaminexB/static/frontend/assets/clock-3-EQMTrExa.js`
- `ZaminexB/static/frontend/assets/clock-CsCvOjox.js`
- `ZaminexB/static/frontend/assets/download-B06v-xF2.js`
- `ZaminexB/static/frontend/assets/eye-asWhTFMQ.js`
- `ZaminexB/static/frontend/assets/funnel-q7cVV0xh.js`
- `ZaminexB/static/frontend/assets/grip-vertical-LaeNJa5F.js`
- `ZaminexB/static/frontend/assets/history-B04RwvBf.js`
- `ZaminexB/static/frontend/assets/image-DG3R6zRW.js`
- `ZaminexB/static/frontend/assets/layers-BlGwVQkU.js`
- `ZaminexB/static/frontend/assets/leaflet-DHZUHheT.js`
- `ZaminexB/static/frontend/assets/list-CTu2XjaC.js`
- `ZaminexB/static/frontend/assets/loader-circle-BfjXneGv.js`
- `ZaminexB/static/frontend/assets/mail-ZOZcSwn1.js`
- `ZaminexB/static/frontend/assets/main-Cl8IQC6c.js`
- `ZaminexB/static/frontend/assets/message-square-Bkjbpb7j.js`
- `ZaminexB/static/frontend/assets/pageQuery-BXTXUSaN.js`
- `ZaminexB/static/frontend/assets/pen-Pe9Sfmwz.js`
- `ZaminexB/static/frontend/assets/phone-DRnfTjud.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CgFFtKgA.js`
- `ZaminexB/static/frontend/assets/ruler-BHiQmi-S.js`
- `ZaminexB/static/frontend/assets/search-BZxac7gF.js`
- `ZaminexB/static/frontend/assets/send-L-y8w8oi.js`
- `ZaminexB/static/frontend/assets/smartphone-ByNNijx2.js`
- `ZaminexB/static/frontend/assets/sparkles-DhJvR0Dp.js`
- `ZaminexB/static/frontend/assets/tag-LxMYjqiB.js`
- `ZaminexB/static/frontend/assets/target-CC4ARhRq.js`
- `ZaminexB/static/frontend/assets/trash-2-BxRU9NXX.js`
- `ZaminexB/static/frontend/assets/upload-BSvcGW32.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-3BF2zmO8.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B4AKxR-5.js`
- `ZaminexB/static/frontend/assets/useRoles-CTgCytlR.js`
- `ZaminexB/static/frontend/assets/user-round-DcLQPsvY.js`
- `ZaminexB/static/frontend/assets/x-BMXg_rmm.js`

حذف‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-hUvJD8Fa.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BkSocWqd.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CZLea7Gv.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DDJ6sESq.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-C3QT--LZ.js`
- `ZaminexB/static/frontend/assets/App-Dk4V7yKi.js`
- `ZaminexB/static/frontend/assets/AreaChart-q_9ysTD9.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BTJDmxe9.js`
- `ZaminexB/static/frontend/assets/Badge-BFwawbTr.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-upnOSXDF.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DIS6iRSp.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Dn6z6-w8.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DGtJFp-8.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-UfPDERQh.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DhtDZ1my.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DN-lNirW.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BLaMB3Mu.js`
- `ZaminexB/static/frontend/assets/CrmPages-CpPPhIcN.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DI-uYFwQ.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DlD_yFKy.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-C0ljAZPI.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-B53t-gWT.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DetWDYVt.js`
- `ZaminexB/static/frontend/assets/EmptyChart-58qehrRM.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-B0SeIyGi.js`
- `ZaminexB/static/frontend/assets/Input-mBtHY5tS.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BWCq_qcL.js`
- `ZaminexB/static/frontend/assets/KpiCard-RJHjuui_.js`
- `ZaminexB/static/frontend/assets/LocationSelect-CF4unsOt.js`
- `ZaminexB/static/frontend/assets/LoginPage-DL4CFrVT.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CMerYb-_.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-DpL9_txi.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-p-muVWtM.js`
- `ZaminexB/static/frontend/assets/PageHeader-C_4-gayj.js`
- `ZaminexB/static/frontend/assets/Pagination-DzYLRBgo.js`
- `ZaminexB/static/frontend/assets/PieChart-DXPmnMWs.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-Uv0efbaK.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CDjgQ-UB.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CypHIoHc.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BmK1bbm8.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-ua7p3ogw.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DzSRlwoq.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-uQdUQQYo.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-bFkPEu2d.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-B-bzV5_G.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CGL_dOUe.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Bdn8e1SG.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DTEPqmEf.js`
- `ZaminexB/static/frontend/assets/RadarChart-DePtReEP.js`
- `ZaminexB/static/frontend/assets/SelectField-CJyhh9tf.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Cvp1F6Be.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Bx6Fccws.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BchBSNVc.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-B1gskw-R.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DzyOWmsA.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-x-EU6S-c.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BpJpF-qw.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CYe2L9mD.js`
- `ZaminexB/static/frontend/assets/YAxis-CrtblXRs.js`
- `ZaminexB/static/frontend/assets/archive-Dx40xczg.js`
- `ZaminexB/static/frontend/assets/arrow-left-DJIDkbo6.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-huczE2C1.js`
- `ZaminexB/static/frontend/assets/building-BkqhmSiD.js`
- `ZaminexB/static/frontend/assets/chevron-up-CxascgOJ.js`
- `ZaminexB/static/frontend/assets/circle-alert-BKcNnmMq.js`
- `ZaminexB/static/frontend/assets/clock-3-CVacMUg5.js`
- `ZaminexB/static/frontend/assets/clock-BHxm_TQx.js`
- `ZaminexB/static/frontend/assets/download-BFUU7Tnf.js`
- `ZaminexB/static/frontend/assets/eye-Cq5X63QL.js`
- `ZaminexB/static/frontend/assets/funnel-CiHcKP0r.js`
- `ZaminexB/static/frontend/assets/grip-vertical-C4do-6Fh.js`
- `ZaminexB/static/frontend/assets/history-BIaID72U.js`
- `ZaminexB/static/frontend/assets/image-JFu2ciqU.js`
- `ZaminexB/static/frontend/assets/layers-VkL-GsrV.js`
- `ZaminexB/static/frontend/assets/leaflet-CkyB_ogu.js`
- `ZaminexB/static/frontend/assets/list-CNZ1BJt6.js`
- `ZaminexB/static/frontend/assets/loader-circle-yOWAAn3c.js`
- `ZaminexB/static/frontend/assets/mail-33c34qw7.js`
- `ZaminexB/static/frontend/assets/main-BzOWpoe_.js`
- `ZaminexB/static/frontend/assets/message-square-DQMH6kEr.js`
- `ZaminexB/static/frontend/assets/pageQuery-B7qDTxn0.js`
- `ZaminexB/static/frontend/assets/pen-DhdMsyHK.js`
- `ZaminexB/static/frontend/assets/phone-CzDU-nob.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CYIACc3G.js`
- `ZaminexB/static/frontend/assets/ruler-CseLJpdl.js`
- `ZaminexB/static/frontend/assets/search-Ce6jdivn.js`
- `ZaminexB/static/frontend/assets/send-Dl-0mujZ.js`
- `ZaminexB/static/frontend/assets/smartphone-FhjYlWmm.js`
- `ZaminexB/static/frontend/assets/sparkles-DS_28PRJ.js`
- `ZaminexB/static/frontend/assets/tag-CXZXUdUw.js`
- `ZaminexB/static/frontend/assets/target-DORQQOQE.js`
- `ZaminexB/static/frontend/assets/trash-2-CfzWFgq3.js`
- `ZaminexB/static/frontend/assets/upload-C8MTxtPG.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CrLzOQcR.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-D5XTCrQ5.js`
- `ZaminexB/static/frontend/assets/useRoles-DajexfWS.js`
- `ZaminexB/static/frontend/assets/user-round-CI56xGqG.js`
- `ZaminexB/static/frontend/assets/x-BbLBaqpq.js`

ویرایش‌شده:
- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
