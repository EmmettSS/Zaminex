# اقدام‌های بازدید و ورود به مذاکره — ۳ نوامبر ۲۰۲۶

قبل: تب بازدید جزئیات درخواست فقط لغو/تغییر زمان داشت؛ ثبت نتیجه در ویزارد جدا بود و شروع مذاکره در مرحله آینده عملاً مسیر واضحی نداشت. اکنون همان کارت بازدید در جزئیات و ویزارد نتیجه واقعی را ثبت می‌کند. دکمه‌های comfortable حداقل ۴۴px/متن ۱۶px، مورد پسند سبز، بدون تمایل/لغو قرمز ملایم و تغییر زمان آبی‌اند. مودال ثبت نتیجه یادداشت اختیاری دارد و بیرون‌کلیک بسته نمی‌شود.

پس از نتیجه مورد پسند و با مجوز deal.manage، شروع مذاکره و تأیید آن endpoint موجود /crm/api/deals/ را با شناسه همین بازدید فراخوانی می‌کند؛ reload واقعی پیش از بازکردن تب مذاکره یا مرحله جاری ویزارد انجام می‌شود. مذاکره موجود با مشاهده مذاکره باز می‌شود؛ سرور نیز ایجاد دوباره مذاکره فعال را از قبل مهار می‌کند. نتیجه منفی، لغوشده و بازدید بی‌نتیجه امکان شروع مذاکره ندارند. هیچ مرحله یا مذاکره صرفاً نمایشی ساخته نشده است. مجوز سرور و قواعد آن تغییر نکردند. در سایر مصرف‌کننده‌های ViewingActions فقط اندازه/رنگ لغو و تغییر زمان بهتر شده؛ اقدام نتیجه/مذاکره تنها در دو مسیر درخواست فعال است.

## فایل‌ها

- `ZaminexF/src/features/crm/components/ViewingActions.tsx`: اقدام مشترک نتیجه و شروع واقعی مذاکره، مودال، کنترل busy/error/مجوز و اندازه/رنگ.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: اتصال کارت بازدید به مذاکره همان درخواست، تشخیص مذاکره موجود و refresh.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: جایگزینی نتیجه پراکنده با مؤلفه مشترک، بازگشت به مرحله واقعی سرور پس از شروع مذاکره و برچسب نتیجه.
- `ZaminexF/src/features/crm/viewingActions.runtime.test.tsx`: آزمون ثبت نتیجه با نسخه، endpoint واقعی شروع مذاکره و مقصد، مشاهده مذاکره موجود بدون ساخت مجدد و منع نتیجه منفی.
- `DESIGN.md`: تصمیم رابط بازدید/مذاکره.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/viewing-result-negotiation-actions-2026-11-03.fa.md`: همین گزارش.

## بررسی و انتقال

۱۸ آزمون دو فایل مرتبط موفق؛ lint و build نهایی موفق؛ check پس از build بدون ایراد و diff-check سورس موفق. مرورگر طبق دستور کاربر و تست بک‌اند/کل فرانت این نوبت اجرا نشدند؛ بک‌اند این نوبت تغییر نکرد. مدل، migration، داده اصلی، تنظیمات و وابستگی تغییر نکردند. سورس فرانت و build هم‌نسخه منتقل یا در مقصد build شود. commit، push و استقرار انجام نشده است؛ تغییرات ازقبل موجود به این نوبت نسبت داده نشده‌اند.

## خروجی ساخت نسبت به ابتدای نوبت

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-DyHJnjZa.js`
- `ZaminexB/static/frontend/assets/ActionMenu-83FPU4VI.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DnuyzxnJ.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Dwz9Eu_m.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-D57OtBJW.js`
- `ZaminexB/static/frontend/assets/App-BIJsq_y9.js`
- `ZaminexB/static/frontend/assets/AreaChart-D7Ii2pVw.js`
- `ZaminexB/static/frontend/assets/AttributesPage-C6Om36rB.js`
- `ZaminexB/static/frontend/assets/Badge-CjuOqd_s.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DbbYH_di.js`
- `ZaminexB/static/frontend/assets/CityCombobox-D4OeXvq0.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-B8AvYsua.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BN57Bj_3.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-u-jGFBgA.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BsysUWPA.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-ZdgX_Mxy.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-2NTwiUHj.js`
- `ZaminexB/static/frontend/assets/CrmPages-DACjikW6.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DXf_X7zd.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DYbHv3dc.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BlP0Qwtv.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CZeZuQ6Q.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-B7-vYVpb.js`
- `ZaminexB/static/frontend/assets/EmptyChart-uONI5k0S.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DaNe0AGG.js`
- `ZaminexB/static/frontend/assets/Input-CJMQMPZs.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DI_jZqOQ.js`
- `ZaminexB/static/frontend/assets/KpiCard-BaarvCB-.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DX2VeIP8.js`
- `ZaminexB/static/frontend/assets/LoginPage-Y8Vqc4D3.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Dnb8h9sE.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-xeoWlxxX.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-COnK1jkx.js`
- `ZaminexB/static/frontend/assets/PageHeader-BJKtFOrE.js`
- `ZaminexB/static/frontend/assets/Pagination-Bxyld5MG.js`
- `ZaminexB/static/frontend/assets/PieChart-CPSR9P-o.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DRrlkJvz.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DLKM3WIE.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BrMI_dX4.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BPToYxp_.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Dwu1M8xO.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DwDTZ1yI.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CED1W6Gt.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-1DC6tox1.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-fzAujEib.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-yc3MRX4H.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DijPG2xF.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CXSlO9iE.js`
- `ZaminexB/static/frontend/assets/RadarChart-DjpCB7tG.js`
- `ZaminexB/static/frontend/assets/SelectField-phZAqHEE.js`
- `ZaminexB/static/frontend/assets/SettingsPage-C-ks5hna.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BK6eInIl.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BHXNF68t.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CSdf5fCx.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BvUg0W_Z.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CNTR5W87.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BOV52Vu_.js`
- `ZaminexB/static/frontend/assets/TicketsPage-_9XPsTL_.js`
- `ZaminexB/static/frontend/assets/YAxis-BXYlbAEA.js`
- `ZaminexB/static/frontend/assets/archive-C7yzn530.js`
- `ZaminexB/static/frontend/assets/arrow-left-B1xyeprz.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CzyQPf61.js`
- `ZaminexB/static/frontend/assets/building-BG8DLYUJ.js`
- `ZaminexB/static/frontend/assets/chevron-up-Nr1WnSVj.js`
- `ZaminexB/static/frontend/assets/circle-alert-Bd3Zlek7.js`
- `ZaminexB/static/frontend/assets/clock-3-DnUsqml4.js`
- `ZaminexB/static/frontend/assets/clock-C0WYEify.js`
- `ZaminexB/static/frontend/assets/download-7uwTo6U4.js`
- `ZaminexB/static/frontend/assets/eye-N5jndwA2.js`
- `ZaminexB/static/frontend/assets/funnel-aECvU7re.js`
- `ZaminexB/static/frontend/assets/grip-vertical-W7kgigJx.js`
- `ZaminexB/static/frontend/assets/history-BG9dIx3a.js`
- `ZaminexB/static/frontend/assets/image-BnCsKjPo.js`
- `ZaminexB/static/frontend/assets/layers-Drc7uB3c.js`
- `ZaminexB/static/frontend/assets/leaflet-vuxzWZaM.js`
- `ZaminexB/static/frontend/assets/list-Cm0rnjZU.js`
- `ZaminexB/static/frontend/assets/loader-circle-D6ELr7on.js`
- `ZaminexB/static/frontend/assets/mail-CEEMIl3A.js`
- `ZaminexB/static/frontend/assets/main-C_SBU6ud.js`
- `ZaminexB/static/frontend/assets/message-square-CdR2prlS.js`
- `ZaminexB/static/frontend/assets/pageQuery-CmnnMHAt.js`
- `ZaminexB/static/frontend/assets/pen-R6gBhcYe.js`
- `ZaminexB/static/frontend/assets/phone-C82Xa87e.js`
- `ZaminexB/static/frontend/assets/refresh-cw-mmCrsm9u.js`
- `ZaminexB/static/frontend/assets/ruler-DM_rYYCc.js`
- `ZaminexB/static/frontend/assets/search-BsYnqOXj.js`
- `ZaminexB/static/frontend/assets/send-CEYQTOTK.js`
- `ZaminexB/static/frontend/assets/smartphone-dZ2nRhZO.js`
- `ZaminexB/static/frontend/assets/sparkles-C6wazPuB.js`
- `ZaminexB/static/frontend/assets/tag-op4Lfx83.js`
- `ZaminexB/static/frontend/assets/target-BAVv9xHo.js`
- `ZaminexB/static/frontend/assets/trash-2-B1fosHa8.js`
- `ZaminexB/static/frontend/assets/upload-CE487xkF.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-B-pBdNYI.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-Bw26ZM-D.js`
- `ZaminexB/static/frontend/assets/useRoles-CJki9ZE3.js`
- `ZaminexB/static/frontend/assets/user-round-Bg9QUy2N.js`
- `ZaminexB/static/frontend/assets/x-DFLo464x.js`

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-hNVnXzlh.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CyId6Ztx.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage--VOfsbXM.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-C1_wtudz.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B7ZoPiTj.js`
- `ZaminexB/static/frontend/assets/App-C1TT4R09.js`
- `ZaminexB/static/frontend/assets/AreaChart-DDeJw5bM.js`
- `ZaminexB/static/frontend/assets/AttributesPage-uLD-lFyp.js`
- `ZaminexB/static/frontend/assets/Badge-CbELLic_.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DV31QKA4.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BamMdIGX.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DrsGB91q.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BFfOtAgZ.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-C6XHAtN4.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Dimzkx2s.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BTXmWo-g.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-sVU57Gbd.js`
- `ZaminexB/static/frontend/assets/CrmPages-BbE2pEJ4.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CpcdVtXT.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-xoI8tbsG.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-DvNKlRVE.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DYinqPHu.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-LZcltx_b.js`
- `ZaminexB/static/frontend/assets/EmptyChart-CZIXQC27.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CPnpuabM.js`
- `ZaminexB/static/frontend/assets/Input-C7D8dBQ9.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DE3uZwtU.js`
- `ZaminexB/static/frontend/assets/KpiCard-BNU4sAux.js`
- `ZaminexB/static/frontend/assets/LocationSelect-9IqdTaLh.js`
- `ZaminexB/static/frontend/assets/LoginPage-2eYkFd3n.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Dxo1GL42.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-DlhRjLnA.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BiLGz3t2.js`
- `ZaminexB/static/frontend/assets/PageHeader-D-RP_HDl.js`
- `ZaminexB/static/frontend/assets/Pagination-CFT_KF8x.js`
- `ZaminexB/static/frontend/assets/PieChart-Ce1BSGTS.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-Bjp4ump4.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CNONb55Q.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DphQ1jpJ.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DrBLwVu5.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BuPjxVk-.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-CCY-RU2v.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BJ21EhVX.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CWfkynMe.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-B4Dz9xwU.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-Dqb9qTyA.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DnOdtlHy.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-ZKxSYcvv.js`
- `ZaminexB/static/frontend/assets/RadarChart-Du9BDtae.js`
- `ZaminexB/static/frontend/assets/SelectField-Bd9nu4MN.js`
- `ZaminexB/static/frontend/assets/SettingsPage-C8j47sOk.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Dsi9xVnq.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-vSENVVbs.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Dgy0Qa78.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-Wgh8_eZx.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-UPz240Kq.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BW3ERYKW.js`
- `ZaminexB/static/frontend/assets/TicketsPage-NS6GT44T.js`
- `ZaminexB/static/frontend/assets/YAxis-BUojL-H3.js`
- `ZaminexB/static/frontend/assets/archive-DGu1Csx1.js`
- `ZaminexB/static/frontend/assets/arrow-left-EROBljq9.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DzK9IVyN.js`
- `ZaminexB/static/frontend/assets/building-SmbLTYHC.js`
- `ZaminexB/static/frontend/assets/chevron-up-DrFECIDM.js`
- `ZaminexB/static/frontend/assets/circle-alert-Cb7xCgWB.js`
- `ZaminexB/static/frontend/assets/clock-3-t9QTq_3I.js`
- `ZaminexB/static/frontend/assets/clock-BqO1ct5C.js`
- `ZaminexB/static/frontend/assets/download-DZwk6yWU.js`
- `ZaminexB/static/frontend/assets/eye-CBHcNWgb.js`
- `ZaminexB/static/frontend/assets/funnel-BgE8bYFH.js`
- `ZaminexB/static/frontend/assets/grip-vertical-BhimdInr.js`
- `ZaminexB/static/frontend/assets/history-Bdjo8-M8.js`
- `ZaminexB/static/frontend/assets/image-OkIRUC-C.js`
- `ZaminexB/static/frontend/assets/layers-2GWuylIY.js`
- `ZaminexB/static/frontend/assets/leaflet-B6R2c-PK.js`
- `ZaminexB/static/frontend/assets/list-B0GN92nM.js`
- `ZaminexB/static/frontend/assets/loader-circle-NOnWmYvD.js`
- `ZaminexB/static/frontend/assets/mail-GYxYbVze.js`
- `ZaminexB/static/frontend/assets/main-CdLWSgDi.js`
- `ZaminexB/static/frontend/assets/message-square-BOZ90kdA.js`
- `ZaminexB/static/frontend/assets/pageQuery-CFu3EeLE.js`
- `ZaminexB/static/frontend/assets/pen-DZCwZWhZ.js`
- `ZaminexB/static/frontend/assets/phone-CzPhZf7a.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CzAdEW_p.js`
- `ZaminexB/static/frontend/assets/ruler-CAUt9dvx.js`
- `ZaminexB/static/frontend/assets/search-Dbg4NBih.js`
- `ZaminexB/static/frontend/assets/send-BRpGGNZT.js`
- `ZaminexB/static/frontend/assets/smartphone-Dt3yKZDJ.js`
- `ZaminexB/static/frontend/assets/sparkles-BN7F1_IX.js`
- `ZaminexB/static/frontend/assets/tag-Br6H9feq.js`
- `ZaminexB/static/frontend/assets/target-ersiQMV4.js`
- `ZaminexB/static/frontend/assets/trash-2-BlCvSaDl.js`
- `ZaminexB/static/frontend/assets/upload-DJD68QkY.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CVLeNMRj.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BrTJIulQ.js`
- `ZaminexB/static/frontend/assets/useRoles-SUJyOhCA.js`
- `ZaminexB/static/frontend/assets/user-round-DdfFiLMf.js`
- `ZaminexB/static/frontend/assets/x-mhoyFDJc.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
