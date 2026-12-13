# خطای برجسته اقدام‌های معرفی/بازدید/مذاکره — ۳ نوامبر ۲۰۲۶

کاربر از تصویر خطای تداخل جلسه خواست خطاها در چشم باشند. متن ساده خطای ثبت در مؤلفه‌های جلسه مذاکره، بازدید و معرفی/پیگیری به ActionError مشترک تبدیل شد: کادر ضخیم قرمز، پس‌زمینه روشن/تیره مناسب، آیکون هشدار تزئینی، عنوان «ثبت انجام نشد»، متن ۱۶px با فاصله سطر خوانا و role=alert/aria-atomic. خطا خودکار محو نمی‌شود و داده فرم محفوظ است؛ تا ارسال بعدی/بستن فرم مطابق رفتار قبلی می‌ماند. در معرفی خطای مودال فقط داخل مودال نمایش داده می‌شود تا اعلان تکراری پشت آن نباشد؛ خطای اقدام مستقیم روی کارت می‌ماند. پاسخ یا منطق سرور عوض نشده است.

پرسش بعدی کاربر درباره ساعت تصویر: JalaliDateTimeInput مشترک بازدید، ارجاع، پیگیری و جلسه مذاکره است؛ کنترل ساعت native مرورگر و AM/PM تابع محیط آن است و پیش‌نمایش زیر آن ۲۴ساعته تهران است. همه تاریخ‌های محصول الزاماً از این مؤلفه استفاده نمی‌کنند؛ CreateFollowUp و TicketsPage ساعت native جدا هم دارند. این پرسش باعث تغییر تازه در ساعت نشد.

فایل‌ها:

- `ZaminexF/src/features/crm/components/ActionError.tsx` (جدید): نمایش مشترک برجسته و اعلان دسترس‌پذیر خطا.
- `ZaminexF/src/features/crm/components/DealMeetingActions.tsx`: جایگزینی متن ساده خطای جلسه با مؤلفه مشترک.
- `ZaminexF/src/features/crm/components/ViewingActions.tsx`: همان نمایش برای خطای اقدام بازدید.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: خطای اقدام معرفی/پیگیری و جلوگیری از نمایش هم‌زمان پشت مودال.
- `DESIGN.md`: قرارداد خطای ثبت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/prominent-action-errors-2026-11-03.fa.md`: همین گزارش.

۲۱ آزمون سه فایل جلسه/بازدید/جریان معرفی موفق؛ lint/build موفق (۱۰٫۶۹ ثانیه). آزمون تازه‌ای برای کلاس‌های سبک نوشته نشد. مرورگر و backend/کل فرانت اجرا نشدند. مدل/migration، داده اصلی، تنظیمات، وابستگی و backend تغییر نکردند. فرانت/build هم‌نسخه منتقل یا در مقصد ساخته شود. commit/push/استقرار خارجی انجام نشده؛ تغییرات قبلی مخزن به این نوبت نسبت داده نشده‌اند.

## خروجی ساخت نسبت به ابتدای نوبت

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-Dew3mYHj.js`
- `ZaminexB/static/frontend/assets/ActionMenu-Bc9VAv5K.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CExb8npP.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-C_EbjXSw.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-fkZNStG5.js`
- `ZaminexB/static/frontend/assets/App-DSGPuREL.js`
- `ZaminexB/static/frontend/assets/AreaChart-TYh8gUfA.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CrE2CljG.js`
- `ZaminexB/static/frontend/assets/Badge-CWQnGWYh.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CPGo-i6W.js`
- `ZaminexB/static/frontend/assets/CityCombobox-JEsOqKUS.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DqQ80grS.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BWN5lbvH.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Bsj6QhWc.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-D-kKj7IP.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-B5-diA5R.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-CoN8Saz6.js`
- `ZaminexB/static/frontend/assets/CrmPages-Bp8GEbEX.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DG1p0box.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DgtOTuD3.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-oJUnN8Gv.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BJDvm0-J.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C1Pc-o5u.js`
- `ZaminexB/static/frontend/assets/EmptyChart-DungEgq5.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-xUizDTpq.js`
- `ZaminexB/static/frontend/assets/Input-D_fpal0r.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CbGbtbmO.js`
- `ZaminexB/static/frontend/assets/KpiCard-BXW2G4U7.js`
- `ZaminexB/static/frontend/assets/LocationSelect-C7MT2Ajo.js`
- `ZaminexB/static/frontend/assets/LoginPage-CZ9rjYT-.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CD0PKQp7.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BVQxvCOm.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CnZsuLTp.js`
- `ZaminexB/static/frontend/assets/PageHeader-DmRNANyn.js`
- `ZaminexB/static/frontend/assets/Pagination-bUdtujB-.js`
- `ZaminexB/static/frontend/assets/PieChart-BPgUlkMB.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DK7ow-So.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CFM4cQ99.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BAC3eFBv.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DxiO00in.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CUhWF5jH.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-CLikQTp5.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-0AQ9CqGC.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Cv_g3fU1.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CslFqPv6.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BdqSmEgp.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Bl3ly3E_.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-B5lwVE0p.js`
- `ZaminexB/static/frontend/assets/RadarChart-ev8PDTsA.js`
- `ZaminexB/static/frontend/assets/SelectField-_ZvWL_Nw.js`
- `ZaminexB/static/frontend/assets/SettingsPage-vPpWKyKF.js`
- `ZaminexB/static/frontend/assets/StatusBadge-TChhXfg4.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Bp4rvBFO.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Bj4l-pRq.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CeXW4DkX.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-n_q_1hGJ.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-B3a6O6e8.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BZmolZ7e.js`
- `ZaminexB/static/frontend/assets/YAxis-DqRoh9pi.js`
- `ZaminexB/static/frontend/assets/archive-YkYQ2-a5.js`
- `ZaminexB/static/frontend/assets/arrow-left-BeY_zZ4g.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CijgPGaO.js`
- `ZaminexB/static/frontend/assets/building-CYlZxLzb.js`
- `ZaminexB/static/frontend/assets/chevron-up-CQ2CgNLJ.js`
- `ZaminexB/static/frontend/assets/circle-alert-BXMEjW3z.js`
- `ZaminexB/static/frontend/assets/clock-3-DulZvsd4.js`
- `ZaminexB/static/frontend/assets/clock-6Uj2MNJ5.js`
- `ZaminexB/static/frontend/assets/download-5SsT748L.js`
- `ZaminexB/static/frontend/assets/eye-11Z8NrLY.js`
- `ZaminexB/static/frontend/assets/funnel-D0eZnOMJ.js`
- `ZaminexB/static/frontend/assets/grip-vertical-C9jGpb8L.js`
- `ZaminexB/static/frontend/assets/history-4lNXyzHm.js`
- `ZaminexB/static/frontend/assets/image-DHF0rXRL.js`
- `ZaminexB/static/frontend/assets/layers-BlMSHxI2.js`
- `ZaminexB/static/frontend/assets/leaflet-2v_ZudSB.js`
- `ZaminexB/static/frontend/assets/list-xvU0twms.js`
- `ZaminexB/static/frontend/assets/loader-circle-uacvQHfG.js`
- `ZaminexB/static/frontend/assets/mail-BTODNwXk.js`
- `ZaminexB/static/frontend/assets/main-DBjAx3Ax.js`
- `ZaminexB/static/frontend/assets/main-u_CibhZH.css`
- `ZaminexB/static/frontend/assets/message-square-CXQyrHpX.js`
- `ZaminexB/static/frontend/assets/pageQuery-UxEMJVlD.js`
- `ZaminexB/static/frontend/assets/pen-1jgakzU_.js`
- `ZaminexB/static/frontend/assets/phone-CXyeAmev.js`
- `ZaminexB/static/frontend/assets/refresh-cw-Bb06NKta.js`
- `ZaminexB/static/frontend/assets/ruler-BhAdMQnM.js`
- `ZaminexB/static/frontend/assets/search-2GBbGV73.js`
- `ZaminexB/static/frontend/assets/send-BbyMAOF4.js`
- `ZaminexB/static/frontend/assets/smartphone-B-zkRtXi.js`
- `ZaminexB/static/frontend/assets/sparkles-ZyCpNM2h.js`
- `ZaminexB/static/frontend/assets/tag-0WiiiFHV.js`
- `ZaminexB/static/frontend/assets/target-CQlsyr4Z.js`
- `ZaminexB/static/frontend/assets/trash-2-DWvbmQbK.js`
- `ZaminexB/static/frontend/assets/upload-DcPTZkBd.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-B7KRG0nM.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DY35-hr1.js`
- `ZaminexB/static/frontend/assets/useRoles-BE7aSUg4.js`
- `ZaminexB/static/frontend/assets/user-round-NkxJOyLN.js`
- `ZaminexB/static/frontend/assets/x-CwZZ8Ky5.js`

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-Dot0KMeG.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CfwJ3t3Q.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DmBNSoHP.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Dg5JBCxO.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-wZCO5Z9d.js`
- `ZaminexB/static/frontend/assets/App-CjLZt4Vd.js`
- `ZaminexB/static/frontend/assets/AreaChart-Dy7BtJdi.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CPMX0JM-.js`
- `ZaminexB/static/frontend/assets/Badge-_Jjvl2a0.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-Bpyot2zi.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CkrY_b34.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BZKW6GCQ.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-B-R_oxyP.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-BPzwpnVs.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-mJc96Lh8.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DAHyKMzs.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BuKYcEKp.js`
- `ZaminexB/static/frontend/assets/CrmPages-0lbak0c1.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-D3_nrrx3.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DxKMQqhh.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-B3ZIx7oc.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-vxSWSZcs.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C0KCKC7R.js`
- `ZaminexB/static/frontend/assets/EmptyChart-VmODSjGO.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-_lPmALQ_.js`
- `ZaminexB/static/frontend/assets/Input-Bo1JrXS1.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-KHjIYEkv.js`
- `ZaminexB/static/frontend/assets/KpiCard-CTIgnJT3.js`
- `ZaminexB/static/frontend/assets/LocationSelect-pWC7276c.js`
- `ZaminexB/static/frontend/assets/LoginPage-0HLFxSo5.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CBUBJks2.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BMaCT_cn.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-D4tbV8KT.js`
- `ZaminexB/static/frontend/assets/PageHeader-7TSuavDw.js`
- `ZaminexB/static/frontend/assets/Pagination-DeO2_eR1.js`
- `ZaminexB/static/frontend/assets/PieChart-Bt9peC7C.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CR-giJSj.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-C7aMKEZt.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-ClE6xxRu.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DN0BExos.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CcFHBXo9.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-hZ3JvfNq.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-fE1fOhbg.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-97DOHBeZ.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-myW9APQ_.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BeGgysB5.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DfrZmqyq.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DFN6bE04.js`
- `ZaminexB/static/frontend/assets/RadarChart-DUtLHejl.js`
- `ZaminexB/static/frontend/assets/SelectField-ziGNGTYz.js`
- `ZaminexB/static/frontend/assets/SettingsPage-C35aE1Lw.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CSigLSrE.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BP9yJz2f.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BzoHRHtj.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-vwDXRL3P.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BrF1DAit.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Dtwxqy_F.js`
- `ZaminexB/static/frontend/assets/TicketsPage-Cb48yflm.js`
- `ZaminexB/static/frontend/assets/YAxis-CTU93wpE.js`
- `ZaminexB/static/frontend/assets/archive-CDtqzxqp.js`
- `ZaminexB/static/frontend/assets/arrow-left-mkxlm4iJ.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BqdZiSI3.js`
- `ZaminexB/static/frontend/assets/building-BxRadbrb.js`
- `ZaminexB/static/frontend/assets/chevron-up-ymzKqtLA.js`
- `ZaminexB/static/frontend/assets/circle-alert-D7eBSIQy.js`
- `ZaminexB/static/frontend/assets/clock-3-C4mwdVle.js`
- `ZaminexB/static/frontend/assets/clock-D8X2-yPU.js`
- `ZaminexB/static/frontend/assets/download-CDJqQ-LM.js`
- `ZaminexB/static/frontend/assets/eye-DDxTStXp.js`
- `ZaminexB/static/frontend/assets/funnel-3g7ahfeu.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CSWn03LB.js`
- `ZaminexB/static/frontend/assets/history-sVL-RRGL.js`
- `ZaminexB/static/frontend/assets/image-C5iwb_eY.js`
- `ZaminexB/static/frontend/assets/layers-FarYgiNx.js`
- `ZaminexB/static/frontend/assets/leaflet-C0070uoB.js`
- `ZaminexB/static/frontend/assets/list-CvFOMV9J.js`
- `ZaminexB/static/frontend/assets/loader-circle-v5ga_Sv6.js`
- `ZaminexB/static/frontend/assets/mail-D3_Wf0XN.js`
- `ZaminexB/static/frontend/assets/main-6AkQUvqL.js`
- `ZaminexB/static/frontend/assets/main-C9J02_R6.css`
- `ZaminexB/static/frontend/assets/message-square-COuyFsoF.js`
- `ZaminexB/static/frontend/assets/pageQuery-125OsaQL.js`
- `ZaminexB/static/frontend/assets/pen-ONDaCqzd.js`
- `ZaminexB/static/frontend/assets/phone-Ds6FXURo.js`
- `ZaminexB/static/frontend/assets/refresh-cw-OnGBt24R.js`
- `ZaminexB/static/frontend/assets/ruler-B8BCGsdu.js`
- `ZaminexB/static/frontend/assets/search-BTyIF37-.js`
- `ZaminexB/static/frontend/assets/send-twwztGnQ.js`
- `ZaminexB/static/frontend/assets/smartphone-CGmDslHr.js`
- `ZaminexB/static/frontend/assets/sparkles-Cc_dlKMg.js`
- `ZaminexB/static/frontend/assets/tag-6zPA-9Yg.js`
- `ZaminexB/static/frontend/assets/target-DX0o0939.js`
- `ZaminexB/static/frontend/assets/trash-2-B9MiKA2n.js`
- `ZaminexB/static/frontend/assets/upload-C9czQy-X.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BByF91qr.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BFz-USIx.js`
- `ZaminexB/static/frontend/assets/useRoles-B1EM8m_Z.js`
- `ZaminexB/static/frontend/assets/user-round-xbUCAlsj.js`
- `ZaminexB/static/frontend/assets/x-k9SS04XF.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

بررسی نهایی همین نوبت: check پس از ساخت بدون ایراد و diff-check سورس موفق.
