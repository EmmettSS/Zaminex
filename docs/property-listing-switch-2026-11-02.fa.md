# اصلاح تعویض نوع معامله در مرحله پنجم — ۲ نوامبر ۲۰۲۶

کاربر گزارش کرد تغییر رهن‌واجاره، رهن کامل، مشارکت و سایر انواع فیلدها را به‌درستی تغییر نمی‌دهد. اصلاح قبلی تنها قالب خالی را با `financial_fields` پر می‌کرد؛ بررسی محدود داده واقعی و migration قدیمی نشان داد چند نوع داخلی همان فهرست اشتباه `sale_price` را دارند و رهن‌واجاره حتی خانواده SALE دارد. این گزارش، محدودیت اصلاح قبلی را تصحیح می‌کند.

در نبود قالب صریح منتشرشده، اکنون نام فنی ثابت انواع داخلی تعیین‌کننده شرایط پیش‌فرض است؛ فروش مبلغ فروش، رهن‌واجاره ودیعه و اجاره، رهن کامل ودیعه، پیش‌فروش پیش‌پرداخت و شرح اقساط، مشارکت سهم مالک و آورده، معاوضه عوض معامله و مابه‌التفاوت دارد. قالب صریح سفارشی مقدم می‌ماند. نوع ناشناخته همچنان از فیلدهای شناخته‌شده نسخه خودش استفاده می‌کند. داده منتشرشده، نام نمایشی و خانواده تاریخی بازنویسی نمی‌شوند. تأیید حذف داده ناسازگار در تغییر نوع حفظ شده است.

فایل‌های ویرایش‌شده:

- `ZaminexF/src/features/crm/lib/supplyDomain.ts`: اصلاح استخراج شرایط انواع داخلی قدیمی؛ پشتیبانی فیلدهای درصدی و متنی کنار مبلغ.
- `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx`: آزمون تعویض پشت‌سرهم شش نوع با داده مشابه نسخه واقعی قدیمی؛ همگام‌سازی نام فنی نمونه‌های قبلی.
- `DESIGN.md`: ثبت تصحیح قرارداد قالب قدیمی.
- `docs/DEVELOPER-HANDOFF.fa.md`: ثبت نقطه ورود تحویل و نتیجه نهایی.

ساخته‌شده: همین `docs/property-listing-switch-2026-11-02.fa.md`. سورس حذف نشد. فهرست دقیق خروجی ساخت در ادامه آمده است. سایر تغییرات از قبل موجود مخزن به این نوبت نسبت داده نمی‌شوند.

آزمون تعویض شش نوع پیش از اصلاح شکست خورد و پس از اصلاح هر ۱۲ آزمون فایل مرتبط موفق شد. نتیجه مجموعه کامل و ساخت در سند تحویل ثبت می‌شود. مرورگر طبق دستور کاربر اجرا نشد؛ تست بک‌اند اجرا نشد. بک‌اند، دیتابیس، مهاجرت، داده اصلی، تنظیمات و وابستگی‌ها تغییر نکردند. برای انتقال، سورس و خروجی هم‌نسخه منتقل یا build دوباره انجام شود. commit، push و استقرار خارجی انجام نشده است.

## خروجی ساخت

خروجی از کل وضعیت فعلی مخزن ساخته شده؛ فهرست زیر اختلاف قبل و بعد همین ساخت است.

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-ajSfcwE7.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CO6jSc1-.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DDDRDXBU.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BGnFNFhq.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-lDdEjBKG.js`
- `ZaminexB/static/frontend/assets/App-ORgGRoj0.js`
- `ZaminexB/static/frontend/assets/AreaChart-r2YwhcP8.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DGrqPNzl.js`
- `ZaminexB/static/frontend/assets/Badge-BdNbHRBA.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BKBd2jJZ.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CncPl6Zh.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BgWsFPPw.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-22UVNSWQ.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-FdrfV_ww.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CRY30Ow7.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-9gJlYPa1.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BUq4yvW4.js`
- `ZaminexB/static/frontend/assets/CrmPages-ieKD9R-2.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CJ5ZaxLp.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CgQLietV.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BYbFM5j8.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-XMqgybkw.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DFhHdbQ-.js`
- `ZaminexB/static/frontend/assets/EmptyChart-a_1s3kFf.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-HRvNCeat.js`
- `ZaminexB/static/frontend/assets/Input-DUCB_3eB.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-C_noFbRL.js`
- `ZaminexB/static/frontend/assets/KpiCard-BIUc3RLk.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DdFGmsU1.js`
- `ZaminexB/static/frontend/assets/LoginPage-BDYQ5KbC.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B2MyMFpS.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-D7L4e7ak.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Dx8IEMZx.js`
- `ZaminexB/static/frontend/assets/PageHeader-BVCoFK9Q.js`
- `ZaminexB/static/frontend/assets/Pagination-B1E5krwd.js`
- `ZaminexB/static/frontend/assets/PieChart-DUaEOjfy.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BimU-SLy.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DTVK_n_7.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Cr3nZt9U.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BA8j9bS7.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-qfFsNwQU.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-DLwUe8Kc.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CkQpR3tw.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CWjhu1sJ.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DOwg0s79.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-0wliUfyK.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DQslwYT9.js`
- `ZaminexB/static/frontend/assets/RadarChart-a3k3xIGf.js`
- `ZaminexB/static/frontend/assets/SelectField-BxhHwE5y.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Wov2Q0p5.js`
- `ZaminexB/static/frontend/assets/StatusBadge-DiESyeOF.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DLRiAL_F.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-D__dBc4b.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DFlXVkNE.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CYlrdkZQ.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CFrUBZwz.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BZTXzOim.js`
- `ZaminexB/static/frontend/assets/YAxis-B5PiB9Sp.js`
- `ZaminexB/static/frontend/assets/archive-Dva71OFd.js`
- `ZaminexB/static/frontend/assets/arrow-left-CYVYjGrF.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CMdZoZwZ.js`
- `ZaminexB/static/frontend/assets/building-M0tIuJ2E.js`
- `ZaminexB/static/frontend/assets/chevron-up-4KMQcXVT.js`
- `ZaminexB/static/frontend/assets/circle-alert-Dlyeinss.js`
- `ZaminexB/static/frontend/assets/clock-3-BoM_gZqU.js`
- `ZaminexB/static/frontend/assets/clock-DpqZRVL9.js`
- `ZaminexB/static/frontend/assets/download-CTFG-T8D.js`
- `ZaminexB/static/frontend/assets/eye-DoLPyzaZ.js`
- `ZaminexB/static/frontend/assets/funnel-BqvumfbN.js`
- `ZaminexB/static/frontend/assets/grip-vertical-0dDUfqjR.js`
- `ZaminexB/static/frontend/assets/history-Cldr8pMC.js`
- `ZaminexB/static/frontend/assets/image-1TDGXYRa.js`
- `ZaminexB/static/frontend/assets/index-BH9bVnwX.js`
- `ZaminexB/static/frontend/assets/layers-CcWxY5bi.js`
- `ZaminexB/static/frontend/assets/leaflet-okwrhYJj.js`
- `ZaminexB/static/frontend/assets/list-CE8X1tnO.js`
- `ZaminexB/static/frontend/assets/loader-circle-IbjRsXnC.js`
- `ZaminexB/static/frontend/assets/mail-CYJoEqvE.js`
- `ZaminexB/static/frontend/assets/main-B7V1RL5a.js`
- `ZaminexB/static/frontend/assets/message-square-7VytMuwD.js`
- `ZaminexB/static/frontend/assets/pageQuery-BS7ejswn.js`
- `ZaminexB/static/frontend/assets/pen-BPXMaZyd.js`
- `ZaminexB/static/frontend/assets/phone-CYZTqgPH.js`
- `ZaminexB/static/frontend/assets/refresh-cw-Bh2WSdWH.js`
- `ZaminexB/static/frontend/assets/ruler-DBHiOqGh.js`
- `ZaminexB/static/frontend/assets/search-BBvSzrPl.js`
- `ZaminexB/static/frontend/assets/send-CT8IMfKN.js`
- `ZaminexB/static/frontend/assets/smartphone-CV8i6gjA.js`
- `ZaminexB/static/frontend/assets/sparkles-DVv5_UMh.js`
- `ZaminexB/static/frontend/assets/tag-DZ5Lymh_.js`
- `ZaminexB/static/frontend/assets/target-CYZrIc1e.js`
- `ZaminexB/static/frontend/assets/trash-2-BgSgRa2h.js`
- `ZaminexB/static/frontend/assets/upload-CU2EAJuz.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-NWjVNx72.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-Bg2qub5t.js`
- `ZaminexB/static/frontend/assets/useRoles-BhTleQbe.js`
- `ZaminexB/static/frontend/assets/user-round-C2DP13AS.js`
- `ZaminexB/static/frontend/assets/x-BMjLGh24.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

### حذف‌شده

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
