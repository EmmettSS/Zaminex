# هم‌ترازی کارت معرفی و تأکید وضعیت بازدید — ۳ نوامبر ۲۰۲۶

کاربر از تصویر معرفی‌ها هم‌سطح‌شدن کارت/دکمه‌ها و برجسته‌کردن متن بازدید با آیکون چشم خواست. کارت مشترک اکنون flex ستونی با ارتفاع پر، قاب عکس ۴:۳ قبلی، حداقل دو سطر برای عنوان و بدنه/پایین‌کارت قابل رشد است؛ بلوک اقدام معرفی به انتهای کارت تکیه می‌کند. در یک ردیف، وجود زمان بازدید در یک کارت، ردیف دکمه‌ها را بالاتر از کارت کناری نمی‌برد. دکمه جزئیات عرض ذاتی خود را حفظ می‌کند؛ متن بلند حذف یا بریده نشده است و در صورت شکست ردیف دکمه‌ها محتوا قابل رشد باقی است.

وضعیت بازدیدِ هر معرفی با مؤلفه مشترک ViewingSummary در جزئیات و ویزارد، کادر آبی، چشم ۲۰px، وضعیت درشت و زمان تهران در سطر جدا دارد. لغوشده خنثی، نتیجه مثبت/منفی صریح و وضعیت بدون نتیجه «در انتظار بازدید» است. دکمه ثبت بازدید/بازدید ثبت شده نیز چشم تزئینی دارد؛ متن دسترس‌پذیر و شروط مجوز/disabled تغییر نکردند. این نوبت وضعیت، ساعت یا مجوز جدیدی ایجاد نمی‌کند.

## فایل‌های سورس/مستندات و دلیل

- `ZaminexF/src/features/crm/components/PropertyFileActivityCard.tsx`: ساختار ستونی و هم‌ارتفاع و فضای عنوان/بدنه/دکمه جزئیات.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: تکیه ردیف اقدام به انتهای کارت و آیکون چشم دکمه بازدید.
- `ZaminexF/src/features/crm/components/ViewingSummary.tsx` (جدید): نمایش وضعیت/زمان واقعی بازدید با تأکید بصری مشترک.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: جایگزینی خط کوچک قبلی با خلاصه برجسته بازدید.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: نمایش همان خلاصه در معرفی‌های ویزارد.
- `DESIGN.md`: قرارداد هم‌ترازی و تأکید وضعیت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/introduction-card-alignment-viewing-emphasis-2026-11-03.fa.md`: همین گزارش.

۲۲ آزمون سه فایل مرتبط با کارت/جریان معرفی/اقدام بازدید موفق. آزمون تازه‌ای برای کلاس‌های ظاهری ساخته نشد. مرورگر طبق دستور کاربر و تست بک‌اند/کل فرانت اجرا نشدند؛ تأیید دیداری مرورگر ادعا نمی‌شود. بک‌اند، مدل/migration، داده اصلی، تنظیمات و وابستگی تغییر نکردند. سورس فرانت و build هم‌نسخه منتقل یا در مقصد ساخته شود. commit/push/استقرار خارجی انجام نشده؛ تغییرات قبلی مخزن به این نوبت نسبت داده نشده‌اند. نتیجه build/check نهایی و فهرست دقیق دارایی‌ها در ادامه ثبت می‌شود.


نتیجه نهایی: lint/build نهایی موفق؛ check پس از ساخت بدون ایراد و diff-check موفق.

## خروجی ساخت نسبت به ابتدای نوبت

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-CJKtW6RJ.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CvCApsUh.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DZU9hX8R.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CNVV3N-5.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-E8tSxz2R.js`
- `ZaminexB/static/frontend/assets/App-CUqCBpgU.js`
- `ZaminexB/static/frontend/assets/AreaChart-DmxoFmy-.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BbPI4y_n.js`
- `ZaminexB/static/frontend/assets/Badge-BFm6Ha3P.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-9EubwGiV.js`
- `ZaminexB/static/frontend/assets/CityCombobox-wCLC6tVS.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BD5bEAoK.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BvZH-8uT.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CJ5rzLUL.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DGxW4QGJ.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-my8jzHHk.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-92jEMD2R.js`
- `ZaminexB/static/frontend/assets/CrmPages-4S2dXleb.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-BEhm2jtP.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-5Tpeo8-y.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-Bd5EGXKq.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DyfLRzTd.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BYZonL48.js`
- `ZaminexB/static/frontend/assets/EmptyChart-C76O5Q-i.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DJtzomr7.js`
- `ZaminexB/static/frontend/assets/Input-DIcFsvrF.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-1iMzdJCq.js`
- `ZaminexB/static/frontend/assets/KpiCard-BWvDDiKN.js`
- `ZaminexB/static/frontend/assets/LocationSelect-BhFH7nDn.js`
- `ZaminexB/static/frontend/assets/LoginPage-DZ5sD5Y6.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Dn8rC3J4.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-CJp9HfOO.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-C16fBRBq.js`
- `ZaminexB/static/frontend/assets/PageHeader-1mXogLW1.js`
- `ZaminexB/static/frontend/assets/Pagination-DxpAa2Bv.js`
- `ZaminexB/static/frontend/assets/PieChart-Pt_kWf6l.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DieWMtpn.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DG1urE7S.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DFFxnr_V.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CUGLNjm0.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CNVTYz4q.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-CGvF1_x-.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BNcxTbq4.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CQDjdItK.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DbMtkbN7.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-9By8K6KX.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-nyE736VD.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-B1DSpDay.js`
- `ZaminexB/static/frontend/assets/RadarChart-Cu0ucqlq.js`
- `ZaminexB/static/frontend/assets/SelectField-G3fx8VH1.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Cngzfk53.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CQYpUfjA.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BNP3vDHS.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BgcNfTT3.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-B9RLg2yE.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BVAfRLZk.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CPR6U91U.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CoeVD-KX.js`
- `ZaminexB/static/frontend/assets/YAxis-CN4AlNih.js`
- `ZaminexB/static/frontend/assets/archive-DlMxzOND.js`
- `ZaminexB/static/frontend/assets/arrow-left-DHKV6tfA.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-lND1fgag.js`
- `ZaminexB/static/frontend/assets/building-DNCLbhDf.js`
- `ZaminexB/static/frontend/assets/chevron-up-BMtQx9-o.js`
- `ZaminexB/static/frontend/assets/circle-alert-vZRxVCi8.js`
- `ZaminexB/static/frontend/assets/clock-3-D8lxN-e5.js`
- `ZaminexB/static/frontend/assets/clock-DwaXgWgT.js`
- `ZaminexB/static/frontend/assets/download-DlL8e3oc.js`
- `ZaminexB/static/frontend/assets/eye-fMrFMG8b.js`
- `ZaminexB/static/frontend/assets/funnel-DhUxMeOI.js`
- `ZaminexB/static/frontend/assets/grip-vertical-B86BYJ6E.js`
- `ZaminexB/static/frontend/assets/history-CWUlODLE.js`
- `ZaminexB/static/frontend/assets/image-CxVI8CJ4.js`
- `ZaminexB/static/frontend/assets/layers-2P9_WZZb.js`
- `ZaminexB/static/frontend/assets/leaflet-B03uZdvh.js`
- `ZaminexB/static/frontend/assets/list-DWO4dqHk.js`
- `ZaminexB/static/frontend/assets/loader-circle-CIjWqwgY.js`
- `ZaminexB/static/frontend/assets/mail-DbFDyvAd.js`
- `ZaminexB/static/frontend/assets/main-C9J02_R6.css`
- `ZaminexB/static/frontend/assets/main-x_ggCYQI.js`
- `ZaminexB/static/frontend/assets/message-square-CVgC-SOc.js`
- `ZaminexB/static/frontend/assets/pageQuery-BFpCxk2I.js`
- `ZaminexB/static/frontend/assets/pen-B31-DBGZ.js`
- `ZaminexB/static/frontend/assets/phone-DGNohOBi.js`
- `ZaminexB/static/frontend/assets/refresh-cw-dXmSBhcy.js`
- `ZaminexB/static/frontend/assets/ruler-D5hSdzUO.js`
- `ZaminexB/static/frontend/assets/search-CfzmvxOW.js`
- `ZaminexB/static/frontend/assets/send-CPmnOJYP.js`
- `ZaminexB/static/frontend/assets/smartphone-EMqH0Vsl.js`
- `ZaminexB/static/frontend/assets/sparkles-CJ1zrddW.js`
- `ZaminexB/static/frontend/assets/tag-CXb_3L8F.js`
- `ZaminexB/static/frontend/assets/target-Cw7jDOE6.js`
- `ZaminexB/static/frontend/assets/trash-2-Cwo2TyD8.js`
- `ZaminexB/static/frontend/assets/upload-CEmyCEXw.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-8qivKXV0.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DxU7ePaW.js`
- `ZaminexB/static/frontend/assets/useRoles-D8c6lZjF.js`
- `ZaminexB/static/frontend/assets/user-round-0dRaXSbv.js`
- `ZaminexB/static/frontend/assets/x-eRQl_hiQ.js`

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-D1yAKvZg.js`
- `ZaminexB/static/frontend/assets/ActionMenu-D0RRKkKf.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DtMIyBKZ.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DbYY0Oxu.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B_mjhWqk.js`
- `ZaminexB/static/frontend/assets/App-DQgPf8-x.js`
- `ZaminexB/static/frontend/assets/AreaChart-BmKqY-_K.js`
- `ZaminexB/static/frontend/assets/AttributesPage-Cyog2vFP.js`
- `ZaminexB/static/frontend/assets/Badge-4E2YBROY.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-D1q-qzRv.js`
- `ZaminexB/static/frontend/assets/CityCombobox-C1OOF6DJ.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-CbY8Nght.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Bi4cJy1X.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CpS547zK.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DHEN_dKq.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-D4GsWqQh.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DhG7uZ8x.js`
- `ZaminexB/static/frontend/assets/CrmPages-DprW5W9G.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CqOS2Fwb.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-Bs2xajWd.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-D3isonpD.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-Dzn5LGE8.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CwrO0Ote.js`
- `ZaminexB/static/frontend/assets/EmptyChart-ur8LGDGe.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-B56FdbSf.js`
- `ZaminexB/static/frontend/assets/Input-BkRJullO.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CTr4JjgD.js`
- `ZaminexB/static/frontend/assets/KpiCard-BU0Wetd4.js`
- `ZaminexB/static/frontend/assets/LocationSelect-_qxHqRcI.js`
- `ZaminexB/static/frontend/assets/LoginPage-B6B7GuAE.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CJy_w5iW.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-75dxw-EJ.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BlYU3mTX.js`
- `ZaminexB/static/frontend/assets/PageHeader-BIrAqUKb.js`
- `ZaminexB/static/frontend/assets/Pagination-m1rmt4bD.js`
- `ZaminexB/static/frontend/assets/PieChart-bQliClqr.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-hSk-eJL6.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D4PAC578.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-1BwlKSHr.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CMlgOWHT.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-aHb6ELlo.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-BORBTpCL.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CO4zQEGi.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-B6KmQ8jk.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DqbXmwie.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-UyjSSa7R.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CXw8ogjn.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-C2b_PtP3.js`
- `ZaminexB/static/frontend/assets/RadarChart-D1vw6ByA.js`
- `ZaminexB/static/frontend/assets/SelectField-Buf8nBWM.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CkdREnQb.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CHY9PVo5.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Cop1r3dh.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Cjb3O9ib.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BpVDXNNo.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-B0yG0hO7.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-C7XAouw1.js`
- `ZaminexB/static/frontend/assets/TicketsPage-7I4zat_2.js`
- `ZaminexB/static/frontend/assets/YAxis-B6hoSK3G.js`
- `ZaminexB/static/frontend/assets/archive-BS-oWmHi.js`
- `ZaminexB/static/frontend/assets/arrow-left-B8NDk6Gm.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-LQzMKMNJ.js`
- `ZaminexB/static/frontend/assets/building-C9HrZpA_.js`
- `ZaminexB/static/frontend/assets/chevron-up-CGxr4MKa.js`
- `ZaminexB/static/frontend/assets/circle-alert-CJyKJriw.js`
- `ZaminexB/static/frontend/assets/clock-3-BTkyng35.js`
- `ZaminexB/static/frontend/assets/clock-CeR8VFXp.js`
- `ZaminexB/static/frontend/assets/download-PvPyQS2M.js`
- `ZaminexB/static/frontend/assets/eye-DW34ZfSj.js`
- `ZaminexB/static/frontend/assets/funnel-2G3Qx927.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DRHJAw8r.js`
- `ZaminexB/static/frontend/assets/history-BA387VMa.js`
- `ZaminexB/static/frontend/assets/image-CZuU1btr.js`
- `ZaminexB/static/frontend/assets/layers-BNQaXgaB.js`
- `ZaminexB/static/frontend/assets/leaflet-c43zzKlf.js`
- `ZaminexB/static/frontend/assets/list-CPKRftyI.js`
- `ZaminexB/static/frontend/assets/loader-circle-Bo7btE4Q.js`
- `ZaminexB/static/frontend/assets/mail-C7g9ccLX.js`
- `ZaminexB/static/frontend/assets/main-D_kUZJ8F.css`
- `ZaminexB/static/frontend/assets/main-MS-3wL3s.js`
- `ZaminexB/static/frontend/assets/message-square-Cj8-iuQZ.js`
- `ZaminexB/static/frontend/assets/pageQuery-NCo44Zqu.js`
- `ZaminexB/static/frontend/assets/pen-CIecHkZV.js`
- `ZaminexB/static/frontend/assets/phone-ByZfB9yF.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CXg8z05n.js`
- `ZaminexB/static/frontend/assets/ruler-2u8PC6gM.js`
- `ZaminexB/static/frontend/assets/search-CK8d5Qdj.js`
- `ZaminexB/static/frontend/assets/send-Bd9LnVQq.js`
- `ZaminexB/static/frontend/assets/smartphone-De0LWZ3R.js`
- `ZaminexB/static/frontend/assets/sparkles-nviHQUYM.js`
- `ZaminexB/static/frontend/assets/tag-CIyWgvaM.js`
- `ZaminexB/static/frontend/assets/target-Cx3XpWE5.js`
- `ZaminexB/static/frontend/assets/trash-2-CwjpcQQf.js`
- `ZaminexB/static/frontend/assets/upload-BYjig_Zv.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BdqjmTKJ.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B0o6ynSA.js`
- `ZaminexB/static/frontend/assets/useRoles-CHK5R2sx.js`
- `ZaminexB/static/frontend/assets/user-round-DG8_pFas.js`
- `ZaminexB/static/frontend/assets/x-D_11paEQ.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
