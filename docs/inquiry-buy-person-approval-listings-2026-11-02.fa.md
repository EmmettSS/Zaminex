# تکمیل متقاضی و جایگاه فایل‌های عرضه — ۲ نوامبر ۲۰۲۶

## تصمیم نهایی و قبل/بعد

این یادداشت تصمیم مرحله‌بندی گزارش قبلی متقاضی را تصحیح می‌کند؛ نوشته قبلی برای سابقه حفظ می‌شود. نیازها داخل ثبت درخواست هستند. شش گام اکنون: ثبت درخواست؛ تأیید و ارجاع مدیر رنج؛ معرفی فایل؛ بازدید؛ مذاکره؛ قرارداد. مشاور در گام اول درخواست و نیاز را ثبت می‌کند و باکس ارجاع را نمی‌بیند. مدیر رنج/مدیرکل هنگام ساخت، کارشناس و موعد را تعیین می‌کند؛ پذیرش در سرور انجام و گام تأیید مدیر طی‌شده نمایش داده می‌شود. ثبت مشاور منتظر تصمیم مدیر و ارجاع کارتابل می‌ماند. نیاز ناقص پرونده قدیمی به بخش درخواست هدایت می‌شود. مجوزها و گردش واقعی سرور حفظ شده‌اند.

عنوان معامله در درخواست «خرید» است ولی شناسه و خانواده همان معامله عرضه باقی می‌مانند؛ عنوان رسمی عرضه همچنان فروش است. فیلد افزایشی `inquiry_display_name` از سرور می‌آید؛ فرانت از روی نام معامله رفتار یا قالب مالی نمی‌سازد. برچسب خانواده SALE در درخواست خرید است و سایر خانواده‌ها عنوان رسمی خود را حفظ می‌کنند.

ثبت درخواست اکنون انتخاب شخص موجود یا ساخت شخص جدید دارد. شماره مشترک از انتخاب‌گر مشترک استفاده می‌کند و بدون تصمیم صریح به شخص قبلی وصل نمی‌شود. ساخت شخص و درخواست در یک تراکنش سرور انجام می‌شود؛ خطای نیاز، محدوده یا ارجاع باعث باقی‌ماندن شخص ناقص نمی‌شود. شماره با اعتبارسنج مشترک سرور بررسی می‌شود. دکمه ثبت سمت چپ قرار گرفت؛ کارت کناری دیگر به ارتفاع فرم کشیده نمی‌شود. فضای باقیمانده پس از پایان محتوا، بخش پنهان فرم نیست.

فایل‌های عرضه در نمای پرونده به «اقدام‌های مرحله‌ای پرونده» در ستون اصلی منتقل شدند. افزودن فایل عرضه مودال همان فرم مرحله پنجم و همان عملیات سرور را باز می‌کند؛ موفقیت ذخیره مودال را می‌بندد و اطلاعات و فهرست دوباره دریافت می‌شوند. خطا فرم را باز نگه می‌دارد. فهرست جانبی در مراحل پیش از عرضه برای مشاهده سابقه حفظ شده است. گام پنجم ویزارد با وجود حداقل یک فایل ذخیره‌شده، حتی پیش‌نویس، تیک دارد؛ این علامت وضعیت انتشار یا وضعیت جدید ساختگی در دیتابیس ایجاد نمی‌کند. امکان افزودن و مدیریت فایل‌های بعدی باقی است.

## مسیر دقیق سورس و دلیل تغییر

- `ZaminexB/apps/crm/foundation_api.py`: عنوان تقاضای معامله در پاسخ رسمی سرور.
- `ZaminexB/apps/crm/services/inquiry_workflow.py`: شخص تازه و درخواست در تراکنش مشترک؛ عنوان فارسی مراحل.
- `ZaminexB/apps/crm/tests/test_inquiry_person_and_label.py`: هویت ثابت معامله، عنوان خرید، شخص با شماره مشترک و rollback خطا.
- `ZaminexF/src/features/crm/components/NeedsEditor.tsx`: استفاده از عنوان تقاضای سرور.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: منبع رسمی انواع معامله و عنوان فیلتر درخواست.
- `ZaminexF/src/features/crm/lib/commercialDomain.ts`: شش مرحله اصلاح‌شده و راهنمای نقش مدیر و مشاور.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: شخص جدید، انتخاب شماره مشترک، حذف باکس ارجاع مشاور، نیاز در درخواست، وضعیت تأیید مدیر، دکمه چپ و ارتفاع کارت.
- `ZaminexF/src/features/crm/inquiryInitialFlow.runtime.test.tsx`: سناریوهای شخص، عنوان خرید، مراحل و نبود ارجاع برای مشاور.
- `ZaminexF/src/features/crm/commercialFlow.test.ts`: نگاشت صحیح مرحله واقعی به شش گام.
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`: استفاده مجدد از فرم مرحله پنجم در مودال پرونده، بستن پس از موفقیت و تیک مبتنی بر فهرست ذخیره‌شده.
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: فهرست و افزودن در اقدامات اصلی مرحله عرضه.
- `ZaminexF/src/shared/lib/useAttributeSchema.ts`: امکان غیرفعال‌کردن دریافت کاتالوگ نامرتبط در حالت صرفاً عرضه، با حفظ پیش‌فرض سایر صفحات.
- `ZaminexF/src/shared/components/ui/LocationSelect.tsx`: امکان غیرفعال‌کردن دریافت درخت مکان نامرتبط در حالت صرفاً عرضه.
- `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx`: تیک پس از ذخیره واقعی فایل.
- `ZaminexF/src/features/crm/PropertyRegisterAssignment.runtime.test.tsx`: محل فهرست اصلی، نبود فرم باز اولیه و بازشدن فرم مودال.
- `DESIGN.md`: ثبت تصمیم رابط نهایی.
- `docs/inquiry-buy-person-approval-listings-2026-11-02.fa.md`: همین گزارش تفصیلی و فهرست خروجی ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل و اصلاح تصمیم قبلی.

سورس حذف نشده است. سایر تغییرات موجود مخزن به این نوبت نسبت داده نمی‌شوند. تنظیمات موقت آزمون بیرون مخزن هستند و جزو استقرار نیستند.

## بررسی و انتقال

نتیجه نهایی بررسی و فهرست دقیق تغییرات خروجی ساخت پس از پایان اجرا در ادامه ثبت می‌شود. مرورگر طبق دستور کاربر اجرا نمی‌شود و نتیجه خودکار تأیید دیداری نیست. داده اصلی، ساختار دیتابیس، migration، تنظیمات و وابستگی جدیدی تغییر نکرده‌اند. بک‌اند و خروجی فرانت باید هم‌نسخه منتقل شوند؛ سرویس بک‌اند مطابق روش تیم reload شود. ذخیره فایل یا build به معنی commit، push یا استقرار خارجی نیست. خروجی ساخت کل وضعیت فعلی سورس موجود را نیز بسته‌بندی می‌کند.


### نتایج نهایی

۲۸ آزمون مرتبط بک‌اند متقاضی، ارجاع مستقیم و شخص/عنوان جدید روی PostgreSQL مستقل موفق شد. تست‌های تازه پیش از اصلاح شکست/خطا داشتند. ۴۶ آزمون مرتبط عرضه و پرونده پس از اصلاح مودال موفق شدند؛ تست تازه محل مودال پیش از اصلاح ۱ شکست داشت. مجموعه کامل فرانت پس از آخرین تغییر: **۵۲۷/۵۲۷ آزمون در ۵۷ فایل موفق**. lint و build نهایی موفق؛ هشدار ساخت قدیمی پیش از build دیده شد و خروجی جدید تولید شد. آزمون کامل بک‌اند و مرورگر اجرا نشدند. هشدار locale پایگاه مستقل آزمون به محیط اصلی نسبت داده نمی‌شود.

### فهرست دقیق خروجی ساخت همین نوبت


ساخته‌شده (خروجی build و manifest هم‌نسخه؛ فایل‌های hash قدیمی با نسخه تازه جایگزین شدند):

- `ZaminexB/static/frontend/assets/AIDescription-DTg3N2qk.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CiCsRKN8.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Cwigoog_.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DaAR7FCk.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-D2vVLqTH.js`
- `ZaminexB/static/frontend/assets/App-BR-hoT09.js`
- `ZaminexB/static/frontend/assets/AreaChart-CP4gMley.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BTBtGmBO.js`
- `ZaminexB/static/frontend/assets/Badge-5l1B62da.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-Cl2sc62H.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BYFFWnU5.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BCM8kZ6U.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-wKM8lJ_f.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DmrUtI-M.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DLUAgNB0.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-HjWQt0RQ.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Bef3U_tQ.js`
- `ZaminexB/static/frontend/assets/CrmPages-yT1TC6dU.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-aV4HRmAz.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-VEbA5QxF.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BecRtLSB.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-C73Cn6-s.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-iGFG5ztT.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BtUDa01F.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BZ2664Ia.js`
- `ZaminexB/static/frontend/assets/Input-B6P6-llT.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DZbL2mdZ.js`
- `ZaminexB/static/frontend/assets/KpiCard-DVcRkbQh.js`
- `ZaminexB/static/frontend/assets/LocationSelect-B63Y7zTA.js`
- `ZaminexB/static/frontend/assets/LoginPage-D4vcvtiY.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-SqdR5Mfr.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-D7yINvM0.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BD8_VsVZ.js`
- `ZaminexB/static/frontend/assets/PageHeader-COegjh57.js`
- `ZaminexB/static/frontend/assets/Pagination-vQ5QKk0A.js`
- `ZaminexB/static/frontend/assets/PieChart-AMwbfxZb.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DjNcnIrL.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D9VoKH6M.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BQB4s1Fc.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CGlIQ8ho.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-s5oEWYcP.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-C0hpSIjY.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BnFG4D1f.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-D-u-9GXg.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DltS8LQg.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CprJykkb.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-Bhoctrvp.js`
- `ZaminexB/static/frontend/assets/RadarChart--Gic33Y0.js`
- `ZaminexB/static/frontend/assets/SelectField-CzCFn_bu.js`
- `ZaminexB/static/frontend/assets/SettingsPage-u1njHGra.js`
- `ZaminexB/static/frontend/assets/StatusBadge-V_YLpS5B.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Bh_3jU_f.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CtoLcDA2.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DZC0xB1C.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-C8p-nCs9.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BB8seWN6.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BMmqmzuG.js`
- `ZaminexB/static/frontend/assets/YAxis-DlFntlAo.js`
- `ZaminexB/static/frontend/assets/archive-CtMorxmb.js`
- `ZaminexB/static/frontend/assets/arrow-left-BE4_xy_v.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-8vAwpyLt.js`
- `ZaminexB/static/frontend/assets/building-DLtCRrV5.js`
- `ZaminexB/static/frontend/assets/chevron-up-D3cNkRK6.js`
- `ZaminexB/static/frontend/assets/circle-alert-CRKZDdNQ.js`
- `ZaminexB/static/frontend/assets/clock-3-C5KEJBq_.js`
- `ZaminexB/static/frontend/assets/clock-DwfvfZUb.js`
- `ZaminexB/static/frontend/assets/download-Czjmv69i.js`
- `ZaminexB/static/frontend/assets/eye-ymM3EShl.js`
- `ZaminexB/static/frontend/assets/funnel-BCjhRlbz.js`
- `ZaminexB/static/frontend/assets/grip-vertical-3LOAzRFF.js`
- `ZaminexB/static/frontend/assets/history-aXoBBWa4.js`
- `ZaminexB/static/frontend/assets/image-D3pGg2RU.js`
- `ZaminexB/static/frontend/assets/index-CPncyC_X.js`
- `ZaminexB/static/frontend/assets/layers-DHyO1hub.js`
- `ZaminexB/static/frontend/assets/leaflet-BNNf2jqE.js`
- `ZaminexB/static/frontend/assets/list-BQ82f401.js`
- `ZaminexB/static/frontend/assets/loader-circle-B8V12-5N.js`
- `ZaminexB/static/frontend/assets/mail-Asx2JGSF.js`
- `ZaminexB/static/frontend/assets/main-pPJ5rqw7.js`
- `ZaminexB/static/frontend/assets/message-square-DPmYG0wW.js`
- `ZaminexB/static/frontend/assets/pageQuery-CZrX67as.js`
- `ZaminexB/static/frontend/assets/pen-Dd5t9lCD.js`
- `ZaminexB/static/frontend/assets/phone-CiS6Ldt2.js`
- `ZaminexB/static/frontend/assets/refresh-cw-FGbLWFqg.js`
- `ZaminexB/static/frontend/assets/ruler-BGkzqYdU.js`
- `ZaminexB/static/frontend/assets/search-BIqqerEL.js`
- `ZaminexB/static/frontend/assets/send-BrqybdKP.js`
- `ZaminexB/static/frontend/assets/smartphone-DbcUIh3H.js`
- `ZaminexB/static/frontend/assets/sparkles-CwwyYMSq.js`
- `ZaminexB/static/frontend/assets/tag-CN3JVjw-.js`
- `ZaminexB/static/frontend/assets/target-D3qerdSh.js`
- `ZaminexB/static/frontend/assets/trash-2-GW-Y6ugs.js`
- `ZaminexB/static/frontend/assets/upload-BOJEpMU8.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DVDlvUN2.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CZhFo6nF.js`
- `ZaminexB/static/frontend/assets/useRoles-DQEEeJQY.js`
- `ZaminexB/static/frontend/assets/user-round-ABct6trM.js`
- `ZaminexB/static/frontend/assets/x-DRs6xc63.js`

ویرایش‌شده (خروجی build و manifest هم‌نسخه؛ فایل‌های hash قدیمی با نسخه تازه جایگزین شدند):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (خروجی build و manifest هم‌نسخه؛ فایل‌های hash قدیمی با نسخه تازه جایگزین شدند):

- `ZaminexB/static/frontend/assets/AIDescription-B9cI3IXg.js`
- `ZaminexB/static/frontend/assets/ActionMenu-eRWeK8MA.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Ba7dQKdV.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CJlFY8Gs.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-DETS1U9I.js`
- `ZaminexB/static/frontend/assets/App-C9Sm1wih.js`
- `ZaminexB/static/frontend/assets/AreaChart-DA20NmS1.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CPIKZiXK.js`
- `ZaminexB/static/frontend/assets/Badge-DfATEoeP.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CuVTiif7.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CCc1nA59.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Cy_2TzAU.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CNE5v_dG.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DyMGFXdO.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CcNJKMYW.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BI7EIUzO.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-CYnsf35D.js`
- `ZaminexB/static/frontend/assets/CrmPages-CtK-fCVC.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DUxLvBNx.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-gu2A_vov.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CfF0rghy.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-pakusayL.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C-TNJvho.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BsHnwLng.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BfO5AdD_.js`
- `ZaminexB/static/frontend/assets/Input-DFbTMay3.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CBsAM4XC.js`
- `ZaminexB/static/frontend/assets/KpiCard-Cv2GEulI.js`
- `ZaminexB/static/frontend/assets/LocationSelect-D5rLwaEL.js`
- `ZaminexB/static/frontend/assets/LoginPage-DV2YI7gZ.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DAvo_QmR.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-ca8OYe3U.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BZSviDXn.js`
- `ZaminexB/static/frontend/assets/PageHeader-yzJ59vvE.js`
- `ZaminexB/static/frontend/assets/Pagination-DcmxiUMh.js`
- `ZaminexB/static/frontend/assets/PieChart-nyxkkWNW.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-V66TLWMQ.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-Cj7-QeWR.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DXJn34ct.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-aSi39zhk.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-UVwO0wYd.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-DxVtg-zp.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CAO6t612.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-C2FCt6UV.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CX4L6iiS.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-SLvdB4e8.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-YgVkrPTx.js`
- `ZaminexB/static/frontend/assets/RadarChart-C-ogQFtC.js`
- `ZaminexB/static/frontend/assets/SelectField-DNXKF9uA.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DBx9QRNX.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Dm9hhIYo.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CFPIu1s0.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DrzZ9Puj.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-yLaQ52DK.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-JR4lefUt.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-qF9BngHM.js`
- `ZaminexB/static/frontend/assets/TicketsPage-C6eQPTaQ.js`
- `ZaminexB/static/frontend/assets/YAxis-DDl_PXJz.js`
- `ZaminexB/static/frontend/assets/archive-CP3xXKN-.js`
- `ZaminexB/static/frontend/assets/arrow-left-BRH-GT04.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DkmFGURk.js`
- `ZaminexB/static/frontend/assets/building-DnO4LtMm.js`
- `ZaminexB/static/frontend/assets/chevron-up-DDbsxKOx.js`
- `ZaminexB/static/frontend/assets/circle-alert-zxVK3oyf.js`
- `ZaminexB/static/frontend/assets/clock-3-DMHxIh-i.js`
- `ZaminexB/static/frontend/assets/clock-CCQOM2Yb.js`
- `ZaminexB/static/frontend/assets/download-DhXdJj40.js`
- `ZaminexB/static/frontend/assets/eye-BtSnzp9P.js`
- `ZaminexB/static/frontend/assets/funnel-D9gfTPvI.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CIs8Qkzt.js`
- `ZaminexB/static/frontend/assets/history-DxBKobYy.js`
- `ZaminexB/static/frontend/assets/image-BE-efYhC.js`
- `ZaminexB/static/frontend/assets/index-dDA4-jUy.js`
- `ZaminexB/static/frontend/assets/layers-DqIsW9Ae.js`
- `ZaminexB/static/frontend/assets/leaflet-Ccv6q2BO.js`
- `ZaminexB/static/frontend/assets/list-BSGGVULa.js`
- `ZaminexB/static/frontend/assets/loader-circle-Cbc6QGU5.js`
- `ZaminexB/static/frontend/assets/mail-CduRmm5w.js`
- `ZaminexB/static/frontend/assets/main-CETLV3c9.js`
- `ZaminexB/static/frontend/assets/message-square-Bz9IFhPN.js`
- `ZaminexB/static/frontend/assets/pageQuery-t0f2uJqz.js`
- `ZaminexB/static/frontend/assets/pen-eP1cOg_q.js`
- `ZaminexB/static/frontend/assets/phone-DsYd7tla.js`
- `ZaminexB/static/frontend/assets/refresh-cw-xpOTHxPQ.js`
- `ZaminexB/static/frontend/assets/ruler-BfnLy5NW.js`
- `ZaminexB/static/frontend/assets/search-CIRACXJc.js`
- `ZaminexB/static/frontend/assets/send-CqViNNK8.js`
- `ZaminexB/static/frontend/assets/smartphone-RCXsphTL.js`
- `ZaminexB/static/frontend/assets/sparkles-DgMFWgxs.js`
- `ZaminexB/static/frontend/assets/tag-C_86meLG.js`
- `ZaminexB/static/frontend/assets/target-CY6RynI1.js`
- `ZaminexB/static/frontend/assets/trash-2-CdBT09jZ.js`
- `ZaminexB/static/frontend/assets/upload-BzvFFplQ.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-Cj54y2kt.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DFfPhPyF.js`
- `ZaminexB/static/frontend/assets/useRoles-B9_cegsb.js`
- `ZaminexB/static/frontend/assets/user-round-DvdUaks1.js`
- `ZaminexB/static/frontend/assets/x-DAFSytZp.js`

کنترل پس از build: `manage.py check` بدون مسئله و بررسی فاصله‌های diff سورس‌های مرتبط موفق بود. مرورگر اجرا نشد.
