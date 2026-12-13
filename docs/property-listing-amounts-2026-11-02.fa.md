# اصلاح مبالغ و جزئیات مرحله پنجم — ۲ نوامبر ۲۰۲۶

خواسته کاربر: جزئیات ملک در مودال قبلی باز شود و تنها با «مشاهده کامل» صفحه کامل باز شود؛ مرحله پنجم اطلاعات مالی معامله را دریافت کند، از جمله ودیعه رهن کامل.

علت واقعی با خواندن محدود داده نسخه‌های منتشرشده بررسی شد: `terms_schema` نسخه‌های قدیمی خالی است، درحالی‌که `financial_fields` مقدار دارد. نبود انتخاب نوع معامله به‌تنهایی توضیح کامل نبود؛ تصویر دوم کاربر این موضوع را روشن کرد. به‌جای تغییر داده تاریخی، فرم با قرارداد قدیمی سازگار شد. تعریف قالب سفارشی غیرخالی همچنان اولویت دارد. انتخاب نوع معامله همچنان صریح است؛ تا قبل از آن راهنمای ورود مبالغ نمایش داده می‌شود.

فایل‌های ویرایش‌شده:

- `ZaminexF/src/features/crm/lib/supplyDomain.ts`: تعریف `financial_fields` در قرارداد و تابع مشترک استخراج شرایط مالی قدیمی. فقط کلیدهای مبلغ شناخته‌شده با برچسب فارسی و واحد تومان تبدیل می‌شوند؛ کلید ناشناخته حدس زده نمی‌شود.
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`: اتصال مودال مشترک به دکمه جزئیات؛ استفاده از قالب سازگار در نمایش، تبدیل مبلغ و پیش‌نمایش تغییر نوع معامله؛ راهنمای انتخاب؛ جلوگیری از ذخیره قالب بی‌فیلد و شرط الزامی خالی؛ کنترل مشغول‌بودن ارسال و اعتبارسنجی داخل فرم.
- `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx`: سناریوی اتصال مودال بدون ناوبری و سه سناریوی نسخه قدیمی فروش، رهن کامل و رهن‌واجاره، شامل الزام مبلغ و ارسال عددی آن.
- `DESIGN.md`: ثبت قرارداد رابط این تغییر.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل و نتیجه بررسی‌ها.

فایل ساخته‌شده: همین `docs/property-listing-amounts-2026-11-02.fa.md`. سورس حذف نشده است. فایل‌های خروجی ساخت در ادامه فهرست می‌شوند. مخزن از قبل تغییرات فراوان دارد؛ این گزارش آن‌ها را به این درخواست نسبت نمی‌دهد.

بک‌اند، اطلاعات اصلی، دیتابیس، مهاجرت، تنظیمات و وابستگی‌ها تغییر نکردند. نام یا خانواده اشتباه احتمالی نوع معامله از روی متن حدس زده و اصلاح نشده؛ مرجع نسخه منتشرشده است و برای تغییر پیکربندی باید مدیر سامانه تصمیم بگیرد. آزمون بک‌اند و مرورگر اجرا نشده‌اند. انتقال سورس باید همراه ساخت هم‌نسخه باشد یا در مقصد build شود. commit، push و استقرار خارجی انجام نشده است.

## بررسی‌های واقعی

چهار سناریوی تازه پیش از اصلاح شکست خوردند؛ پس از اصلاح هر ۱۳ آزمون مرتبط ثبت فایل و مودال موفق شدند. کل فرانت ۵۰۲/۵۰۲ آزمون در ۵۵ فایل موفق شد؛ پس از تکمیل نهایی اعتبارسنجی، ۱۳ آزمون مرتبط دوباره پاس شد. lint و build نهایی موفق بودند. بررسی فاصله‌های diff فایل‌های مرتبط موفق بود.

## خروجی ساخت

ساخت از کل وضعیت موجود سورس تهیه شده و تغییرات قبلی را نیز بسته‌بندی می‌کند؛ این فهرست فقط تفاوت محتوایی قبل و بعد ساخت این نوبت است.

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-DDbs3z8l.js`
- `ZaminexB/static/frontend/assets/ActionMenu-C8R8kazZ.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-B0T0iM9H.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-srQEA1cJ.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CV0bzSNw.js`
- `ZaminexB/static/frontend/assets/App-CjsMlm8m.js`
- `ZaminexB/static/frontend/assets/AreaChart-DpbpC0-m.js`
- `ZaminexB/static/frontend/assets/AttributesPage-pjijbFBu.js`
- `ZaminexB/static/frontend/assets/Badge-CfvJybbK.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-cCcl9N7r.js`
- `ZaminexB/static/frontend/assets/CityCombobox-Chf7PHXW.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-B48dwHpH.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CotD8UWK.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-wBSd4XPV.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-By3KMvIT.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-Ew1t2sgN.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Crh5kN_p.js`
- `ZaminexB/static/frontend/assets/CrmPages-Dnhmmdop.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DjtvK2lz.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-C_wFD2gi.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-B-FXX-m-.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CRlBoxsp.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-B__Ye7ty.js`
- `ZaminexB/static/frontend/assets/EmptyChart-c3m7Jq9v.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-UKo4gcme.js`
- `ZaminexB/static/frontend/assets/Input-y-RpPADK.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BmqZ5x7a.js`
- `ZaminexB/static/frontend/assets/KpiCard-D4kFs6dE.js`
- `ZaminexB/static/frontend/assets/LocationSelect-Bw-XzJr_.js`
- `ZaminexB/static/frontend/assets/LoginPage-C4Hl-xsJ.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DF8JK_ZX.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-vBEJG6j9.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DEGNrc1S.js`
- `ZaminexB/static/frontend/assets/PageHeader-DKSdSh1p.js`
- `ZaminexB/static/frontend/assets/Pagination-U4EjBEJH.js`
- `ZaminexB/static/frontend/assets/PieChart-B-Hl_W3Q.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BmNTARqX.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-V51Stjk2.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BJfstNNj.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DRYPzX4z.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DGDt29BD.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-C_f6QwOD.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DHipaPQ9.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CBaUEQO8.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DD2ZTbv4.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DyJhEnSS.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CeXaPWgC.js`
- `ZaminexB/static/frontend/assets/RadarChart-DGvy0fyp.js`
- `ZaminexB/static/frontend/assets/SelectField-BR2M3W7g.js`
- `ZaminexB/static/frontend/assets/SettingsPage-GWZCmx6d.js`
- `ZaminexB/static/frontend/assets/StatusBadge-C1m-VZnR.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-e8g7PNCC.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CImhSTwF.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DLMALNRX.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-Dojqhsb3.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-B9LoMpV2.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CcvehqfT.js`
- `ZaminexB/static/frontend/assets/YAxis-CxMog7SG.js`
- `ZaminexB/static/frontend/assets/archive-BAsuLBFx.js`
- `ZaminexB/static/frontend/assets/arrow-left-DESy_KUN.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DL7ZEvwg.js`
- `ZaminexB/static/frontend/assets/building-m8WEhM-J.js`
- `ZaminexB/static/frontend/assets/chevron-up-DdCRYRZZ.js`
- `ZaminexB/static/frontend/assets/circle-alert-BU9ftZT7.js`
- `ZaminexB/static/frontend/assets/clock-3-BvHxhuRZ.js`
- `ZaminexB/static/frontend/assets/clock-CPSl_PIi.js`
- `ZaminexB/static/frontend/assets/download-CLGn7qJ5.js`
- `ZaminexB/static/frontend/assets/eye-Bp7_HQrn.js`
- `ZaminexB/static/frontend/assets/funnel-Db5FLJJ3.js`
- `ZaminexB/static/frontend/assets/grip-vertical--50qGqtU.js`
- `ZaminexB/static/frontend/assets/history-ioR5ILBN.js`
- `ZaminexB/static/frontend/assets/image-EOiRcspj.js`
- `ZaminexB/static/frontend/assets/index-C2K1AROT.js`
- `ZaminexB/static/frontend/assets/layers-CSfHoDN-.js`
- `ZaminexB/static/frontend/assets/leaflet-qLpMbKxN.js`
- `ZaminexB/static/frontend/assets/list-CwHjyws9.js`
- `ZaminexB/static/frontend/assets/loader-circle-BpWBhWx7.js`
- `ZaminexB/static/frontend/assets/mail-0gO24HAe.js`
- `ZaminexB/static/frontend/assets/main-wjcWPn-D.js`
- `ZaminexB/static/frontend/assets/message-square-BRDBnj-3.js`
- `ZaminexB/static/frontend/assets/pageQuery-ByY_XBsP.js`
- `ZaminexB/static/frontend/assets/pen-OjUSldza.js`
- `ZaminexB/static/frontend/assets/phone-BlUpKEdK.js`
- `ZaminexB/static/frontend/assets/refresh-cw--wtubNJA.js`
- `ZaminexB/static/frontend/assets/ruler-A50_3xhb.js`
- `ZaminexB/static/frontend/assets/search-BTDg3Ghv.js`
- `ZaminexB/static/frontend/assets/send-8Qvw-Hwu.js`
- `ZaminexB/static/frontend/assets/smartphone-D8p2YJde.js`
- `ZaminexB/static/frontend/assets/sparkles-vLTn_vfw.js`
- `ZaminexB/static/frontend/assets/tag-CUbjGtaB.js`
- `ZaminexB/static/frontend/assets/target-BwYQoA9Y.js`
- `ZaminexB/static/frontend/assets/trash-2-DKna4igw.js`
- `ZaminexB/static/frontend/assets/upload-D58tKRo-.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-z6L37x_r.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-C1glUT1l.js`
- `ZaminexB/static/frontend/assets/useRoles-CupCaQqz.js`
- `ZaminexB/static/frontend/assets/user-round-GXH9qkBV.js`
- `ZaminexB/static/frontend/assets/x-CrisLTsq.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-8_bR_nHg.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CZJX38r3.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-B1L-N2vM.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CdbLcDnN.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-dSvB0GBn.js`
- `ZaminexB/static/frontend/assets/App-CREnHD3Z.js`
- `ZaminexB/static/frontend/assets/AreaChart-JS4UcfTp.js`
- `ZaminexB/static/frontend/assets/AttributesPage-cQLh8-Sk.js`
- `ZaminexB/static/frontend/assets/Badge-DMMSyS9-.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BZ-C8uC1.js`
- `ZaminexB/static/frontend/assets/CityCombobox-B-GQxDo4.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-CYZwY9Uj.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BbKPgvv7.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Du5Xl_pe.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-C1kvbrEP.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DPZGCUMG.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Crl2fZNN.js`
- `ZaminexB/static/frontend/assets/CrmPages-BoB_Kj0D.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-Dts-Z5n6.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-yHA5HwHP.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-Cp145g5i.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DG3u7sJw.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BuWm0UWg.js`
- `ZaminexB/static/frontend/assets/EmptyChart-C2Jpzwsl.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BFTSMBEI.js`
- `ZaminexB/static/frontend/assets/Input-CHVmbDXq.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-di_z8Yjx.js`
- `ZaminexB/static/frontend/assets/KpiCard-fwZfgWkX.js`
- `ZaminexB/static/frontend/assets/LocationSelect-apTS_gJM.js`
- `ZaminexB/static/frontend/assets/LoginPage-QRK4zi-6.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DnjPLOpl.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BWl02mao.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-55A2TD9t.js`
- `ZaminexB/static/frontend/assets/PageHeader-DKbSmuLe.js`
- `ZaminexB/static/frontend/assets/Pagination-FVeRkWl_.js`
- `ZaminexB/static/frontend/assets/PieChart-DuJVUNmS.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CnL7Fkwn.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D4Yh_4IS.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CXCx9kjB.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DGeMFLPN.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DyV4styx.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-qLWpZ5YQ.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-sV_gnaMp.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-D1HQ0DGd.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-ktk-wPXy.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-C3geCfQ_.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-C4sB-ick.js`
- `ZaminexB/static/frontend/assets/RadarChart-K8OJ46ew.js`
- `ZaminexB/static/frontend/assets/SelectField-ChILrXWM.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DqLfIcp7.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Dubsk-Mn.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CY_b3zkR.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DYLaNCYh.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BEUoVNb3.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-COZG-nox.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CHRDFwZj.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BHcxYmZP.js`
- `ZaminexB/static/frontend/assets/YAxis-DHP0rYbi.js`
- `ZaminexB/static/frontend/assets/archive-B1srfYDb.js`
- `ZaminexB/static/frontend/assets/arrow-left-CvkMnkN2.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DUbKYc8m.js`
- `ZaminexB/static/frontend/assets/building-DJhlLZAK.js`
- `ZaminexB/static/frontend/assets/chevron-up-B6pvgWwW.js`
- `ZaminexB/static/frontend/assets/circle-alert-CHL2Fn5X.js`
- `ZaminexB/static/frontend/assets/clock-3-DKzq7Ig6.js`
- `ZaminexB/static/frontend/assets/clock-Bww_HmVP.js`
- `ZaminexB/static/frontend/assets/download-Cq80Ki3p.js`
- `ZaminexB/static/frontend/assets/eye-DgdcnqIw.js`
- `ZaminexB/static/frontend/assets/funnel-CC88YTfO.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DX-Qf0Fl.js`
- `ZaminexB/static/frontend/assets/history-B0WSiEVx.js`
- `ZaminexB/static/frontend/assets/image-sBLSerC0.js`
- `ZaminexB/static/frontend/assets/index-BmsxTQMj.js`
- `ZaminexB/static/frontend/assets/layers-DuwffBNT.js`
- `ZaminexB/static/frontend/assets/leaflet-CiF4kKki.js`
- `ZaminexB/static/frontend/assets/list-BRSVd2A6.js`
- `ZaminexB/static/frontend/assets/loader-circle-D53P3XCk.js`
- `ZaminexB/static/frontend/assets/mail-BX8LhOgn.js`
- `ZaminexB/static/frontend/assets/main-MjOdDzsd.js`
- `ZaminexB/static/frontend/assets/message-square-Bf52Vclj.js`
- `ZaminexB/static/frontend/assets/pageQuery-CbB6FmYf.js`
- `ZaminexB/static/frontend/assets/pen-MHEz7rvE.js`
- `ZaminexB/static/frontend/assets/phone-CCU5yrJQ.js`
- `ZaminexB/static/frontend/assets/refresh-cw-b3z4osn4.js`
- `ZaminexB/static/frontend/assets/ruler-CqKKIeVF.js`
- `ZaminexB/static/frontend/assets/search-Cy8vygqc.js`
- `ZaminexB/static/frontend/assets/send-DMBNRSbC.js`
- `ZaminexB/static/frontend/assets/smartphone-DdKG7GNW.js`
- `ZaminexB/static/frontend/assets/sparkles-D-sD15u8.js`
- `ZaminexB/static/frontend/assets/tag-C3spa67o.js`
- `ZaminexB/static/frontend/assets/target-BbkYzzkK.js`
- `ZaminexB/static/frontend/assets/trash-2-C-Er-mty.js`
- `ZaminexB/static/frontend/assets/upload-CqdH8FEp.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BdOwr2fE.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DRIxjQG_.js`
- `ZaminexB/static/frontend/assets/useRoles-C3Z66xVN.js`
- `ZaminexB/static/frontend/assets/user-round-DnT4jF19.js`
- `ZaminexB/static/frontend/assets/x-CwzIxUfN.js`

بررسی ایستای عمومی مهارت رابط در ریشه مخزن شروع شد، اما پس از بیش از یک دقیقه خروجی نداد و متوقف شد؛ موفقیت آن ادعا نمی‌شود. این ابزار جایگزین تست‌های اجراشده نیست و تأیید جامع رابط یا مرورگر محسوب نمی‌شود.
