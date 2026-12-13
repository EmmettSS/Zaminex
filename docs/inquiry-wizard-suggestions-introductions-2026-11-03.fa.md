# تفکیک پیشنهاد و معرفی در ویزارد درخواست — ۳ نوامبر ۲۰۲۶

## خواسته نهایی و رفتار
کاربر تأکید کرد منظور، ویزارد ثبت درخواست است. قبلاً مرحله سه «معرفی فایل» هم پیشنهادها را دربرمی‌گرفت و هم معرفی‌ها را؛ مرحله مستقلِ معرفی‌شده‌ها وجود نداشت و پس از معرفی از ویزارد به جزئیات می‌رفت. اکنون ویزارد هفت مرحله دارد: ثبت درخواست، تأیید و ارجاع مدیر رنج، فایل‌های پیشنهادی، معرفی‌شده‌ها، بازدید، مذاکره و قرارداد. این تصمیم جایگزین شمار شش‌مرحله‌ای قبلی می‌شود؛ فرم درخواست/نیاز دوباره جدا نشده و پذیرش مشاور برنگشته است.

مرحله سه پیشنهاد/اکسپلور و معرفی واقعی دارد؛ موفقیت معرفی، همان ویزارد را به چهار می‌برد. مرحله چهار معرفی‌ها، علاقه، دلیل عدم علاقه، پیگیری با نوع و ثبت بازدید بعد از علاقه‌مندی را نشان می‌دهد. علاقه‌مندی به‌تنهایی مرحله پنج نمی‌سازد؛ ثبت واقعی بازدید مرحله پنج را فعال می‌کند. لغو بازدید بدون رد معرفی، مرحله چهار را برمی‌گرداند؛ بسته‌شدن همه معرفی‌ها بدون جریان بعدی، مرحله سه را فعال می‌کند. قرارداد/مذاکره اولویت پیشین خود را دارند. مرور مراحل قبلی خواندنی و تیک‌ها مطابق مرحله واقعی باقی است؛ پرونده تکمیل‌شده هر هفت تیک را دارد.

به درخواست آخر کاربر، «ثبت پیگیری» آخر ردیف دکمه‌هاست. این جابه‌جایی، اجازه پیگیری پیش از بازخورد در معرفی باز را لغو نمی‌کند؛ منع پیگیری معرفی بسته/بدون علاقه و شرط علاقه‌مندی بازدید حفظ است.

برای واقعی‌بودن وضعیت ویزارد، stage مشتق‌شده API مقدار افزایشی `introductions` می‌پذیرد؛ `matching` همان پیشنهادهاست. وضعیت ذخیره‌شده جعلی در فرانت یا ستون دیتابیس تازه نداریم. تب پیش‌فرض جزئیات و شمارنده‌های فهرست نیز از همان وضعیت مشترک استفاده می‌کنند تا بین ویزارد و جزئیات اختلاف ایجاد نشود؛ طراحی کلی جزئیات و عنوان تب‌ها تغییر نکرده است.

## فایل‌های این نوبت
- `ZaminexB/apps/crm/services/inquiry_workflow.py`: عنوان پیشنهادها، stage مستقل معرفی‌شده‌ها از معرفی باز، مسئول مرحله و رویدادهای معرفی/بازدید با مرحله واقعی قبل/بعد.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: انتظار عنوان جدید و آزمون API زنجیره matching→introductions→viewings→introductions→matching؛ علاقه‌مندی بدون ثبت بازدید در معرفی‌شده‌ها می‌ماند.
- `ZaminexF/src/features/crm/lib/commercialDomain.ts`: نوع مرحله، هفت تعریف، عنوان و راهنمای اقدام مرحله معرفی‌شده‌ها.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: نوار هفت‌ستونه دسکتاپ؛ محتوای مستقل معرفی‌شده‌ها با IntroductionActions؛ ماندن در ویزارد بعد از معرفی موفق؛ انتخاب معتبر معرفی علاقه‌مند پس از دریافت/تغییر داده؛ تازه‌سازی برچسب ادامه پرونده با تغییر stage؛ مرور مرحله قبلی محفوظ.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: تب پیش‌فرض برای stage مستقل؛ حذف حدس قدیمی از تعداد معرفی‌ها که حتی سوابق بسته را مرحله جاری تلقی می‌کرد.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: انتقال دکمه ثبت پیگیری به آخر ردیف، بدون تغییر شرط مجاز بودن آن.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: شبیه‌سازی وضعیت واقعی API و آزمون پیشروی در همان ویزارد از پیشنهادها به معرفی و بازدید بدون navigate به صفحه دیگر.
- `ZaminexF/src/features/crm/inquiryInitialFlow.runtime.test.tsx`: انتظار هفت مرحله و هفت تیک برای تکمیل‌شده.
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx`: شمار گروه‌ها متناسب با مرحله مستقل.
- `ZaminexF/src/features/crm/commercialFlow.test.ts`: طول هفت و شاخص قرارداد شش (صفرمبنا).
- `DESIGN.md`، همین گزارش و `docs/DEVELOPER-HANDOFF.fa.md`: ثبت تصمیم جایگزین و انتقال.

تغییرات قدیمی مخزن به این نوبت نسبت داده نمی‌شوند.

## انتقال و دیتابیس
تغییر مدل، migration، داده اصلی، تنظیمات و وابستگی نداریم. مرحله از داده موجود مشتق می‌شود و پرونده قدیمی با معرفی باز خودکار مرحله درست دارد؛ رویدادهای تاریخی بازنویسی نشده‌اند. مصرف‌کننده پاسخ Inquiry باید کلید جدید introductions را بشناسد؛ بک‌اند و فرانت با هم منتقل و سرویس reload شود. خروجی build یا ساخت در مقصد لازم است. commit، push یا استقرار خارجی انجام نشده است. مرورگر طبق دستور کاربر اجرا نشده است.

## بررسی‌های واقعی
۳۴ آزمون بک‌اند گروه‌های test_inquiry_workflow و test_inquiry_direct_assignment روی پایگاه مستقل موفق شدند. مجموعه کامل فرانت با `npm test -- --maxWorkers=2` شامل ۵۷۸ آزمون در ۶۹ فایل موفق بود؛ پس از آخرین اصلاح انتخاب معرفی/چیدمان، ۲۲ آزمون دو فایل inquiryIntroductionFlow و inquiryInitialFlow دوباره موفق شدند. آزمون تازه، پیشروی خود ویزارد بدون navigate به جزئیات را از پیشنهاد به معرفی و سپس ثبت واقعی بازدید بررسی می‌کند. lint/build نهایی موفق (۹٫۵۰ ثانیه)، check محیط اصلی پس از build و diff-check موفق بود.
در اجرای اولیه، انتظار قدیمی شش تیک برای تکمیل‌شده و انتخاب مبهم heading هم‌نام در آزمون تازه اصلاح شد تا قرارداد هفت‌مرحله‌ای/heading سطح سه را دقیق بررسی کنند؛ تست حذف/skip نشد. یک اجرای کامل هم‌زمان با build در آزمون نامرتبط pageAccessGuard انتظار درخواست کاریز timeout داد؛ بدون تغییر کد یا timeout آزمون، مجموعه کامل با دو worker موفق شد. هشدار pg_trgm locale پایگاه مستقل باقی است؛ هشدار دارایی قدیمی پیش از build با build نهایی رفع شد. کل بک‌اند خارج گروه‌های نام‌برده و مرورگر اجرا نشدند؛ تأیید دیداری ادعا نمی‌شود.

## مسیر دقیق دارایی‌های خروجی ساخت
خروجی Vite در ZaminexB/static/frontend بازسازی شد؛ hash و importها ناشی از همین build است.

ساخته‌شده:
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

حذف‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-BkmqtPc1.js`
- `ZaminexB/static/frontend/assets/ActionMenu-9O87XUDZ.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-BFC2ZGV5.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DTdmSb_M.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-C3odmLJJ.js`
- `ZaminexB/static/frontend/assets/App-DjR90FPI.js`
- `ZaminexB/static/frontend/assets/AreaChart-Lrj0pMCl.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CogsPBoz.js`
- `ZaminexB/static/frontend/assets/Badge-CV_W5_b1.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-C1FDq1JU.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DsbiN6dO.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BtmsgzTB.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Bjxt43Jz.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CR9xezHa.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-8wJB4ohd.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-D-FFNpbL.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BMH6uqbv.js`
- `ZaminexB/static/frontend/assets/CrmPages-KScB2z0a.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DVQZl7-d.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-BzCIC9PU.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-djTZprv8.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D1PiI1jh.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-Cw5VoxC_.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BCsDCDu_.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-qL2VPeLN.js`
- `ZaminexB/static/frontend/assets/Input-CA2SFW-K.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-OMCvQjLv.js`
- `ZaminexB/static/frontend/assets/KpiCard-Cndnl0cX.js`
- `ZaminexB/static/frontend/assets/LocationSelect-CwYeCXRu.js`
- `ZaminexB/static/frontend/assets/LoginPage-C4sHIEj1.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-BYKqrLub.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BsWE3z6Q.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Bp1qdgAH.js`
- `ZaminexB/static/frontend/assets/PageHeader-DFbftgK-.js`
- `ZaminexB/static/frontend/assets/Pagination-UUtkw7QX.js`
- `ZaminexB/static/frontend/assets/PieChart-CoF2Gla3.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BOoBEY30.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D8Gsees6.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Bh75cbok.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-gGpHWD6l.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-B7xZbaiS.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-CUfxOOkG.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-plOc4yH6.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DBbfl5x_.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CENl_4y3.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CiouoOnD.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-D7F71Bru.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-fHyEJ3dK.js`
- `ZaminexB/static/frontend/assets/RadarChart-DG4mx9Mz.js`
- `ZaminexB/static/frontend/assets/SelectField-CS-H4z1q.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BME-ixHZ.js`
- `ZaminexB/static/frontend/assets/StatusBadge-DCGMw5Z8.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Cjp8CZKM.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DFNkG0_4.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DfPPsLMa.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-Bk4sq16m.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BiA8Xu4I.js`
- `ZaminexB/static/frontend/assets/TicketsPage-D47TQfzW.js`
- `ZaminexB/static/frontend/assets/YAxis-CSZKsLU0.js`
- `ZaminexB/static/frontend/assets/archive--qOrByx1.js`
- `ZaminexB/static/frontend/assets/arrow-left-CEJv_DRd.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DPf1YGTQ.js`
- `ZaminexB/static/frontend/assets/building-C2s4brvi.js`
- `ZaminexB/static/frontend/assets/chevron-up-DF_3ILgE.js`
- `ZaminexB/static/frontend/assets/circle-alert-CUbez4HI.js`
- `ZaminexB/static/frontend/assets/clock-3-CxyDWxAQ.js`
- `ZaminexB/static/frontend/assets/clock-C9_9jYqj.js`
- `ZaminexB/static/frontend/assets/download-Dfi0RpcP.js`
- `ZaminexB/static/frontend/assets/eye-DGK2m5XB.js`
- `ZaminexB/static/frontend/assets/funnel-ll-HPIGH.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DO3YpY1V.js`
- `ZaminexB/static/frontend/assets/history-Cj80h37o.js`
- `ZaminexB/static/frontend/assets/image-CbioPsDf.js`
- `ZaminexB/static/frontend/assets/layers-C0e7C3bQ.js`
- `ZaminexB/static/frontend/assets/leaflet-D9x6V5vt.js`
- `ZaminexB/static/frontend/assets/list-CzFvPdii.js`
- `ZaminexB/static/frontend/assets/loader-circle-XJ_ozPze.js`
- `ZaminexB/static/frontend/assets/mail-CII6W93_.js`
- `ZaminexB/static/frontend/assets/main-FjR5rH5z.js`
- `ZaminexB/static/frontend/assets/message-square-COLIXoRY.js`
- `ZaminexB/static/frontend/assets/pageQuery-DxuchFjr.js`
- `ZaminexB/static/frontend/assets/pen-CfTzN_cZ.js`
- `ZaminexB/static/frontend/assets/phone-YT9RZQoB.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DLcwR3jZ.js`
- `ZaminexB/static/frontend/assets/ruler-BZwpvods.js`
- `ZaminexB/static/frontend/assets/search-DYs-qEow.js`
- `ZaminexB/static/frontend/assets/send-DjG12RBy.js`
- `ZaminexB/static/frontend/assets/smartphone-CWPJ8lqh.js`
- `ZaminexB/static/frontend/assets/sparkles-CtDsGqHJ.js`
- `ZaminexB/static/frontend/assets/tag-BlxzRQn9.js`
- `ZaminexB/static/frontend/assets/target-Dt9YudVv.js`
- `ZaminexB/static/frontend/assets/trash-2-BFqpdU6e.js`
- `ZaminexB/static/frontend/assets/upload-CTpFrmhF.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CqDjTy7v.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BUaYwjsN.js`
- `ZaminexB/static/frontend/assets/useRoles-BnOlcptH.js`
- `ZaminexB/static/frontend/assets/user-round-03NwFt8G.js`
- `ZaminexB/static/frontend/assets/x-Cmg6Xemz.js`

ویرایش‌شده:
- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
