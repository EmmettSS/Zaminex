# دسته‌بندی فهرست متقاضی بر اساس مراحل نهایی — ۲ نوامبر ۲۰۲۶

خواسته: دسته‌بندی رنگی و شمارنده بالای فهرست متقاضی مانند پرونده ملک، بر اساس مراحل نهایی؛ همچنین حذف دو دسته پذیرش مشاور و تأیید ملک از بالای فهرست ملک.

قبل: فهرست متقاضی فیلترهای عمومی داشت ولی دکمه‌های مرحله‌ای ملک را نداشت. بعد: همه، ثبت درخواست، تأیید و ارجاع مدیر رنج، معرفی فایل، بازدید، مذاکره، قرارداد و بسته‌شده با شمار واقعی داده مجاز دریافت‌شده نمایش داده می‌شوند. منبع شش مرحله، INQUIRY_STEPS مشترک فعلی است؛ stage قدیمی needs به ثبت درخواست و reception/assignment به تأیید و ارجاع نگاشت موجود می‌شوند. بسته‌شدن از stage/status واقعی بررسی می‌شود. انتخاب هر مرحله فقط کارت‌های همان گروه را نشان می‌دهد و رنگ انتخاب‌شده همان کلاس‌های دسته‌بندی ملک است. شمارنده‌ها قبل از اعمال انتخاب مرحله و پس از فیلترهای عمومی فعلی محاسبه می‌شوند؛ useLoad همه صفحه‌های پاسخ مجاز را جمع‌آوری می‌کند، پس شمار به صفحه اول محدود نیست. هنگام بارگذاری/خطا عدد صفر ادعا نمی‌شود. مرحله انتخابی با رفتن به جزئیات و برگشت در همان مؤلفه حفظ می‌شود.

در فهرست ملک دو دکمه «پذیرش مشاور» و «تأیید ملک» از ردیف دسته‌بندی حذف شدند؛ هیچ وضعیت بک‌اند یا ثبت تاریخی حذف نشد و رکوردهای آن دو وضعیت در همه باقی می‌مانند. درخواست کاربر مربوط به ردیف دسته‌بندی بود؛ مراحل ویزارد/قواعد کسب‌وکار سرور دست‌کاری نشدند.

فایل‌های دقیق:

- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: انتخاب مرحله، شمارنده روی ردیف‌های واقعی، دکمه‌های مرحله‌ای هم‌شکل ملک و حالت خالی همان مرحله.
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: حذف دو دسته خواسته‌شده از ردیف دکمه‌ها.
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx`: آزمون هشت دسته همه/شش مرحله/بسته، شمار پایدار، فیلتر کارت‌ها و مرحله خالی.
- `DESIGN.md`: ثبت مبنای مراحل نهایی و تفاوت تغییر دسته‌بندی با قواعد سرور.
- `docs/inquiry-stage-groups-2026-11-02.fa.md`: همین گزارش و خروجی ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: ثبت تحویل این درخواست.

۴۲ آزمون مرتبط در دو فایل موفق؛ lint/build نهایی و diff-check موفق. مرورگر، کل فرانت و بک‌اند در این نوبت اجرا نشدند؛ تأیید دیداری ادعا نمی‌شود. سورس حذف نشده و سایر تغییرات قبلی مخزن به این نوبت نسبت داده نمی‌شوند. بک‌اند، داده اصلی، دیتابیس، migration، تنظیمات و وابستگی تغییر نکردند. سورس و build هم‌نسخه یا ساخت در مقصد لازم است؛ build کل وضعیت فعلی سورس را بسته‌بندی می‌کند. commit، push یا استقرار خارجی انجام نشد.

## فهرست دقیق خروجی ساخت

ساخته‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-CAhTHzAu.js`
- `ZaminexB/static/frontend/assets/ActionMenu-DgrVdskk.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DFWGe6jY.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-B85LfHIQ.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-DwMbEN-i.js`
- `ZaminexB/static/frontend/assets/App-B3cPubez.js`
- `ZaminexB/static/frontend/assets/AreaChart-DmxFzxMF.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BEx0M9Zz.js`
- `ZaminexB/static/frontend/assets/Badge-CUXiB0cr.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-D2iaP4nr.js`
- `ZaminexB/static/frontend/assets/CityCombobox-38CwUQ2-.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DDL36bJq.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-33eE71Jj.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-BlEpzPaJ.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BiICAI67.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CG-WufXK.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-D-L2s-9V.js`
- `ZaminexB/static/frontend/assets/CrmPages-1eshTFPZ.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-D374gspu.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CFcRSJlk.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-AVuqAwRJ.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BTbroGVO.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C_E3yZfV.js`
- `ZaminexB/static/frontend/assets/EmptyChart-CCBvVI6D.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BxCCrMiE.js`
- `ZaminexB/static/frontend/assets/Input-IUrKQRim.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BrLRlcWo.js`
- `ZaminexB/static/frontend/assets/KpiCard-DXF0i4Y2.js`
- `ZaminexB/static/frontend/assets/LocationSelect-ixc8kNgg.js`
- `ZaminexB/static/frontend/assets/LoginPage-BhOZrSva.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-BgpM3hLx.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Co7dQG7b.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Dsl9AZa8.js`
- `ZaminexB/static/frontend/assets/PageHeader-D_-em675.js`
- `ZaminexB/static/frontend/assets/Pagination-DY9MLExV.js`
- `ZaminexB/static/frontend/assets/PieChart-CRBBoXiG.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-B7ayYMAk.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-Bj3sNWJh.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DEOTDTWA.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-JsU_Nmb_.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Dzpqhsr7.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-twNQSHYL.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-igqhsdjs.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Ds7XG2kp.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DT2ylomx.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-0XsIeJ0r.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-be2NdYTI.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DD4-WXWv.js`
- `ZaminexB/static/frontend/assets/RadarChart-BJy0Yumz.js`
- `ZaminexB/static/frontend/assets/SelectField-DdLP0nZF.js`
- `ZaminexB/static/frontend/assets/SettingsPage-6w_h-adc.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Oev9b0xK.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CKGXUK4_.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-B15E09lQ.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-T7BNVgw3.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CrynpXBw.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Bvv_jfM1.js`
- `ZaminexB/static/frontend/assets/TicketsPage-C0ldLHEe.js`
- `ZaminexB/static/frontend/assets/YAxis-nw-9WJKX.js`
- `ZaminexB/static/frontend/assets/archive-ClXIBXJR.js`
- `ZaminexB/static/frontend/assets/arrow-left-DsNeUZzn.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-v2rN50ml.js`
- `ZaminexB/static/frontend/assets/building-8bEJUFRc.js`
- `ZaminexB/static/frontend/assets/chevron-up-BBn4ETQ7.js`
- `ZaminexB/static/frontend/assets/circle-alert-8RqFEFxa.js`
- `ZaminexB/static/frontend/assets/clock-3-BA_J5Vmu.js`
- `ZaminexB/static/frontend/assets/clock-TK3zz9_9.js`
- `ZaminexB/static/frontend/assets/download-CjD6easB.js`
- `ZaminexB/static/frontend/assets/eye-JSvCU4QX.js`
- `ZaminexB/static/frontend/assets/funnel-VhqQd6V3.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Dp1Mhp-6.js`
- `ZaminexB/static/frontend/assets/history-BV5qHrZP.js`
- `ZaminexB/static/frontend/assets/image-OgqY7mPN.js`
- `ZaminexB/static/frontend/assets/index-Cvl7gKJ-.js`
- `ZaminexB/static/frontend/assets/layers-DYOK-UqZ.js`
- `ZaminexB/static/frontend/assets/leaflet-Ctq8YDvg.js`
- `ZaminexB/static/frontend/assets/list-BHmJeY2U.js`
- `ZaminexB/static/frontend/assets/loader-circle-CIU_g8o4.js`
- `ZaminexB/static/frontend/assets/mail-Wja16eqn.js`
- `ZaminexB/static/frontend/assets/main-CLrqmFLm.js`
- `ZaminexB/static/frontend/assets/message-square-CwV-fuJ0.js`
- `ZaminexB/static/frontend/assets/pageQuery-DqtK9O0v.js`
- `ZaminexB/static/frontend/assets/pen-C4JSTizj.js`
- `ZaminexB/static/frontend/assets/phone-D3LEtSVo.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BpOQIxiT.js`
- `ZaminexB/static/frontend/assets/ruler-nBMiloZV.js`
- `ZaminexB/static/frontend/assets/search-Cf3-JJBk.js`
- `ZaminexB/static/frontend/assets/send-BjoWg9Ai.js`
- `ZaminexB/static/frontend/assets/smartphone-BCPLOCRd.js`
- `ZaminexB/static/frontend/assets/sparkles-R31SZ0FO.js`
- `ZaminexB/static/frontend/assets/tag-DWTiGYXA.js`
- `ZaminexB/static/frontend/assets/target-DtKNCLtT.js`
- `ZaminexB/static/frontend/assets/trash-2-DCjpDlzp.js`
- `ZaminexB/static/frontend/assets/upload-CwV3Irdq.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BDTFv5Ff.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CWBJKjBm.js`
- `ZaminexB/static/frontend/assets/useRoles-erUiyDvM.js`
- `ZaminexB/static/frontend/assets/user-round-s_3dviLx.js`
- `ZaminexB/static/frontend/assets/x-DtuneUmV.js`

ویرایش‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-Z8WIG2wD.js`
- `ZaminexB/static/frontend/assets/ActionMenu-R9uif9SU.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CaEyUIs_.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-B4jixa2L.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-BFJb3TaO.js`
- `ZaminexB/static/frontend/assets/App-DZoenCgP.js`
- `ZaminexB/static/frontend/assets/AreaChart-BeklzOKi.js`
- `ZaminexB/static/frontend/assets/AttributesPage-oXmYponb.js`
- `ZaminexB/static/frontend/assets/Badge-VdEfCpKK.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BsRUiHzT.js`
- `ZaminexB/static/frontend/assets/CityCombobox-YUqkR0Ry.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-pjHXf_qP.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-avbc4L1k.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-WUYKgcIO.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CkzjnwpT.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DJ92RQpj.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Bj_LdB0O.js`
- `ZaminexB/static/frontend/assets/CrmPages-CP7Yo5TP.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DiBQyMOv.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DyqkaXEh.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-DLvYP0Uj.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D8l5xo1U.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-x6ZxvaP5.js`
- `ZaminexB/static/frontend/assets/EmptyChart-OEoVTK4x.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CeWVDkx5.js`
- `ZaminexB/static/frontend/assets/Input-DiujjXD6.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-zDDiTy8c.js`
- `ZaminexB/static/frontend/assets/KpiCard--1U3esP8.js`
- `ZaminexB/static/frontend/assets/LocationSelect-KgEw1tq_.js`
- `ZaminexB/static/frontend/assets/LoginPage-CmrUE_Jc.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B8YtuJy9.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-D84BMenw.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CfnbudCN.js`
- `ZaminexB/static/frontend/assets/PageHeader-Co-04l2A.js`
- `ZaminexB/static/frontend/assets/Pagination-1o72fNnQ.js`
- `ZaminexB/static/frontend/assets/PieChart-V6k5P8Jk.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-D6SY6wQf.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CLyEhdOe.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CEhbwpq6.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DrFZiw_p.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CslIJco1.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-k32CR2i6.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-C1RoVHiu.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-4r-V-Ph8.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-B-um7jc_.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-ve78fID3.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-HOdKf3Fc.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CkDfAIjS.js`
- `ZaminexB/static/frontend/assets/RadarChart-CX-0tGB5.js`
- `ZaminexB/static/frontend/assets/SelectField-cdQk_pC4.js`
- `ZaminexB/static/frontend/assets/SettingsPage-B1KQyhTs.js`
- `ZaminexB/static/frontend/assets/StatusBadge-3ZraOc-1.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DNuCb7Tn.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BmHS-Ly4.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DPdCB0G4.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-kMf-eeh3.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Bka1qL8W.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DVvUAC20.js`
- `ZaminexB/static/frontend/assets/YAxis-DFUrA0A4.js`
- `ZaminexB/static/frontend/assets/archive-ChYnUxLf.js`
- `ZaminexB/static/frontend/assets/arrow-left-Dia452V_.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DXhewps6.js`
- `ZaminexB/static/frontend/assets/building-w1WPGZWY.js`
- `ZaminexB/static/frontend/assets/chevron-up-BcQKyZHV.js`
- `ZaminexB/static/frontend/assets/circle-alert-C9depgpL.js`
- `ZaminexB/static/frontend/assets/clock-3-BQeJrXIw.js`
- `ZaminexB/static/frontend/assets/clock-N-xBEYsP.js`
- `ZaminexB/static/frontend/assets/download-aj2IMCB3.js`
- `ZaminexB/static/frontend/assets/eye-chAZ-9nC.js`
- `ZaminexB/static/frontend/assets/funnel-JMtGIf0v.js`
- `ZaminexB/static/frontend/assets/grip-vertical-C-rKCu1B.js`
- `ZaminexB/static/frontend/assets/history-CKBBXlhs.js`
- `ZaminexB/static/frontend/assets/image-BsfVm1lq.js`
- `ZaminexB/static/frontend/assets/index-Dpoc2q4Q.js`
- `ZaminexB/static/frontend/assets/layers-DZyKbWNh.js`
- `ZaminexB/static/frontend/assets/leaflet-KDIduRxz.js`
- `ZaminexB/static/frontend/assets/list-BNkzre0n.js`
- `ZaminexB/static/frontend/assets/loader-circle-fEp30-Ol.js`
- `ZaminexB/static/frontend/assets/mail-BbSjqhx2.js`
- `ZaminexB/static/frontend/assets/main-CIvLiXmK.js`
- `ZaminexB/static/frontend/assets/message-square-Dfycv_A-.js`
- `ZaminexB/static/frontend/assets/pageQuery-NqvkA-P2.js`
- `ZaminexB/static/frontend/assets/pen-DBqQqU21.js`
- `ZaminexB/static/frontend/assets/phone-DKuy-Mvm.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CD4DFYQz.js`
- `ZaminexB/static/frontend/assets/ruler-rBiRbpoV.js`
- `ZaminexB/static/frontend/assets/search-B_ABxDAT.js`
- `ZaminexB/static/frontend/assets/send-Yc6OXeif.js`
- `ZaminexB/static/frontend/assets/smartphone-3M5bNRRC.js`
- `ZaminexB/static/frontend/assets/sparkles-lnp9KekZ.js`
- `ZaminexB/static/frontend/assets/tag-DAKS5Opa.js`
- `ZaminexB/static/frontend/assets/target-yYmHEy78.js`
- `ZaminexB/static/frontend/assets/trash-2-UJvcTZeF.js`
- `ZaminexB/static/frontend/assets/upload-9TEw9XyQ.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CHC9yzc2.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-3Shhb23s.js`
- `ZaminexB/static/frontend/assets/useRoles-Cg7MTFnM.js`
- `ZaminexB/static/frontend/assets/user-round-Myrqrau3.js`
- `ZaminexB/static/frontend/assets/x-DGcUX9cw.js`
