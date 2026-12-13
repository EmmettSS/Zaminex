# فیلتر وضعیت معرفی و حذف تکرار بازدید لغوشده از کارت — ۳ نوامبر ۲۰۲۶

کاربر از دو تصویر خواست روی معرفی بدون علاقه، خلاصه بازدید لغوشده تکرار نشود و در معرفی‌ها نوار همه/علاقه‌مندها/در انتظار/عدم علاقه با تعداد و انتخاب پیش‌فرض هوشمند باشد.

در جزئیات درخواست و مرحله معرفی ویزارد، فیلتر مشترک اضافه شد. همه همیشه با تعداد کل وجود دارد؛ بقیه فقط با تعداد بیشتر از صفر. شمارش از تمام رکوردهای معرفی دریافت‌شده همین درخواست بر اساس customer_interest است، نه صفحه کارت‌های فیلترشده و نه درخواست‌های دیگر؛ علاقه‌مند=INTERESTED، عدم علاقه=NOT_INTERESTED و سایر/UNKNOWN در انتظارند. سابقه معرفی مجدد رکورد مستقل می‌ماند؛ این شمارش شمار رکورد معرفی است و dedup فایل نیست. انتخاب خودکار: اگر علاقه‌مند باشد همان، وگرنه در انتظار وگرنه عدم علاقه و در فهرست خالی همه. انتخاب دستی همه با refresh حفظ می‌شود؛ تعویض درخواست انتخاب را جدا می‌کند و اگر گروه منتخب خالی شود به اولویت موجود برمی‌گردد. دکمه‌ها گروه فیلتر با aria-pressed و کار با صفحه‌کلید هستند؛ ظاهر نوار تب‌مانند هماهنگ پنل است. در مرور مرحله گذشته ویزارد، خود فیلتر بیرون fieldset غیرفعال است تا مشاهده محدود نشود؛ مجوز اقدام‌های قبلی تغییری ندارد. مقایسه همچنان داده کامل معرفی مجاز را می‌گیرد و محدودیت نمای کارت، اطلاعات آن را حذف نمی‌کند.

برای کارت NOT_INTERESTED فقط خلاصه Viewing با result=CANCELLED پنهان می‌شود؛ نتیجه بازدید انجام‌شده و دیگر سوابق پنهان نمی‌شوند. هیچ بازدید یا سابقه‌ای حذف/تغییر نکرده و تب بازدیدها/تاریخچه همان داده را دارد. این اصلاح پاک‌سازی نمای معرفی است، نه تغییر چرخه لغو بازدید.

## فایل‌های این نوبت

- `ZaminexF/src/features/crm/components/IntroductionStatusFilter.tsx` (جدید): گروه‌بندی/شمارش/انتخاب پیش‌فرض و دستی مجزا برای هر درخواست، نوار فیلتر و قانون پنهان‌سازی خلاصه.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: نوار و کارت‌های فیلترشده و خلاصه‌های بدون لغوشده زائد.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: همان رفتار در معرفی ویزارد؛ فیلتر مشاهده‌ای بیرون قفل اقدام گذشته.
- `ZaminexF/src/features/crm/introductionStatusFilter.runtime.test.tsx` (جدید): اولویت، تعداد/انتخاب همه، حفظ refresh، تغییر درخواست، صفرشدن گروه و پنهان‌کردن فقط لغوشده روی عدم علاقه.
- `DESIGN.md`: قرارداد نوار وضعیت و حفظ سابقه.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/introduction-status-tabs-clean-history-2026-11-03.fa.md`: همین گزارش.

## بررسی و انتقال

۱۵ آزمون دو فایل فیلتر/جریان معرفی موفق. پس از آن فقط جای نوار مشاهده‌ای ویزارد بیرون fieldset قفل‌شده قرار گرفت؛ منطق فیلتر عوض نشد. lint/build نهایی، check و خروجی‌های دقیق پایین ثبت می‌شود. مرورگر طبق دستور کاربر و تست backend/کل فرانت اجرا نشدند. backend، مدل/migration، داده اصلی/سابقه، تنظیمات و وابستگی تغییر نکردند. فرانت و build هم‌نسخه منتقل یا مقصد ساخته شود. commit/push/استقرار خارجی انجام نشده؛ تغییرهای قبلی مخزن به این نوبت نسبت داده نشده‌اند.

نتیجه نهایی فیلتر معرفی: lint/build نهایی، check پس از ساخت و diff-check موفق.

## دارایی‌های ساخت

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-B-EOnpqX.js`
- `ZaminexB/static/frontend/assets/ActionMenu-rEghk8PO.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-ZrFxWcYW.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Ct9BdAGb.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B8NojFHX.js`
- `ZaminexB/static/frontend/assets/App--hIjDR58.js`
- `ZaminexB/static/frontend/assets/AreaChart-DBeJCHR3.js`
- `ZaminexB/static/frontend/assets/AttributesPage-B_ii9Cid.js`
- `ZaminexB/static/frontend/assets/Badge-CHinqnqN.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-dAv0Kt46.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DBCsWs-c.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-djIONjf6.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Cf7PwI43.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DIya4PzY.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Dalb9kVY.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BqVHFXxY.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DZdc7AhC.js`
- `ZaminexB/static/frontend/assets/CrmPages-BO1LzbXa.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-8uvaD80M.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CODbsFNx.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-C1fQEgtU.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DNQp79H4.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BxybmPiP.js`
- `ZaminexB/static/frontend/assets/EmptyChart-3PV9-Ng1.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BFTnE9Tl.js`
- `ZaminexB/static/frontend/assets/Input-CgnBfekH.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-C07_UCxJ.js`
- `ZaminexB/static/frontend/assets/KpiCard-BsQTC41a.js`
- `ZaminexB/static/frontend/assets/LocationSelect-BkwDOrAO.js`
- `ZaminexB/static/frontend/assets/LoginPage-SXd8-Qac.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B_GedhFa.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-C0CPiAsm.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BaNcmv5U.js`
- `ZaminexB/static/frontend/assets/PageHeader-CMJnrhj0.js`
- `ZaminexB/static/frontend/assets/Pagination-dAmcHY6y.js`
- `ZaminexB/static/frontend/assets/PieChart-CYA1Tat0.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-C3T74Lk3.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CEvCvrJ5.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CSrMI1e-.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BNx1qkXx.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BMfNR5x2.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-jGSNm94b.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CCH4zSwG.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-dxJKV2U0.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CkyvMixC.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BWvTEoWr.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BsG2rjDu.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BTm0m9lU.js`
- `ZaminexB/static/frontend/assets/RadarChart-Ci-UwURi.js`
- `ZaminexB/static/frontend/assets/SelectField-4YeZ-ydw.js`
- `ZaminexB/static/frontend/assets/SettingsPage-RQA0y5th.js`
- `ZaminexB/static/frontend/assets/StatusBadge-x5sLXK7E.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-ChEslcG_.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Dri7KsdU.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-D6kQyYqd.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DxwZ3BRe.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-DxRLcXlL.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CQSZn5ca.js`
- `ZaminexB/static/frontend/assets/Time24Input-5qjo9m2u.js`
- `ZaminexB/static/frontend/assets/YAxis-bJoYHqWO.js`
- `ZaminexB/static/frontend/assets/archive-y6U3joso.js`
- `ZaminexB/static/frontend/assets/arrow-left-CYmYNTgW.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dqf1Htca.js`
- `ZaminexB/static/frontend/assets/building-DCmqoqq7.js`
- `ZaminexB/static/frontend/assets/chevron-up-DUjNbNPO.js`
- `ZaminexB/static/frontend/assets/circle-alert-Q00EAxW0.js`
- `ZaminexB/static/frontend/assets/clock-3-BGwsCvis.js`
- `ZaminexB/static/frontend/assets/clock-BPt_0ijO.js`
- `ZaminexB/static/frontend/assets/download-DeQWbdvh.js`
- `ZaminexB/static/frontend/assets/eye-rUMbJMau.js`
- `ZaminexB/static/frontend/assets/funnel-CBxwMWaM.js`
- `ZaminexB/static/frontend/assets/grip-vertical-D6yQWHfm.js`
- `ZaminexB/static/frontend/assets/history-Dp7qXyzn.js`
- `ZaminexB/static/frontend/assets/image-O-uGPZb3.js`
- `ZaminexB/static/frontend/assets/layers-CL8pmm_h.js`
- `ZaminexB/static/frontend/assets/leaflet-D3aMWs3W.js`
- `ZaminexB/static/frontend/assets/list-BiFn98eo.js`
- `ZaminexB/static/frontend/assets/loader-circle-Cceuq5__.js`
- `ZaminexB/static/frontend/assets/mail-Bs-qTQha.js`
- `ZaminexB/static/frontend/assets/main-JS-REQ0h.js`
- `ZaminexB/static/frontend/assets/message-square-i0lkqjcv.js`
- `ZaminexB/static/frontend/assets/pageQuery-DVic1YSA.js`
- `ZaminexB/static/frontend/assets/pen-N5iwEayN.js`
- `ZaminexB/static/frontend/assets/phone-wVAl10Hu.js`
- `ZaminexB/static/frontend/assets/refresh-cw-B8JqiFgt.js`
- `ZaminexB/static/frontend/assets/ruler-Bgiz-r-I.js`
- `ZaminexB/static/frontend/assets/search-DMeWe7u5.js`
- `ZaminexB/static/frontend/assets/send-cNgK6gO5.js`
- `ZaminexB/static/frontend/assets/smartphone-BDPIZIkH.js`
- `ZaminexB/static/frontend/assets/sparkles-BqtcUOz4.js`
- `ZaminexB/static/frontend/assets/tag-B1HkD2Ud.js`
- `ZaminexB/static/frontend/assets/target-CNXBzPjQ.js`
- `ZaminexB/static/frontend/assets/trash-2-BywqspND.js`
- `ZaminexB/static/frontend/assets/upload-DUt5GoV_.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CK1FaE4D.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BK21IrhY.js`
- `ZaminexB/static/frontend/assets/useRoles-C5CFYoFg.js`
- `ZaminexB/static/frontend/assets/user-round-l3zCWGlN.js`
- `ZaminexB/static/frontend/assets/x-omgi2EQu.js`

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-WqDShQPk.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BFlQDfvu.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-TkeaO9rM.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-C-fwOyeK.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Ch-xLFT5.js`
- `ZaminexB/static/frontend/assets/App-BQF9NfI6.js`
- `ZaminexB/static/frontend/assets/AreaChart-DeRX8VUZ.js`
- `ZaminexB/static/frontend/assets/AttributesPage-AC3EebwX.js`
- `ZaminexB/static/frontend/assets/Badge-D4wm3FQ2.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BBB9bDPb.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DKJr_G__.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-CP0uR9ym.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-D2a68UhL.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Bb3Asa4e.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DJuRL1OQ.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-TADW3iPf.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-C-NEw6ug.js`
- `ZaminexB/static/frontend/assets/CrmPages-BR7kQlsT.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CLzibXV2.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DHk4miPN.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BMA3rC7G.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-NEqb0Fgw.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CChOaEKZ.js`
- `ZaminexB/static/frontend/assets/EmptyChart-qHl1x_WS.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-kqZIT-eN.js`
- `ZaminexB/static/frontend/assets/Input-DcsSjL9w.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DC-LwJH8.js`
- `ZaminexB/static/frontend/assets/KpiCard-ej7Un5Nq.js`
- `ZaminexB/static/frontend/assets/LocationSelect-Bh6N2kpl.js`
- `ZaminexB/static/frontend/assets/LoginPage-CfyayjWq.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-66FJoBn8.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Inlvx17V.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BDhhUOC0.js`
- `ZaminexB/static/frontend/assets/PageHeader-jOOZQ637.js`
- `ZaminexB/static/frontend/assets/Pagination-BCXhSP10.js`
- `ZaminexB/static/frontend/assets/PieChart-Cb3voF_z.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CScA_XNN.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-C-b4XGoe.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DZVSH_Zv.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BkMKLBwA.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Dr7MgQyH.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DMx2I12O.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CqA1N4bG.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DlGq4VXO.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-D3xfFJC6.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CLkAnDXZ.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CZnTukDS.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-Bsf6l_0B.js`
- `ZaminexB/static/frontend/assets/RadarChart-BDeDJ-q0.js`
- `ZaminexB/static/frontend/assets/SelectField-CZPF8EHq.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DNPBkZ1A.js`
- `ZaminexB/static/frontend/assets/StatusBadge-DgOa6_8O.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DtvW1pQV.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DTI1xWvW.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DtwJvDd_.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DTuVWq65.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-IcOGF4bz.js`
- `ZaminexB/static/frontend/assets/TicketsPage-twFFhR8-.js`
- `ZaminexB/static/frontend/assets/Time24Input-r247WBHE.js`
- `ZaminexB/static/frontend/assets/YAxis-CtHoz66p.js`
- `ZaminexB/static/frontend/assets/archive-BoSGA2v9.js`
- `ZaminexB/static/frontend/assets/arrow-left-BoMgNfqY.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Q-Q41Fj1.js`
- `ZaminexB/static/frontend/assets/building-CJDAzQnr.js`
- `ZaminexB/static/frontend/assets/chevron-up-BBve8i4A.js`
- `ZaminexB/static/frontend/assets/circle-alert-BaIUCf_Q.js`
- `ZaminexB/static/frontend/assets/clock-3-BocaxkAs.js`
- `ZaminexB/static/frontend/assets/clock-CN4QDHFa.js`
- `ZaminexB/static/frontend/assets/download-Ccfu-54v.js`
- `ZaminexB/static/frontend/assets/eye-BmDYOS0P.js`
- `ZaminexB/static/frontend/assets/funnel-CUorhdEi.js`
- `ZaminexB/static/frontend/assets/grip-vertical-5r68xfq3.js`
- `ZaminexB/static/frontend/assets/history-BNghgMKt.js`
- `ZaminexB/static/frontend/assets/image-BVuuaz-L.js`
- `ZaminexB/static/frontend/assets/layers-Cm7tCvo8.js`
- `ZaminexB/static/frontend/assets/leaflet-DgbKD_mU.js`
- `ZaminexB/static/frontend/assets/list-De0pGWS6.js`
- `ZaminexB/static/frontend/assets/loader-circle-BmFCq-A_.js`
- `ZaminexB/static/frontend/assets/mail-CmNfnd8t.js`
- `ZaminexB/static/frontend/assets/main-DvnK3V91.js`
- `ZaminexB/static/frontend/assets/message-square-Dp33dsi2.js`
- `ZaminexB/static/frontend/assets/pageQuery-CxEoq6GH.js`
- `ZaminexB/static/frontend/assets/pen-Ck9LWb2M.js`
- `ZaminexB/static/frontend/assets/phone-DrK8OqUM.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BXE2qp0a.js`
- `ZaminexB/static/frontend/assets/ruler-Bh-mPvUE.js`
- `ZaminexB/static/frontend/assets/search-blwudYZa.js`
- `ZaminexB/static/frontend/assets/send-Buitv7oR.js`
- `ZaminexB/static/frontend/assets/smartphone-IMjdT07G.js`
- `ZaminexB/static/frontend/assets/sparkles-Dt8f2hdc.js`
- `ZaminexB/static/frontend/assets/tag-DAy3A0lF.js`
- `ZaminexB/static/frontend/assets/target-Cq8BXguk.js`
- `ZaminexB/static/frontend/assets/trash-2-Bii8AfCR.js`
- `ZaminexB/static/frontend/assets/upload-Q2P3Y79U.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BwF4XLb_.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-bMLuQmvE.js`
- `ZaminexB/static/frontend/assets/useRoles-D2PHWRjN.js`
- `ZaminexB/static/frontend/assets/user-round-Bbl7HpSc.js`
- `ZaminexB/static/frontend/assets/x-Bhr7KvVd.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
