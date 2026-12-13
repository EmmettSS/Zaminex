# اطلاعات و نیاز یکپارچه — ۲ نوامبر ۲۰۲۶

خواسته: اطلاعات درخواست و نیاز متقاضی یک بخش باشند، چون شرح درخواست اختیاری است؛ سپس کاربر گفت بخش جمع‌شونده نیاز دیده نشده است.

قبل: دو کارت جدا با شرح آزاد بین مشخصات شخص و نیازها. بعد: شخص، رنج و نیاز در یک کارت «اطلاعات درخواست و نیاز متقاضی» هستند؛ شرح آزاد در بخش جمع‌شونده «توضیحات بیشتر (اختیاری)» پس از نیازهاست. شرح نه در رابط اجباری شد نه در سرور. کارت ارجاع مدیر بعد از کارت یکپارچه و دکمه ثبت تازه پس از ارجاع است. خلاصه و قفل سروری انتظار تأیید حفظ شده‌اند.

عنوان بخش جمع‌شونده نوع ملک/شروط به «نوع ملک و شرایط دلخواه (اختیاری)» تغییر و عنوان با زمینه مشخص و توضیح کوتاه بیرون محتوای بسته همراه شد تا کاربر بداند با بازکردن آن انواع ملک و شروط را می‌بیند. بستن بخش داده‌ها را پاک نمی‌کند.

فایل‌های دقیق:

- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: ادغام دو کارت، شرح اختیاری جمع‌شونده و ترتیب ارجاع/ثبت.
- `ZaminexF/src/features/crm/components/NeedsEditor.tsx`: عنوان روشن و راهنمای نمایان برای بخش نوع ملک/شروط.
- `ZaminexF/src/features/crm/inquiryInitialFlow.runtime.test.tsx`: عنوان کارت یکپارچه و بسته‌بودن شرح اختیاری؛ آزمون‌های ثبت بدون شرح حفظ شدند.
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx`: تطبیق عنوان تازه بخش اختیاری.
- `ZaminexF/src/features/crm/components/NeedsEditorMoney.runtime.test.tsx`: بازکردن بخش با عنوان تازه پیش از شرط مالی.
- `DESIGN.md`: ثبت تصمیم یکپارچه و شرح اختیاری و کشف‌پذیری بخش تکمیلی.
- `docs/inquiry-combined-form-2026-11-02.fa.md`: همین گزارش و فهرست دارایی‌ها.
- `docs/DEVELOPER-HANDOFF.fa.md`: ثبت نقطه ورود تحویل.

بررسی واقعی: ۲۳ آزمون مرتبط در چهار فایل موفق؛ lint و build نهایی و diff-check موفق. مرورگر و مجموعه کامل فرانت و آزمون بک‌اند در این نوبت اجرا نشدند. سورس حذف نشده؛ سایر تغییرات قبلی مخزن به این درخواست نسبت داده نمی‌شوند. بک‌اند، داده کاربران، دیتابیس، migration، تنظیمات و وابستگی تغییر نکردند. سورس و خروجی build هم‌نسخه یا ساخت در مقصد منتقل شود؛ build کل وضعیت فعلی سورس را نیز بسته‌بندی می‌کند. commit، push و استقرار خارجی انجام نشد.

## خروجی دقیق ساخت

ساخته‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-BiosKIc8.js`
- `ZaminexB/static/frontend/assets/ActionMenu-B4Jop52p.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-C0oW3yXh.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-EeIMDWtb.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Dc2afL7T.js`
- `ZaminexB/static/frontend/assets/App-Ctnh1XCN.js`
- `ZaminexB/static/frontend/assets/AreaChart-CWpbTisa.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CKmNyEYk.js`
- `ZaminexB/static/frontend/assets/Badge-76ZEjAL7.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-x_5fTvRr.js`
- `ZaminexB/static/frontend/assets/CityCombobox-t7BrnO0R.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BWB0c83w.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DHP4fTUa.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-D7YQXa6x.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CLlplq-9.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-aMhe4FBj.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DXf1ymJm.js`
- `ZaminexB/static/frontend/assets/CrmPages-BLj8OgZm.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-m1reHWkd.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-lJz3MHhz.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-Bg0eYGiR.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D_jjrZag.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DIgXAZU7.js`
- `ZaminexB/static/frontend/assets/EmptyChart-DzZAUNvV.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-Dyf6tHjb.js`
- `ZaminexB/static/frontend/assets/Input-D0HVUWVr.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-tSMYwxic.js`
- `ZaminexB/static/frontend/assets/KpiCard-BuOMDqiN.js`
- `ZaminexB/static/frontend/assets/LocationSelect-mNTuMU8w.js`
- `ZaminexB/static/frontend/assets/LoginPage-C9xvSjex.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Cw13sMS3.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-DLjLlp8t.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DLK3lR-L.js`
- `ZaminexB/static/frontend/assets/PageHeader-BcmHrgk8.js`
- `ZaminexB/static/frontend/assets/Pagination-CioE--75.js`
- `ZaminexB/static/frontend/assets/PieChart-CUyQsQHX.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DpKGpO6l.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CwezWtbO.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CPAiLvwW.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DPncJSAf.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BOmanUyX.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-fMP29Kef.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-081jl4Ut.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CVqTeGzv.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-D32qjkFa.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-C-uFiBlF.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BqskfLXC.js`
- `ZaminexB/static/frontend/assets/RadarChart-CAqcGFiG.js`
- `ZaminexB/static/frontend/assets/SelectField-CJAe2KCL.js`
- `ZaminexB/static/frontend/assets/SettingsPage-NIW9U8bV.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Dq41-_qQ.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DXGn49Ku.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CxNZAnwR.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DR528M8U.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BX6dJ2nm.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-C2st-Ipp.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BbKhjZ7X.js`
- `ZaminexB/static/frontend/assets/YAxis-ZhjlNbpt.js`
- `ZaminexB/static/frontend/assets/archive-B-S411mV.js`
- `ZaminexB/static/frontend/assets/arrow-left-65NU-PFl.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DEXl8OJb.js`
- `ZaminexB/static/frontend/assets/building-hfSuddGK.js`
- `ZaminexB/static/frontend/assets/chevron-up-BcpnBoSE.js`
- `ZaminexB/static/frontend/assets/circle-alert-CEXWjRoK.js`
- `ZaminexB/static/frontend/assets/clock-3-BGUL1MT-.js`
- `ZaminexB/static/frontend/assets/clock-DYrygO2N.js`
- `ZaminexB/static/frontend/assets/download-C-0Jm-0E.js`
- `ZaminexB/static/frontend/assets/eye-Dg30X21O.js`
- `ZaminexB/static/frontend/assets/funnel-CK1fF7le.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CRTqxn5k.js`
- `ZaminexB/static/frontend/assets/history-Cjp_bw1s.js`
- `ZaminexB/static/frontend/assets/image-DkklFjA8.js`
- `ZaminexB/static/frontend/assets/index-BhoDvsBk.js`
- `ZaminexB/static/frontend/assets/layers-C9OmaD50.js`
- `ZaminexB/static/frontend/assets/leaflet-DPn2m6Ru.js`
- `ZaminexB/static/frontend/assets/list-DQf36rY-.js`
- `ZaminexB/static/frontend/assets/loader-circle-pMfyb3ab.js`
- `ZaminexB/static/frontend/assets/mail-mPM93rs2.js`
- `ZaminexB/static/frontend/assets/main-Wc0JLmJp.js`
- `ZaminexB/static/frontend/assets/message-square-CgEsVibd.js`
- `ZaminexB/static/frontend/assets/pageQuery-UJbYBRfY.js`
- `ZaminexB/static/frontend/assets/pen-BV8D9InO.js`
- `ZaminexB/static/frontend/assets/phone-DGYigJLE.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CdxN8c9S.js`
- `ZaminexB/static/frontend/assets/ruler-CfSvE3np.js`
- `ZaminexB/static/frontend/assets/search-DRrWYXwZ.js`
- `ZaminexB/static/frontend/assets/send-Cs8bR-tZ.js`
- `ZaminexB/static/frontend/assets/smartphone-DSEweLYQ.js`
- `ZaminexB/static/frontend/assets/sparkles-CGo416px.js`
- `ZaminexB/static/frontend/assets/tag-CWbnss8J.js`
- `ZaminexB/static/frontend/assets/target-Cn_Z3tMh.js`
- `ZaminexB/static/frontend/assets/trash-2-CdaIiG5H.js`
- `ZaminexB/static/frontend/assets/upload-BHvmjtVS.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DBZ3PjSA.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-J1rKcdnb.js`
- `ZaminexB/static/frontend/assets/useRoles-BEq9voEr.js`
- `ZaminexB/static/frontend/assets/user-round-bZkhbFg8.js`
- `ZaminexB/static/frontend/assets/x-tTvaX2Nr.js`

ویرایش‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-BzdhynII.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BDrQSBhP.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Y_ErtPdb.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BEqDurMV.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Bmtl17Dj.js`
- `ZaminexB/static/frontend/assets/App-Cm8HGCSy.js`
- `ZaminexB/static/frontend/assets/AreaChart-DDi6y80k.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DZD2n4uu.js`
- `ZaminexB/static/frontend/assets/Badge-BgI1J7fe.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DwNloGzK.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DLYXsAFg.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-1yjE5kwx.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DGUQrhiL.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Z4dV1Ctg.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BoQAvVoP.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BeVV_wtV.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BwvtWjcW.js`
- `ZaminexB/static/frontend/assets/CrmPages-BclVNFNP.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-BuR58An2.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-4Pqm7KVC.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BZiYL_KN.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D4AmwBH7.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BlOkKKxI.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BwFSNj98.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-6zOeQESq.js`
- `ZaminexB/static/frontend/assets/Input-5eYF9fSd.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BbySuVsD.js`
- `ZaminexB/static/frontend/assets/KpiCard-DlwGm1HT.js`
- `ZaminexB/static/frontend/assets/LocationSelect-k2ipblZx.js`
- `ZaminexB/static/frontend/assets/LoginPage-DpsD670X.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-BuIB9EWw.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Dj_SR6mZ.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-C6QuIu7Y.js`
- `ZaminexB/static/frontend/assets/PageHeader-VeKShKaQ.js`
- `ZaminexB/static/frontend/assets/Pagination-DhSpoiEc.js`
- `ZaminexB/static/frontend/assets/PieChart-D3b7h1tc.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-Cx7O2pKR.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D4wWBNNc.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BOBQ3Hiu.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DF9JcZC1.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-XVoqXCvt.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-D_CuL6oq.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Bdn5B6yF.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-D2QmnTZ_.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BB-ywoDY.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CHv-P71-.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CcMWywRi.js`
- `ZaminexB/static/frontend/assets/RadarChart-BVCDrsAM.js`
- `ZaminexB/static/frontend/assets/SelectField-CpE-fqK8.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BGJyQ85l.js`
- `ZaminexB/static/frontend/assets/StatusBadge-B0v1OcUh.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BFAi5h9l.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DRak_ii8.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BLf-i9hZ.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BBd8AIm6.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-VAsg9jcP.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DD4NiFrL.js`
- `ZaminexB/static/frontend/assets/YAxis-XK54brm8.js`
- `ZaminexB/static/frontend/assets/archive-bHX-xi55.js`
- `ZaminexB/static/frontend/assets/arrow-left-BHr8XUm2.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CMJVQ-Vu.js`
- `ZaminexB/static/frontend/assets/building-u4HusH1w.js`
- `ZaminexB/static/frontend/assets/chevron-up-kl0ae886.js`
- `ZaminexB/static/frontend/assets/circle-alert-Cepp8RDv.js`
- `ZaminexB/static/frontend/assets/clock-3-BKL9Am_M.js`
- `ZaminexB/static/frontend/assets/clock-cnK2hei8.js`
- `ZaminexB/static/frontend/assets/download-CaRRCUwr.js`
- `ZaminexB/static/frontend/assets/eye-C-GI6utZ.js`
- `ZaminexB/static/frontend/assets/funnel-CFuJ7Vhr.js`
- `ZaminexB/static/frontend/assets/grip-vertical-B4befb42.js`
- `ZaminexB/static/frontend/assets/history-Dq8m4Q93.js`
- `ZaminexB/static/frontend/assets/image-DJoHuzuc.js`
- `ZaminexB/static/frontend/assets/index-BosqK1wG.js`
- `ZaminexB/static/frontend/assets/layers-BxFVWZIF.js`
- `ZaminexB/static/frontend/assets/leaflet-BkkWtPyX.js`
- `ZaminexB/static/frontend/assets/list-CkCE-f4_.js`
- `ZaminexB/static/frontend/assets/loader-circle-CclWNES3.js`
- `ZaminexB/static/frontend/assets/mail-BI6LCyyO.js`
- `ZaminexB/static/frontend/assets/main-FGTX0qUn.js`
- `ZaminexB/static/frontend/assets/message-square-Gy3EVZ_B.js`
- `ZaminexB/static/frontend/assets/pageQuery-Bo189QFC.js`
- `ZaminexB/static/frontend/assets/pen-_43LBS7g.js`
- `ZaminexB/static/frontend/assets/phone-DI1CbVQB.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DPsdKQb1.js`
- `ZaminexB/static/frontend/assets/ruler-DUsF8309.js`
- `ZaminexB/static/frontend/assets/search-CjTLIXEu.js`
- `ZaminexB/static/frontend/assets/send-D9ks5g3b.js`
- `ZaminexB/static/frontend/assets/smartphone-B6FaBaJD.js`
- `ZaminexB/static/frontend/assets/sparkles-Cw5GHc8S.js`
- `ZaminexB/static/frontend/assets/tag-BERcl2Ng.js`
- `ZaminexB/static/frontend/assets/target-DS4_FWOb.js`
- `ZaminexB/static/frontend/assets/trash-2-Bj3cJQWg.js`
- `ZaminexB/static/frontend/assets/upload-B9scLS0w.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-JbRSkRJ6.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-pXIS_bF3.js`
- `ZaminexB/static/frontend/assets/useRoles-D4fM0xhJ.js`
- `ZaminexB/static/frontend/assets/user-round-BfOGowej.js`
- `ZaminexB/static/frontend/assets/x-kzQhFDrw.js`
