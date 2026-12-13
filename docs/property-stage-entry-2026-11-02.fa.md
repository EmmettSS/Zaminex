# ورود مستقیم به مرحله از راهنمای پرونده — ۲ نوامبر ۲۰۲۶

خواسته کاربر: کنار «الان چه کاری انجام بدهم؟» اقدام قابل کلیک باشد تا کاربر برای شروع کار سردرگم نشود؛ درخواست بعدی آن را به سایر مراحل همین پرونده تعمیم داد.

## رفتار قبل و بعد

قبل: راهنما توضیح می‌داد ولی دکمه ورود نداشت؛ لینک عمومی بالای صفحه نام قدیمی «ادامه در ویزارد هفت‌مرحله‌ای» داشت. همچنین متن راهنمای کارشناسی هنوز مدیر غیرمسئول را به تکمیل اطلاعات دعوت می‌کرد، در حالی که ویرایش قبلاً به مسئول پرونده محدود شده بود.

بعد: در مشاهده پرونده، اگر کاربر در مرحله جاری امکان اقدام داشته باشد، دکمه «ورود به مرحله [نام مرحله]» در همان کارت راهنما نمایش داده می‌شود. دکمه همان شناسه پرونده را در صفحه مراحل ثبت ملک باز می‌کند؛ مرحله جاری از وضعیت سرور تعیین می‌شود. پذیرش و ارجاع قدیمی هر دو به مرحله یکپارچه «تأیید و تعیین کارشناس» هدایت می‌شوند؛ کارشناسی، تأیید ملک و فایل عرضه نام مرحله خود را دارند. در پرونده بسته و حالت انتظار اقدام شخص دیگر، دکمه عملیاتی نمایش داده نمی‌شود. لینک عمومی بالای صفحه «مشاهده مراحل ثبت ملک» نام دارد. مدیر غیرمسئول در راهنمای کارشناسی نیز وضعیت انتظار را می‌بیند؛ مدیرِ مسئول پرونده همچنان دکمه ورود دارد.

صفحه مراحل ثبت ملک از قبل در هنگام مشاهده مرحله گذشته دکمه بازگشت به مرحله جاری داشت؛ همان رفتار حفظ شد. این درخواست سایر انواع پرونده و درخواست متقاضی را تغییر نمی‌دهد.

## فایل‌های این نوبت و دلیل تغییر

- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: دکمه در راهنمای مرحله، نام‌گذاری از تعریف مشترک مراحل، هدایت همان شناسه و اصلاح نام پیوند عمومی.
- `ZaminexF/src/features/crm/lib/supplyDomain.ts`: راهنمای کارشناسی و امکان اقدام بر اساس مسئول پرونده، هماهنگ با مجوز قبلاً اصلاح‌شده.
- `ZaminexF/src/features/crm/PropertyRegisterAssignment.runtime.test.tsx`: ۹ حالت تازه برای مدیر/مشاور مسئول و غیرمسئول، پذیرش، ارجاع قدیمی، تأیید، عرضه، بسته و شناسه مقصد. دو سناریوی مثبت کارشناسی پیش از پیاده‌سازی دکمه شکست خوردند و پس از اصلاح موفق شدند.
- `DESIGN.md`: ثبت قاعده ورود مستقیم و حالت انتظار.
- `docs/property-stage-entry-2026-11-02.fa.md`: همین گزارش و فهرست خروجی ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: افزودن بخش تحویل این درخواست بدون بازنویسی سابقه.

سورس جدید ساخته یا حذف نشد. تغییرات قبلی و همزمان مخزن متعلق به این نوبت نیستند.

## بررسی و انتقال

۳۲ آزمون متمرکز در دو فایل پاس شدند. نتیجه آخرین اجرای کل فرانت و ساخت در سند تحویل ثبت می‌شود. بررسی فاصله‌های diff فایل‌های مرتبط موفق بود. مرورگر طبق دستور کاربر اجرا نشد؛ تأیید دیداری با کاربر است. تست بک‌اند اجرا نشد؛ کد بک‌اند، API، داده اصلی، دیتابیس، مهاجرت، تنظیمات و وابستگی‌ها تغییر نکردند. برای انتقال سورس و ساخت هم‌نسخه منتقل یا build دوباره انجام شود. commit، push و استقرار خارجی انجام نشده است.

## مسیر دقیق خروجی ساخت

ساخت از وضعیت جاری مخزن انجام شده و سایر تغییرات موجود را نیز بسته‌بندی می‌کند؛ این فهرست اختلاف محتوای قبل و بعد همین build است.

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-D6cxvjoM.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CKYnojbi.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-C9DIZ_x9.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DDyA0uAC.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CUFLjmva.js`
- `ZaminexB/static/frontend/assets/App-C9rmc4oX.js`
- `ZaminexB/static/frontend/assets/AreaChart-DMnOj0lU.js`
- `ZaminexB/static/frontend/assets/AttributesPage-Wgc3gxpk.js`
- `ZaminexB/static/frontend/assets/Badge-gNe9aVU1.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DSp1645m.js`
- `ZaminexB/static/frontend/assets/CityCombobox-JyajYffR.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DRs5O9sG.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BaPmTRuG.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DSoFUFW7.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Dzm0Jf_X.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-Clcxj0-d.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DZOf5T67.js`
- `ZaminexB/static/frontend/assets/CrmPages-Bnq4dfna.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CogxGlcf.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-BMTKWvLf.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BRu4-yNF.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-Dj9N5ZEu.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CIRNz78P.js`
- `ZaminexB/static/frontend/assets/EmptyChart-0ZJPWzSA.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-Dx-excLY.js`
- `ZaminexB/static/frontend/assets/Input-ClARCUxi.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DejqlnlH.js`
- `ZaminexB/static/frontend/assets/KpiCard-DFNWWNgx.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DmVhVvNU.js`
- `ZaminexB/static/frontend/assets/LoginPage-BX2ISR4j.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CPyNR71M.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-RWcdqRx_.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-B8eV1AT4.js`
- `ZaminexB/static/frontend/assets/PageHeader-CTrRVdPR.js`
- `ZaminexB/static/frontend/assets/Pagination-Cv2-zQSw.js`
- `ZaminexB/static/frontend/assets/PieChart-BPA7rOBf.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-Cwk5k1O3.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-k_SamVpo.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-4oUyerw6.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BBFCMWBE.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DRm23O1u.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CJjrIHcW.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CVDUUMyk.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DMvKR_Fd.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-D3-hq1Mu.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-D24WLuRE.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-T2OVDeGN.js`
- `ZaminexB/static/frontend/assets/RadarChart-D-7ghDVi.js`
- `ZaminexB/static/frontend/assets/SelectField-DEZjWKEk.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BhUM6a_T.js`
- `ZaminexB/static/frontend/assets/StatusBadge-C8UwHZ53.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-eAr9XYjg.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-9BH8hUTJ.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CdBX8xHf.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DGiObjLp.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-UfKtxKml.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DUMrpmfH.js`
- `ZaminexB/static/frontend/assets/YAxis-ChmyXahk.js`
- `ZaminexB/static/frontend/assets/archive-DZz7lrj2.js`
- `ZaminexB/static/frontend/assets/arrow-left-UJFlUlJM.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CXqibWug.js`
- `ZaminexB/static/frontend/assets/building-D25F6IV_.js`
- `ZaminexB/static/frontend/assets/chevron-up-CNZh7-G_.js`
- `ZaminexB/static/frontend/assets/circle-alert-B3tQ5o_R.js`
- `ZaminexB/static/frontend/assets/clock-3-gJhZfEJ2.js`
- `ZaminexB/static/frontend/assets/clock-Ci1M_Sux.js`
- `ZaminexB/static/frontend/assets/download-UxKf1flg.js`
- `ZaminexB/static/frontend/assets/eye-RTuYWTnf.js`
- `ZaminexB/static/frontend/assets/funnel-BIiBR-zc.js`
- `ZaminexB/static/frontend/assets/grip-vertical-C0Sr7ADV.js`
- `ZaminexB/static/frontend/assets/history-hsuVDc0Y.js`
- `ZaminexB/static/frontend/assets/image-CIvLvTvB.js`
- `ZaminexB/static/frontend/assets/index-C4Kmqh1R.js`
- `ZaminexB/static/frontend/assets/layers-r5EuqgXI.js`
- `ZaminexB/static/frontend/assets/leaflet-DpiIBcoR.js`
- `ZaminexB/static/frontend/assets/list-9CaTi5ak.js`
- `ZaminexB/static/frontend/assets/loader-circle-CSrPnFBo.js`
- `ZaminexB/static/frontend/assets/mail-D6KV3sYx.js`
- `ZaminexB/static/frontend/assets/main-_PhluM3i.js`
- `ZaminexB/static/frontend/assets/message-square-DuQv_Htw.js`
- `ZaminexB/static/frontend/assets/pageQuery-CUGlSGYN.js`
- `ZaminexB/static/frontend/assets/pen-BdV27z9C.js`
- `ZaminexB/static/frontend/assets/phone-B3lhMdYa.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BlefMoBM.js`
- `ZaminexB/static/frontend/assets/ruler-BcB63sPy.js`
- `ZaminexB/static/frontend/assets/search-BeqczHun.js`
- `ZaminexB/static/frontend/assets/send-xIRhGvw7.js`
- `ZaminexB/static/frontend/assets/smartphone-BM7M1LOB.js`
- `ZaminexB/static/frontend/assets/sparkles-BXnNhdVX.js`
- `ZaminexB/static/frontend/assets/tag-CUGaPeJa.js`
- `ZaminexB/static/frontend/assets/target-C33RWRC0.js`
- `ZaminexB/static/frontend/assets/trash-2-C-SR24Ai.js`
- `ZaminexB/static/frontend/assets/upload-avl1OBc9.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DBBtZPQc.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-Dyd9wcml.js`
- `ZaminexB/static/frontend/assets/useRoles-DrlekCca.js`
- `ZaminexB/static/frontend/assets/user-round-Btmi33wf.js`
- `ZaminexB/static/frontend/assets/x-DJWHsdDm.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-Di0yK010.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CbZOzAHE.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CJCRgZEG.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CRdbWTml.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-DIJNmGgD.js`
- `ZaminexB/static/frontend/assets/App-Bar5t9qO.js`
- `ZaminexB/static/frontend/assets/AreaChart-DRjiaKI_.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BTPt2K3K.js`
- `ZaminexB/static/frontend/assets/Badge-B_NP6krC.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-tl2mYzkj.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BitwylzZ.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DfS_FKlk.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Bv3wnsWc.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DJP0htbo.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-60cf2oDP.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-o-dm5-9R.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-zMHFXVCT.js`
- `ZaminexB/static/frontend/assets/CrmPages-BeLdHvTZ.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-ak-7aqEa.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CBQpGHFx.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BG4dQLfu.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BSEWkLvQ.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DNrwBC9L.js`
- `ZaminexB/static/frontend/assets/EmptyChart-C9UsRt3Y.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DErczMmo.js`
- `ZaminexB/static/frontend/assets/Input-OJfBYmcI.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DmoSd4_X.js`
- `ZaminexB/static/frontend/assets/KpiCard-kplZuNlR.js`
- `ZaminexB/static/frontend/assets/LocationSelect-D6CRS3mD.js`
- `ZaminexB/static/frontend/assets/LoginPage-2HKjcw48.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B-zF1m9D.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-DAdarlrf.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DIBimeq7.js`
- `ZaminexB/static/frontend/assets/PageHeader-DSzZax4J.js`
- `ZaminexB/static/frontend/assets/Pagination-CQ0vmSGD.js`
- `ZaminexB/static/frontend/assets/PieChart-DV4CEby3.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CFsr4oxP.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-C78OO4gn.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-D4ZbvcMG.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BHw6PuGi.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DMS4VxQD.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CnT72xkm.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-iIvWlmim.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-0niwUndB.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-Dvke0UQh.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CbMJ8AE5.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BjliFzc8.js`
- `ZaminexB/static/frontend/assets/RadarChart-Dn-yiHy6.js`
- `ZaminexB/static/frontend/assets/SelectField-DhayYQqT.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BDleFi-J.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BMty9a4k.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BOFJohu_.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BFeJUnRZ.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DXsfh8Wd.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CPldOazR.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-PoLCSKlJ.js`
- `ZaminexB/static/frontend/assets/TicketsPage-UE0sTUcf.js`
- `ZaminexB/static/frontend/assets/YAxis-De80hU93.js`
- `ZaminexB/static/frontend/assets/archive-BXpuhcBV.js`
- `ZaminexB/static/frontend/assets/arrow-left-YMSS0e83.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dabaz7gQ.js`
- `ZaminexB/static/frontend/assets/building-DQCQ1OG7.js`
- `ZaminexB/static/frontend/assets/chevron-up-BdJRBeBV.js`
- `ZaminexB/static/frontend/assets/circle-alert-B1-Etf2x.js`
- `ZaminexB/static/frontend/assets/clock-3-CjXad36b.js`
- `ZaminexB/static/frontend/assets/clock-9U7iFREt.js`
- `ZaminexB/static/frontend/assets/download-qUTuENBa.js`
- `ZaminexB/static/frontend/assets/eye-VJRcsRNY.js`
- `ZaminexB/static/frontend/assets/funnel-DudLFABt.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Di2eMrgX.js`
- `ZaminexB/static/frontend/assets/history-BPQiSMJv.js`
- `ZaminexB/static/frontend/assets/image-0OluBLaX.js`
- `ZaminexB/static/frontend/assets/index-Bb1EW-yL.js`
- `ZaminexB/static/frontend/assets/layers-CKR8qdg8.js`
- `ZaminexB/static/frontend/assets/leaflet-DfCYht2g.js`
- `ZaminexB/static/frontend/assets/list-D9oNsUk0.js`
- `ZaminexB/static/frontend/assets/loader-circle-CA4y05t3.js`
- `ZaminexB/static/frontend/assets/mail-C7h_7CvD.js`
- `ZaminexB/static/frontend/assets/main-Cc8971dq.js`
- `ZaminexB/static/frontend/assets/message-square-jn13GLlX.js`
- `ZaminexB/static/frontend/assets/pageQuery-CcdMA5-r.js`
- `ZaminexB/static/frontend/assets/pen-DiSa8uXh.js`
- `ZaminexB/static/frontend/assets/phone-DP8dIqff.js`
- `ZaminexB/static/frontend/assets/refresh-cw-D2POI5Xp.js`
- `ZaminexB/static/frontend/assets/ruler-DJjkPSyk.js`
- `ZaminexB/static/frontend/assets/search-lw5sgKkq.js`
- `ZaminexB/static/frontend/assets/send-CSXb4Hch.js`
- `ZaminexB/static/frontend/assets/smartphone-BdfUGE52.js`
- `ZaminexB/static/frontend/assets/sparkles-DDAwcUDW.js`
- `ZaminexB/static/frontend/assets/tag-yQLEIir2.js`
- `ZaminexB/static/frontend/assets/target-m8WGtefo.js`
- `ZaminexB/static/frontend/assets/trash-2-N-8va0Rl.js`
- `ZaminexB/static/frontend/assets/upload-7Mlxh9ib.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-B76WmOMM.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CMzNqR7N.js`
- `ZaminexB/static/frontend/assets/useRoles-4n-2XmCH.js`
- `ZaminexB/static/frontend/assets/user-round-DuJ-LAdr.js`
- `ZaminexB/static/frontend/assets/x-CH8Qn2z4.js`

## نتیجه نهایی

کل فرانت: ۴۹۵ آزمون در ۵۵ فایل همگی موفق؛ lint و build موفق. آزمون مرورگر و بک‌اند در این نوبت اجرا نشدند.
