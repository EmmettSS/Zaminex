# پیمایش درخواست و اسکرول قالب — ۲ نوامبر ۲۰۲۶

خواسته‌ها: حذف فاصله پایین تصویر و بازشدن مرحله بعد از ثبت درخواست. علت قطعی پیمایش: App.navigate صفحه crm-inquiry-register را در فهرست صفحات دارای selectedCrmRecordId نداشت؛ آدرس تغییر می‌کرد اما شناسه داخل برنامه پاک می‌شد و فرم جدید می‌ماند. اکنون شناسه حفظ و پرونده واقعی دریافت می‌شود؛ درخواست تازه شناسه را پاک می‌کند. مسیر و مرحله از سرور و مجوزهای قبلی پیروی می‌کنند؛ مرحله نمایشی ساختگی اضافه نشده است.

برای فاصله پایین، قالب اصلی fixed inset-0 و ستون/محتوا min-h-0 شدند تا اسکرول بیرونی ساخته نشود و اسکرول محتوای طولانی داخل main باشد. علت دیداری تصویر با مرورگر اثبات نشده؛ طبق دستور کاربر مرورگر اجرا نشده و رفع قطعی ظاهر تصویر ادعا نمی‌شود. فضای خالی طبیعی در محتوای کوتاه همچنان ممکن است.

مسیرهای دقیق:

- `ZaminexF/src/app/App.tsx`: حفظ شناسه درخواست و محدودکردن قالب به viewport/اسکرول محتوا.
- `ZaminexF/src/app/inquiryNavigation.runtime.test.tsx`: تست تازه پیمایش داخلی پرونده ساخته‌شده و بازگشت به درخواست تازه.
- `ZaminexF/src/shared/lib/appRouting.test.ts`: پوشش آدرس دارای query شناسه؛ آزمون مسیر با pathname و search جدا مطابق API.
- `DESIGN.md`: ثبت قاعده پیمایش و اسکرول.
- `docs/inquiry-navigation-scroll-2026-11-02.fa.md`: این گزارش و فهرست دارایی‌ها.
- `docs/DEVELOPER-HANDOFF.fa.md`: ثبت تحویل.

آزمون تازه قبل از اصلاح با دریافت new به‌جای 512 شکست خورد؛ پس از اصلاح ۱۹ آزمون در چهار فایل پیمایش، دسترسی و ثبت اولیه موفق. ۷ آزمون قالب/دسترسی در بررسی اولیه نیز موفق بودند. lint و build نهایی و diff-check سورس موفق. کل فرانت، بک‌اند و مرورگر این نوبت اجرا نشدند. خطای میانی آزمون round-trip از دادن query داخل pathname بود؛ تست با URL.pathname و URL.search اصلاح و موفق شد، API تولید تغییر نکرد.

بک‌اند، داده کاربران، دیتابیس، migration، تنظیمات یا وابستگی تغییر نکردند. سورس و خروجی هم‌نسخه یا build در مقصد منتقل شوند؛ ساخت کل وضعیت موجود سورس را بسته‌بندی می‌کند. commit، push یا استقرار خارجی انجام نشد. تغییرات دیگر مخزن متعلق به این نوبت نیستند. سورس حذف نشده است.

## فهرست دقیق خروجی نهایی ساخت

ساخته‌شده (ساخت مجدد دارایی و manifest):

- `ZaminexB/static/frontend/assets/AIDescription-DIFhEsjq.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CQS3rQa2.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-FztBG26X.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CQ-qKWEo.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-BbJBJmLf.js`
- `ZaminexB/static/frontend/assets/App-ASZd9JyY.js`
- `ZaminexB/static/frontend/assets/AreaChart-DnxcBT40.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DjGQYXVZ.js`
- `ZaminexB/static/frontend/assets/Badge-CTeXOiv4.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CSDdH3xa.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DcfeHEaa.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-C0pYzOiv.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-C-zQj0N7.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CzvI1O7g.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-S1y7fdhJ.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CXRwkeKj.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BtZzylmF.js`
- `ZaminexB/static/frontend/assets/CrmPages-BmXnfQmI.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-aQ5W0pA_.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-D389h2jk.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CCo-5uU3.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BvdBqEul.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C_Ii9oFw.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BGedZs3W.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-NLM1U1cD.js`
- `ZaminexB/static/frontend/assets/Input-CHJAhoCu.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BakY-P48.js`
- `ZaminexB/static/frontend/assets/KpiCard-Rt4PAl5d.js`
- `ZaminexB/static/frontend/assets/LocationSelect-Cy2g7Ak3.js`
- `ZaminexB/static/frontend/assets/LoginPage-CuyzyVxe.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-C1l3xh45.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Cxp56qEP.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-hhYDM95l.js`
- `ZaminexB/static/frontend/assets/PageHeader-TSOfYSIy.js`
- `ZaminexB/static/frontend/assets/Pagination-CVraL8Qs.js`
- `ZaminexB/static/frontend/assets/PieChart-BycpxeEc.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-_nN-KRbK.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-MSZVS3ui.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-C4XBtHKa.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-PUqmqKuO.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-D77M-PhD.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CLyS_oiv.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-4qMnWbwA.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-B4h1BABA.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-D2x6DGhu.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-B1uENJp0.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CF1owbCP.js`
- `ZaminexB/static/frontend/assets/RadarChart-BGARkc9r.js`
- `ZaminexB/static/frontend/assets/SelectField-BYigfHYF.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Boa71Y7L.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BGWEZfut.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-D32DwUk4.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Qh9W3kst.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CMIvWAp0.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-D6Xpcn4m.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-C4T42nK5.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DeQCsoBv.js`
- `ZaminexB/static/frontend/assets/YAxis-CIZfAUJa.js`
- `ZaminexB/static/frontend/assets/archive-DKkaVXdk.js`
- `ZaminexB/static/frontend/assets/arrow-left-DORx3ZMO.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dom6WJRb.js`
- `ZaminexB/static/frontend/assets/building-9YfuBJni.js`
- `ZaminexB/static/frontend/assets/chevron-up-Dx1snT6n.js`
- `ZaminexB/static/frontend/assets/circle-alert-CdPo6EM6.js`
- `ZaminexB/static/frontend/assets/clock-3-D_u4Pq0v.js`
- `ZaminexB/static/frontend/assets/clock-DwitNucU.js`
- `ZaminexB/static/frontend/assets/download-D78ncWqV.js`
- `ZaminexB/static/frontend/assets/eye-DaS-2DXO.js`
- `ZaminexB/static/frontend/assets/funnel-BudGwkqa.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DeLB9lhh.js`
- `ZaminexB/static/frontend/assets/history-B52ep_U6.js`
- `ZaminexB/static/frontend/assets/image-C_xe947i.js`
- `ZaminexB/static/frontend/assets/index-BbwJvtcm.js`
- `ZaminexB/static/frontend/assets/layers-D2pjOBXW.js`
- `ZaminexB/static/frontend/assets/leaflet-DGDTRerU.js`
- `ZaminexB/static/frontend/assets/list-zGHchJRp.js`
- `ZaminexB/static/frontend/assets/loader-circle-BpEj30uV.js`
- `ZaminexB/static/frontend/assets/mail-I5nY23by.js`
- `ZaminexB/static/frontend/assets/main-3UuekV2w.css`
- `ZaminexB/static/frontend/assets/main-Vvc-IJ9g.js`
- `ZaminexB/static/frontend/assets/message-square-C9UWJh1-.js`
- `ZaminexB/static/frontend/assets/pageQuery-Ck7o-l9N.js`
- `ZaminexB/static/frontend/assets/pen-NPZVkxkF.js`
- `ZaminexB/static/frontend/assets/phone-DMX9DsWu.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DWX3NXM-.js`
- `ZaminexB/static/frontend/assets/ruler-C51TRAu8.js`
- `ZaminexB/static/frontend/assets/search-Ds-CL3Ar.js`
- `ZaminexB/static/frontend/assets/send-BFWfj7Q1.js`
- `ZaminexB/static/frontend/assets/smartphone-BCQqR1b3.js`
- `ZaminexB/static/frontend/assets/sparkles-CYX778Y8.js`
- `ZaminexB/static/frontend/assets/tag-DZW0-96S.js`
- `ZaminexB/static/frontend/assets/target-BWGeAttw.js`
- `ZaminexB/static/frontend/assets/trash-2-Defzlbt9.js`
- `ZaminexB/static/frontend/assets/upload-BO5ESB9g.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BuM6kHua.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CUDf5V6J.js`
- `ZaminexB/static/frontend/assets/useRoles-Ctv97iHe.js`
- `ZaminexB/static/frontend/assets/user-round-B-Raj26b.js`
- `ZaminexB/static/frontend/assets/x-CmIwKU5i.js`

ویرایش‌شده (ساخت مجدد دارایی و manifest):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (ساخت مجدد دارایی و manifest):

- `ZaminexB/static/frontend/assets/AIDescription-B4J7doEh.js`
- `ZaminexB/static/frontend/assets/ActionMenu-B8YXXEST.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-D-qzWsA0.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DtyD0l7a.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-C_pu7fYb.js`
- `ZaminexB/static/frontend/assets/App-3xHotKoc.js`
- `ZaminexB/static/frontend/assets/AreaChart-CnUX657N.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CYqfSfLf.js`
- `ZaminexB/static/frontend/assets/Badge-CsO1vP37.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BQ-AKyXx.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DT5ryLw7.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-azRMWEpT.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-D2roPHmX.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-0mWnpMq9.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BymdVOP2.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CSGyHG4v.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-_Ns5PlMt.js`
- `ZaminexB/static/frontend/assets/CrmPages-B35R17Bt.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-ClKuns7-.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-cLuLLIpH.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-DWxsfzDq.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-Bq5uoOtS.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BIEjRbkR.js`
- `ZaminexB/static/frontend/assets/EmptyChart-C_CejKuI.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-C1R6yDOO.js`
- `ZaminexB/static/frontend/assets/Input-BLinLTqY.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CaHhqtQy.js`
- `ZaminexB/static/frontend/assets/KpiCard-B-urlG3s.js`
- `ZaminexB/static/frontend/assets/LocationSelect-CVQNaa_P.js`
- `ZaminexB/static/frontend/assets/LoginPage-C2843HnX.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CSzE9V0u.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-DTv8tMZK.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-D740O26f.js`
- `ZaminexB/static/frontend/assets/PageHeader-BsnGGB1S.js`
- `ZaminexB/static/frontend/assets/Pagination-vNqPAPhg.js`
- `ZaminexB/static/frontend/assets/PieChart-BiiQD84F.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CHnjthXu.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CXyL5NCM.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-0d0Mk48p.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BB-hmqhH.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BoIEJhBU.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CgqhoZV8.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Djr8WRV9.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-auz95iAr.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-yBSWt8sl.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BIns6bv2.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CPv0WwKw.js`
- `ZaminexB/static/frontend/assets/RadarChart-CDGJt2Tv.js`
- `ZaminexB/static/frontend/assets/SelectField-jsitjOQe.js`
- `ZaminexB/static/frontend/assets/SettingsPage-pFo-vej9.js`
- `ZaminexB/static/frontend/assets/StatusBadge-g2UFeRrh.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DYjOs7X7.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BB2y0lsE.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-sN4FoO7o.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DuO5hHGj.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-B4xlJ9hk.js`
- `ZaminexB/static/frontend/assets/TicketsPage-EYWXPbCP.js`
- `ZaminexB/static/frontend/assets/YAxis-CqusIyQN.js`
- `ZaminexB/static/frontend/assets/archive-VlHBnd9-.js`
- `ZaminexB/static/frontend/assets/arrow-left-CVx51O5t.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-eZ2SsYa_.js`
- `ZaminexB/static/frontend/assets/building-D4mRqeyh.js`
- `ZaminexB/static/frontend/assets/chevron-up-Dtm5VTqR.js`
- `ZaminexB/static/frontend/assets/circle-alert-Ele_iAQo.js`
- `ZaminexB/static/frontend/assets/clock-3-B8a0aoi9.js`
- `ZaminexB/static/frontend/assets/clock-C5qKNUbJ.js`
- `ZaminexB/static/frontend/assets/download-a6IXOxSs.js`
- `ZaminexB/static/frontend/assets/eye-3nxsyOWP.js`
- `ZaminexB/static/frontend/assets/funnel-C6kMP-wl.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DJTSHnkx.js`
- `ZaminexB/static/frontend/assets/history-DvpnM6tO.js`
- `ZaminexB/static/frontend/assets/image-Dq91xVgo.js`
- `ZaminexB/static/frontend/assets/index-CI6cEhf6.js`
- `ZaminexB/static/frontend/assets/layers-5Jy43xaS.js`
- `ZaminexB/static/frontend/assets/leaflet-DBos86X8.js`
- `ZaminexB/static/frontend/assets/list-0YBIlKHm.js`
- `ZaminexB/static/frontend/assets/loader-circle-B5FrNmDc.js`
- `ZaminexB/static/frontend/assets/mail-DCIfGz1N.js`
- `ZaminexB/static/frontend/assets/main-CujTj81T.css`
- `ZaminexB/static/frontend/assets/main-Q0Uz7-Sf.js`
- `ZaminexB/static/frontend/assets/message-square-BtoEhZtG.js`
- `ZaminexB/static/frontend/assets/pageQuery-CXNrsRY5.js`
- `ZaminexB/static/frontend/assets/pen-Bl9cFURK.js`
- `ZaminexB/static/frontend/assets/phone-CM34xc0W.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BQQLfvT5.js`
- `ZaminexB/static/frontend/assets/ruler-C5CD8hOU.js`
- `ZaminexB/static/frontend/assets/search-D4wGDaJA.js`
- `ZaminexB/static/frontend/assets/send-Dkz2gPru.js`
- `ZaminexB/static/frontend/assets/smartphone-B2-cMKPY.js`
- `ZaminexB/static/frontend/assets/sparkles-CoKFGSqC.js`
- `ZaminexB/static/frontend/assets/tag-CtbTtm7W.js`
- `ZaminexB/static/frontend/assets/target-BdXAeqZU.js`
- `ZaminexB/static/frontend/assets/trash-2-B1ipkWQY.js`
- `ZaminexB/static/frontend/assets/upload-piTmIfTd.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CI4jg9D9.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-D5qKXdj4.js`
- `ZaminexB/static/frontend/assets/useRoles-DJkb7nPw.js`
- `ZaminexB/static/frontend/assets/user-round-kFI13JEF.js`
- `ZaminexB/static/frontend/assets/x-bau34NnH.js`
