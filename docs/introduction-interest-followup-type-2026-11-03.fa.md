# ترتیب پیگیری و بازدید و انتخاب نوع پیگیری — ۳ نوامبر ۲۰۲۶

## تصمیم نهایی کاربر و رفتار
کاربر ابتدا خواست ثبت بازدید/پیگیری بعد از علاقه‌مندی باشد، سپس صریحاً اصلاح کرد که پیگیری باید پیش از ثبت بازخورد باشد. رفتار نهایی: پیگیری معرفی باز از حالت بی‌پاسخ هم در دسترس است و دکمه‌اش قبل از بازخورد قرار دارد؛ معرفی بسته/بدون علاقه پیگیری تازه نمی‌پذیرد. بازدید فقط پس از ثبت INTERESTED برای معرفی باز ظاهر و در سرور پذیرفته می‌شود. ثبت پیگیری اجباری برای اعلام بازخورد نشده است.

به درخواست دیگر کاربر، نوع پیگیری در مودال انتخاب می‌شود: تماس تلفنی (پیش‌فرض)، جلسه حضوری، ارسال پیام/ایمیل، بازدید میدانی ملک. گزینه‌ها همان مقادیر موجود FollowUpType سرورند و مقدار انتخاب‌شده در `type` به API می‌رود. عنوان خودکار «پیگیری معرفی فایل …»، تاریخ و یادداشت حفظ‌اند. داده قدیمی و سوابق بازدید تغییر نمی‌کنند.

## فایل‌های ویرایش‌شده در همین نوبت
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: شرط علاقه‌مندی برای بازدید، حفظ پیگیری قبل از بازخورد و انتقال دکمه‌اش به ابتدا، شرط مودال متناسب با هر اقدام، انتخاب نوع پیگیری و ارسال آن، بازگردانی نوع پیش‌فرض بعد از موفقیت.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: معرفی‌های قابل انتخاب برای بازدید فقط OPEN/INTERESTED؛ دکمه ثبت بدون معرفی واجد شرایط دیده نمی‌شود و متن راهنمای ثبت علاقه‌مندی می‌آید.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: فرم ثبت بازدید در صفحه مستقل معرفی نیز فقط OPEN/INTERESTED است.
- `ZaminexB/apps/crm/services/inquiry_workflow.py`: schedule_viewing در قفل/تراکنش موجود، قبل از ایجاد بازدید و کار، بازدید بی‌پاسخ را با خطای فارسی رد می‌کند.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: helper سناریوهای بازدید صریحاً با فرمان feedback علاقه‌مندی ثبت می‌کند؛ آزمون تازه اجازه پیگیری پیش از بازخورد، منع بازدید بی‌پاسخ و اجازه پس از علاقه‌مندی؛ آزمون ذخیره واقعی Meeting در پاسخ و دیتابیس.
- `ZaminexF/src/features/crm/viewingActions.runtime.test.tsx`: آزمون تفاوت پیگیری پیش از بازخورد و بازدید پس از علاقه‌مندی؛ حالت بسته همچنان بدون اقدام است.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: معرفی تازه تا پیش از علاقه‌مندی بازدید ندارد، تأیید نمایش بلافاصله بعد از بازخورد، انتخاب Meeting و بررسی ارسال همان مقدار واقعی.
- `DESIGN.md`، همین گزارش و `docs/DEVELOPER-HANDOFF.fa.md`: ثبت تصمیم نهایی و تحویل.

سرویس followup_workflow.py در جریان اصلاح تصمیم موقتاً تغییر کرد و سپس به شرط پیشین باز/بدون عدم علاقه بازگشت؛ تغییر نهایی رفتاری به آن نسبت داده نمی‌شود. سایر تغییرات ازقبل‌موجود مخزن متعلق به این نوبت نیستند.

## دیتابیس و انتقال
تغییر مدل، migration، تنظیم، وابستگی و داده واقعی نداریم. API موجود نوع پیگیری را پشتیبانی می‌کند. بک‌اند و فرانت هم‌نسخه و خروجی build یا ساخت در مقصد لازم است؛ سرویس بک‌اند reload شود. commit، push و استقرار خارجی انجام نشده است. آزمون مرورگر طبق دستور کاربر انجام نشد.

## دارایی‌های خروجی ساخت
خروجی Vite نهایی در ZaminexB/static/frontend بازسازی شد؛ فایل‌ها و ارجاعات hash با همین build هماهنگ‌اند.

ساخته‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-BkmqtPc1.js`
- `ZaminexB/static/frontend/assets/ActionMenu-9O87XUDZ.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-BFC2ZGV5.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DTdmSb_M.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-C3odmLJJ.js`
- `ZaminexB/static/frontend/assets/App-DjR90FPI.js`
- `ZaminexB/static/frontend/assets/AreaChart-Lrj0pMCl.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CogsPBoz.js`
- `ZaminexB/static/frontend/assets/Badge-CV_W5_b1.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-C1FDq1JU.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DsbiN6dO.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BtmsgzTB.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Bjxt43Jz.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CR9xezHa.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-8wJB4ohd.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-D-FFNpbL.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BMH6uqbv.js`
- `ZaminexB/static/frontend/assets/CrmPages-KScB2z0a.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DVQZl7-d.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-BzCIC9PU.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-djTZprv8.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D1PiI1jh.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-Cw5VoxC_.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BCsDCDu_.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-qL2VPeLN.js`
- `ZaminexB/static/frontend/assets/Input-CA2SFW-K.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-OMCvQjLv.js`
- `ZaminexB/static/frontend/assets/KpiCard-Cndnl0cX.js`
- `ZaminexB/static/frontend/assets/LocationSelect-CwYeCXRu.js`
- `ZaminexB/static/frontend/assets/LoginPage-C4sHIEj1.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-BYKqrLub.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BsWE3z6Q.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Bp1qdgAH.js`
- `ZaminexB/static/frontend/assets/PageHeader-DFbftgK-.js`
- `ZaminexB/static/frontend/assets/Pagination-UUtkw7QX.js`
- `ZaminexB/static/frontend/assets/PieChart-CoF2Gla3.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BOoBEY30.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D8Gsees6.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Bh75cbok.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-gGpHWD6l.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-B7xZbaiS.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-CUfxOOkG.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-plOc4yH6.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DBbfl5x_.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CENl_4y3.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CiouoOnD.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-D7F71Bru.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-fHyEJ3dK.js`
- `ZaminexB/static/frontend/assets/RadarChart-DG4mx9Mz.js`
- `ZaminexB/static/frontend/assets/SelectField-CS-H4z1q.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BME-ixHZ.js`
- `ZaminexB/static/frontend/assets/StatusBadge-DCGMw5Z8.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Cjp8CZKM.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DFNkG0_4.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DfPPsLMa.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-Bk4sq16m.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BiA8Xu4I.js`
- `ZaminexB/static/frontend/assets/TicketsPage-D47TQfzW.js`
- `ZaminexB/static/frontend/assets/YAxis-CSZKsLU0.js`
- `ZaminexB/static/frontend/assets/archive--qOrByx1.js`
- `ZaminexB/static/frontend/assets/arrow-left-CEJv_DRd.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DPf1YGTQ.js`
- `ZaminexB/static/frontend/assets/building-C2s4brvi.js`
- `ZaminexB/static/frontend/assets/chevron-up-DF_3ILgE.js`
- `ZaminexB/static/frontend/assets/circle-alert-CUbez4HI.js`
- `ZaminexB/static/frontend/assets/clock-3-CxyDWxAQ.js`
- `ZaminexB/static/frontend/assets/clock-C9_9jYqj.js`
- `ZaminexB/static/frontend/assets/download-Dfi0RpcP.js`
- `ZaminexB/static/frontend/assets/eye-DGK2m5XB.js`
- `ZaminexB/static/frontend/assets/funnel-ll-HPIGH.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DO3YpY1V.js`
- `ZaminexB/static/frontend/assets/history-Cj80h37o.js`
- `ZaminexB/static/frontend/assets/image-CbioPsDf.js`
- `ZaminexB/static/frontend/assets/layers-C0e7C3bQ.js`
- `ZaminexB/static/frontend/assets/leaflet-D9x6V5vt.js`
- `ZaminexB/static/frontend/assets/list-CzFvPdii.js`
- `ZaminexB/static/frontend/assets/loader-circle-XJ_ozPze.js`
- `ZaminexB/static/frontend/assets/mail-CII6W93_.js`
- `ZaminexB/static/frontend/assets/main-FjR5rH5z.js`
- `ZaminexB/static/frontend/assets/message-square-COLIXoRY.js`
- `ZaminexB/static/frontend/assets/pageQuery-DxuchFjr.js`
- `ZaminexB/static/frontend/assets/pen-CfTzN_cZ.js`
- `ZaminexB/static/frontend/assets/phone-YT9RZQoB.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DLcwR3jZ.js`
- `ZaminexB/static/frontend/assets/ruler-BZwpvods.js`
- `ZaminexB/static/frontend/assets/search-DYs-qEow.js`
- `ZaminexB/static/frontend/assets/send-DjG12RBy.js`
- `ZaminexB/static/frontend/assets/smartphone-CWPJ8lqh.js`
- `ZaminexB/static/frontend/assets/sparkles-CtDsGqHJ.js`
- `ZaminexB/static/frontend/assets/tag-BlxzRQn9.js`
- `ZaminexB/static/frontend/assets/target-Dt9YudVv.js`
- `ZaminexB/static/frontend/assets/trash-2-BFqpdU6e.js`
- `ZaminexB/static/frontend/assets/upload-CTpFrmhF.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CqDjTy7v.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BUaYwjsN.js`
- `ZaminexB/static/frontend/assets/useRoles-BnOlcptH.js`
- `ZaminexB/static/frontend/assets/user-round-03NwFt8G.js`
- `ZaminexB/static/frontend/assets/x-Cmg6Xemz.js`

حذف‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-scZxIg0Y.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BZkWFHZ8.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-QMk925YB.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Sa4xTIX8.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CzgOwN4q.js`
- `ZaminexB/static/frontend/assets/App-CbpgH9K6.js`
- `ZaminexB/static/frontend/assets/AreaChart-BMaPQwUK.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DYA2_1Mw.js`
- `ZaminexB/static/frontend/assets/Badge-C-azLG0h.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-dvc7_zGX.js`
- `ZaminexB/static/frontend/assets/CityCombobox-B6-fPZXZ.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-_AvyLyqO.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-B3cIMT19.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DvdGpMFA.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Cl7NdL5i.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CkcG2cqA.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BIAVbbwX.js`
- `ZaminexB/static/frontend/assets/CrmPages-Cp0Oir0B.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-VVgUoL62.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-Bguk1m7d.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CcnbXxx9.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BlMna7qR.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BWmyxnNf.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BIIzqQvn.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-D71bMlBx.js`
- `ZaminexB/static/frontend/assets/Input-GGaGjFYw.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-OQGOwZ8i.js`
- `ZaminexB/static/frontend/assets/KpiCard-bXBF-rCV.js`
- `ZaminexB/static/frontend/assets/LocationSelect-ljobgdn7.js`
- `ZaminexB/static/frontend/assets/LoginPage-CreqVQuq.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-BgUeSNB3.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BTRWVRa6.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-7dYQi0Hg.js`
- `ZaminexB/static/frontend/assets/PageHeader-p8N15-L2.js`
- `ZaminexB/static/frontend/assets/Pagination-OSJBPVBQ.js`
- `ZaminexB/static/frontend/assets/PieChart-e9ZF6woS.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-D1Z2_PUA.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DZPsB4vW.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BHLGw4HJ.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-Blcnm5Lu.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CIKja3EO.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-BpeCn6dD.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BmNVtsLk.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-C8t2iifu.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-Cw_BrNdl.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BnM_WeMF.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DH-e5BYc.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-D9FF-cqq.js`
- `ZaminexB/static/frontend/assets/RadarChart-DY7aTd98.js`
- `ZaminexB/static/frontend/assets/SelectField-FpYbeX5P.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DHwPDdWL.js`
- `ZaminexB/static/frontend/assets/StatusBadge-cBddj7zW.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CdobWNvr.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-orf4VJiv.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BvieUKtL.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-MDp2kId5.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CK2Eosz-.js`
- `ZaminexB/static/frontend/assets/TicketsPage-D8lGosFZ.js`
- `ZaminexB/static/frontend/assets/YAxis-Dmbo8vHy.js`
- `ZaminexB/static/frontend/assets/archive-ZoiIyG7a.js`
- `ZaminexB/static/frontend/assets/arrow-left-B4VPlWS2.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CHGd4zgB.js`
- `ZaminexB/static/frontend/assets/building-Bt8otX_j.js`
- `ZaminexB/static/frontend/assets/chevron-up-CnR_6hSB.js`
- `ZaminexB/static/frontend/assets/circle-alert-DZezDDmx.js`
- `ZaminexB/static/frontend/assets/clock-3-m9-yPGsE.js`
- `ZaminexB/static/frontend/assets/clock-Bp4DN-L3.js`
- `ZaminexB/static/frontend/assets/download-Dm2qHqiY.js`
- `ZaminexB/static/frontend/assets/eye-DOyKzKwS.js`
- `ZaminexB/static/frontend/assets/funnel-BtZtsAcT.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Wkt3xVeR.js`
- `ZaminexB/static/frontend/assets/history-ETSGPymx.js`
- `ZaminexB/static/frontend/assets/image-DwnjYnVL.js`
- `ZaminexB/static/frontend/assets/layers-QDktezSj.js`
- `ZaminexB/static/frontend/assets/leaflet-DeCx3k1n.js`
- `ZaminexB/static/frontend/assets/list-D1kHRi8R.js`
- `ZaminexB/static/frontend/assets/loader-circle-v9o-QG2y.js`
- `ZaminexB/static/frontend/assets/mail-B-8fsmah.js`
- `ZaminexB/static/frontend/assets/main-Cspawaxd.js`
- `ZaminexB/static/frontend/assets/message-square-D9T5UQeF.js`
- `ZaminexB/static/frontend/assets/pageQuery-BSGh-Tet.js`
- `ZaminexB/static/frontend/assets/pen-DG6DtGle.js`
- `ZaminexB/static/frontend/assets/phone-DFi6vT0m.js`
- `ZaminexB/static/frontend/assets/refresh-cw-C7nut2Ns.js`
- `ZaminexB/static/frontend/assets/ruler-CVA_HPck.js`
- `ZaminexB/static/frontend/assets/search-Jt0XA3_U.js`
- `ZaminexB/static/frontend/assets/send-CbwXP7V5.js`
- `ZaminexB/static/frontend/assets/smartphone-Cv004WU8.js`
- `ZaminexB/static/frontend/assets/sparkles-CaGzOevT.js`
- `ZaminexB/static/frontend/assets/tag-CjNl1E6L.js`
- `ZaminexB/static/frontend/assets/target-mIEUDgzp.js`
- `ZaminexB/static/frontend/assets/trash-2-BHJMqBbu.js`
- `ZaminexB/static/frontend/assets/upload-PeLf4hTx.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-h4pzgSDd.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-D2m_Bbh-.js`
- `ZaminexB/static/frontend/assets/useRoles-DTgIVpaM.js`
- `ZaminexB/static/frontend/assets/user-round-BLZLAuEO.js`
- `ZaminexB/static/frontend/assets/x-DPahtOaa.js`

ویرایش‌شده:
- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

## بررسی‌های اجراشده
آزمون رابط پیش از شرط علاقه‌مندیِ بازدید شکست خورد و پس از اصلاح موفق شد. پس از تصمیم نهایی کاربر و انتخاب نوع، ۱۴ آزمون دو فایل رابط `inquiryIntroductionFlow.runtime.test.tsx` و `viewingActions.runtime.test.tsx` موفق شدند. ۴۶ آزمون گروه‌های `apps.crm.tests.test_inquiry_workflow` و `apps.followups.tests` در اجرای نهایی روی دیتابیس مستقل موفق شدند، شامل پیگیری پیش از بازخورد، منع بازدید بی‌پاسخ، بازدید پس از علاقه‌مندی و ذخیره Meeting در دیتابیس. یک اجرای میانی که انتظار قدیمیِ منع پیگیری پیش از بازخورد را در حافظه داشت شکست خورد؛ مجموعه نهایی با تصمیم و سورس نهایی دوباره اجرا و موفق شد.
lint/build نهایی موفق (۱۰٫۲۴ ثانیه)، check محیط اصلی پس از build بدون ایراد و diff-check فایل‌های تغییر موفق بود. هشدار locale قدیمی pg_trgm در پایگاه مستقل آزمون باقی است؛ build نهایی هشدار قدیمی‌بودن دارایی را رفع کرده است. کل بک‌اند خارج این گروه‌ها، کل فرانت و مرورگر اجرا نشدند؛ تأیید دیداری ادعا نمی‌شود.
