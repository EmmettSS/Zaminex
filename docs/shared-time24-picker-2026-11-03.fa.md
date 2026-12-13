# انتخابگر ساعت ۲۴ساعته مشترک — ۳ نوامبر ۲۰۲۶

کاربر ورودی ساعت native با AM/PM را گیج‌کننده دانست و کامپوننت مشخص ۲۴ساعته خواست. ورودی input type=time از سورس محصول حذف و Time24Input مشترک جایگزین شد: قاب هماهنگ با پنل/پوسته، آیکون ساعت، دو انتخابگر مستقل ساعت ۰۰..۲۳ و دقیقه ۰۰..۵۹ با عدد دو رقمی، برچسب فارسی و توضیح «۲۴ ساعته». جهت قاب ltr است تا HH:mm در RTL جابه‌جا نشود؛ متن‌های فارسی برچسب حفظ‌اند. select بومی با صفحه‌کلید کار می‌کند و نمایش AM/PM ندارد. هر دقیقه قابل انتخاب است و زمان فعلی به مضرب پنج گرد نمی‌شود.

مقدار خروجی همان رشته HH:mm است؛ در انتخاب از مقدار خالی، انتخاب ساعت، دقیقه را صریحاً روی ۰۰ قرار می‌دهد و انتخاب دقیقه، ساعت را روی ۰۰؛ هر دو در خود کنترل دیده می‌شوند. گزینه خالی، required و disabled واقعی دارند. در JalaliDateTimeInput تاریخ/ساعت با تبدیل موجود تهران به ISO UTC ارسال می‌شوند و پیش‌نمایش ۲۴ساعته قبلی و حفظ ویرایش ناقص/تغییر رکورد خارجی باقی است. در CreateFollowUp و TicketsPage نیز ورودی جداگانه ساعت به همین مؤلفه وصل شد. جست‌وجوی سورس TSX محصول input type=time دیگری پیدا نکرد؛ اشاره داخل آزمون صرفاً بررسی نبودن آن است. ساعت‌های تاریخ‌نما یا بخش‌های دیگر لزوماً ساعت انتخابگر نیستند.

AM/PM قالب نمایش قبلی مرورگر بود و ذخیره سمت سرور قالب نمایشی AM/PM ندارد؛ backend و قرارداد UTC دست‌نخورده‌اند. زمان‌های کاربران اصلاح/بازنویسی نشدند. ۱۲ در این کنترل ظهر است و ۰۰ نیمه‌شب؛ نیازی به انتخاب AM/PM نیست.

## فایل‌ها و دلیل

- `ZaminexF/src/shared/components/ui/Time24Input.tsx` (جدید): مؤلفه مشترک ساعت/دقیقه ۲۴ساعته با ظاهر/برچسب/حالت‌های خالی و disabled.
- `ZaminexF/src/shared/components/ui/JalaliDateTimeInput.tsx`: جایگزینی ساعت native با مؤلفه جدید و عرض مناسب ۱۲rem؛ انعطاف سطر تاریخ حفظ شد.
- `ZaminexF/src/features/followups/components/CreateFollowUp.tsx`: جایگزینی ساعت جدا پیگیری، حفظ نیاز به زمان و تبدیل تهران.
- `ZaminexF/src/features/tickets/pages/TicketsPage.tsx`: جایگزینی ساعت مهلت پاسخ سفارشی، حفظ اختیاری‌بودن آن.
- `ZaminexF/src/shared/components/ui/Time24Input.runtime.test.tsx` (جدید): ساعت/دقیقه کامل، نیمه‌شب/ظهر/۲۳:۵۹ و خالی required بدون input native time.
- `ZaminexF/src/shared/components/ui/JalaliDateTimeInput.runtime.test.tsx`: تعامل با ساعت/دقیقه جدید با همان قرارداد regression ویرایش و تغییر خارجی.
- `ZaminexF/src/features/crm/dateConsistency.runtime.test.tsx`: انتخاب ساعت جدید و حفظ اثبات عدم ارسال پیگیری با ساعت خالی و ISO صحیح ۰۹:۰۰ تهران.
- `DESIGN.md`: قرارداد انتخابگر ۲۴ساعته.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/shared-time24-picker-2026-11-03.fa.md`: همین گزارش.

## بررسی و انتقال

۷ آزمون سه فایل هدفمند موفق؛ lint/build نهایی موفق (۱۶٫۰۵ ثانیه) و diff-check سورس موفق. مجموعه کامل فرانت و check پس از ساخت اجرا شدند؛ نتیجه نهایی در پایین ثبت می‌شود. مرورگر طبق دستور کاربر و تست بک‌اند اجرا نشدند؛ تأیید ظاهری مرورگر ادعا نمی‌شود. backend، مدل/migration، داده اصلی، تنظیمات و وابستگی تغییر نکردند؛ کتابخانه تازه اضافه نشد. فرانت و build هم‌نسخه منتقل یا در مقصد ساخته شود. commit/push/استقرار خارجی انجام نشده؛ تغییرات قبلی مخزن به این نوبت نسبت داده نشده‌اند.

نتیجه نهایی: اجرای کامل فرانت ۶۰۶ آزمون موفق و یک شکست مربوط به رنگ علامت الزامی در پوسته تیره داشت؛ با افزودن رنگ dark متناظر اصلاح شد. پس از اصلاح، ۲۰ آزمون چهار فایل شامل تمام themeSurfaces و انتخابگر/رفت‌وبرگشت تاریخ و پیگیری موفق شدند؛ کل مجموعه پس از این تغییر صرفاً رنگی تکرار نشد. lint/build نهایی ۹٫۸۱ ثانیه و diff-check موفق؛ نتیجه check پس از ساخت پایین ثبت می‌شود. هیچ assertion یا تستی حذف/تضعیف نشد.

## خروجی ساخت نسبت به ابتدای نوبت

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-OnA-4ePP.js`
- `ZaminexB/static/frontend/assets/ActionMenu-DsQHPv-u.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Bqha8O_U.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard--1RBf0PX.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-3tRVi9cU.js`
- `ZaminexB/static/frontend/assets/App-Npp2V-Wa.js`
- `ZaminexB/static/frontend/assets/AreaChart-DsSWlMZI.js`
- `ZaminexB/static/frontend/assets/AttributesPage-oAlCGhwP.js`
- `ZaminexB/static/frontend/assets/Badge-BbRRz345.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CSwqVUwx.js`
- `ZaminexB/static/frontend/assets/CityCombobox-Bm49ApJp.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-D76uQPzA.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CgeDoAUb.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DlnJ6MbK.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CWQ4hrui.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-D7aLjDY7.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DmGvSWxe.js`
- `ZaminexB/static/frontend/assets/CrmPages-BAZ7jkRD.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CrjQLg7r.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CNTiprxZ.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BpJo_VF4.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DCcFnRzP.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DXxkxbIX.js`
- `ZaminexB/static/frontend/assets/EmptyChart-D97kpl4x.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-Dhs67n3P.js`
- `ZaminexB/static/frontend/assets/Input-oncNdcwj.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-1VVLnUNO.js`
- `ZaminexB/static/frontend/assets/KpiCard-BsnXdHw_.js`
- `ZaminexB/static/frontend/assets/LocationSelect-587aVj_t.js`
- `ZaminexB/static/frontend/assets/LoginPage-M9Rt8KwY.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-D1eeNVad.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BTVTxNcA.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-B9SzVFAT.js`
- `ZaminexB/static/frontend/assets/PageHeader-BYqZNSa2.js`
- `ZaminexB/static/frontend/assets/Pagination-BXJTJCeD.js`
- `ZaminexB/static/frontend/assets/PieChart-DC9xDBHW.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-C_5CNQRJ.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DTXHQFwp.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Dq1wy-X2.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BgpgQ6Ov.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CRAv7NR_.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-CKRR7b1r.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-DvHJsnto.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Ce1MDnww.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CF047yAq.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-ugUmidMV.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-jzNaZOuZ.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-S0892Q6_.js`
- `ZaminexB/static/frontend/assets/RadarChart-CJzIHMl5.js`
- `ZaminexB/static/frontend/assets/SelectField-zyTsyKzv.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CxoUvcfN.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Cps--s3b.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-TLZUAID6.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DvQTUFQ-.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CnOdBkye.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-D_V-mfSq.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BZ2sOVWk.js`
- `ZaminexB/static/frontend/assets/TicketsPage-C9mte4J4.js`
- `ZaminexB/static/frontend/assets/Time24Input-BMmmULPL.js`
- `ZaminexB/static/frontend/assets/YAxis-CUx3Jr4F.js`
- `ZaminexB/static/frontend/assets/archive-DFJjEOBf.js`
- `ZaminexB/static/frontend/assets/arrow-left-f0pgCfiJ.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dp_JpGV2.js`
- `ZaminexB/static/frontend/assets/building-OiOnSG2d.js`
- `ZaminexB/static/frontend/assets/chevron-up-Be9sZbuc.js`
- `ZaminexB/static/frontend/assets/circle-alert-BqeAsdmW.js`
- `ZaminexB/static/frontend/assets/clock-3-iVgcgQtX.js`
- `ZaminexB/static/frontend/assets/clock-nX7q2MSR.js`
- `ZaminexB/static/frontend/assets/download-DnXm979m.js`
- `ZaminexB/static/frontend/assets/eye-NEBn1uTl.js`
- `ZaminexB/static/frontend/assets/funnel-9-JDQgeQ.js`
- `ZaminexB/static/frontend/assets/grip-vertical-C684hI-S.js`
- `ZaminexB/static/frontend/assets/history-CdYuOMLN.js`
- `ZaminexB/static/frontend/assets/image-ljtHLM9T.js`
- `ZaminexB/static/frontend/assets/layers-BzjynkeS.js`
- `ZaminexB/static/frontend/assets/leaflet-B4b7ed62.js`
- `ZaminexB/static/frontend/assets/list-395zU70i.js`
- `ZaminexB/static/frontend/assets/loader-circle-BOMOx1rA.js`
- `ZaminexB/static/frontend/assets/mail-DnJ1lGtJ.js`
- `ZaminexB/static/frontend/assets/main-D43a1U2R.js`
- `ZaminexB/static/frontend/assets/main-DxFnreUq.css`
- `ZaminexB/static/frontend/assets/message-square-BdHJyNkq.js`
- `ZaminexB/static/frontend/assets/pageQuery-DZxPYtrx.js`
- `ZaminexB/static/frontend/assets/pen-B6iSj79t.js`
- `ZaminexB/static/frontend/assets/phone-BbDwcmoh.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BD32AlKI.js`
- `ZaminexB/static/frontend/assets/ruler-D2C17Uyv.js`
- `ZaminexB/static/frontend/assets/search-DstJErJq.js`
- `ZaminexB/static/frontend/assets/send-Dv0_2b0E.js`
- `ZaminexB/static/frontend/assets/smartphone-ViAQFhzA.js`
- `ZaminexB/static/frontend/assets/sparkles-hbxKT6rL.js`
- `ZaminexB/static/frontend/assets/tag-Hb4gZd4G.js`
- `ZaminexB/static/frontend/assets/target-CRnTFRQ_.js`
- `ZaminexB/static/frontend/assets/trash-2-DgGliPdh.js`
- `ZaminexB/static/frontend/assets/upload-3ioGMgsp.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-fSC3u2Fg.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-OkxdhLkX.js`
- `ZaminexB/static/frontend/assets/useRoles-CdVT7OUc.js`
- `ZaminexB/static/frontend/assets/user-round-ioBH7jC-.js`
- `ZaminexB/static/frontend/assets/x-DKocRXvc.js`

حذف:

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

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

check نهایی پس از آخرین build بدون ایراد بود.
