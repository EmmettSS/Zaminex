# عکس کامل و کارت جمع‌وجور، مجوز عکس مدیر رنج و دکمه‌های داخل کارت — ۳ نوامبر ۲۰۲۶

## تصمیم‌های کاربر و نتیجه

کاربر ابتدا عکس کامل/بدون برش و نمایش کارت‌های بیشتر را در همه جا خواست، سپس صریحاً سقف سه کارت در هر ردیف را تعیین کرد. قاب کارت مشترک و اکسپلور ۱۷۶px ثابت شد؛ object-contain یا background-size contain بدون تکرار، عکس افقی/عمودی را کامل در قاب جا می‌دهد و فضای خالی اطراف تصویر بخشی از این انتخاب است. عکس کشیده یا crop نمی‌شود. شبکه معرفی/بازدید جزئیات و ویزارد و اکسپلور اکنون یک/دو/حداکثر سه ستون برحسب عرض صفحه دارد؛ چیدمان خودکار با امکان بیش از سه ستون که موقتاً امتحان شد، تصمیم نهایی نیست. گالری/جزئیات/پیش‌نمایش و چاپ عکس ملک نیز بدون برش شدند؛ اندازه گالری جزئیات الزاماً ارتفاع کارت نیست. تصویر اصلی و عکس پروفایل‌ها تغییر نکردند.

درخواست بعدی: دکمه‌ها داخل کارت جا شوند. اقدام‌های کارت معرفی/بازدید شبکه دو ستونی هم‌عرض و اندازه compact دارند؛ متن ۱۴px با ارتفاع حداقل ۴۰px و فاصله کمتر، مجوز/disabled/رنگ/متن همان قبلی است. دکمه‌های مودال و سایر مصرف‌کنندگان اندازه‌های قبلی را حفظ می‌کنند. اطلاعات کارت و متن طولانی حذف نشده‌اند.

## علت عکس خالی مدیر رنج و اصلاح

خواندن واقعی guard رسانه برای چند عکس غیرمتعلق به ranger، false برگرداند. کد قبلی برای تصویر ملک فقط consultant خود ملک یا مدیرکل را مجاز می‌دانست، درحالی‌که اکسپلور/فهرست تیم عکس را در API برمی‌گرداندند. این عدم هماهنگی باعث خطای دسترسی و fallback بدون تصویر می‌شد؛ وجود/خرابی فیزیکی فایل هنوز می‌تواند علت جداگانه باشد.

اکنون عکس PropertyImage ثبت‌شده برای مالک/تیم مجاز طبق user_in_scope، فایل موجود در همان active_property_file_queryset اکسپلور، یا پرونده ثبت ملک مجاز طبق can_view_case قابل خواندن است. عکس غیرفعال خارج تیم/پرونده مجاز باز نمی‌شود. دسترسی ناشناس همان شرط قبلی فایل WEBSITE فعال/تأییدشده است؛ غیروب‌سایت عمومی نشده است. شاخه گزارش کارشناسی و پیوست قرارداد تغییر نکرد و زودتر از شاخه عکس بررسی می‌شود. عکس مفقود یا مسیر نامعتبر همچنان مجاز/موجود فرض نمی‌شود. این تغییر تغییر دسترسی کل سند/ملک یا بازکردن تمام media نیست.

## مسیر دقیق همه فایل‌های سورس و آزمون

- `ZaminexF/src/features/crm/components/PropertyFileActivityCard.tsx` — قاب کوتاه ثابت ۱۷۶px و تصویر کامل بدون برش در تمام مصرف‌کنندگان معرفی/بازدید.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx` — شبکه معرفی/بازدید یک تا حداکثر سه ستون.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` — همان شبکه با سقف سه ستون در ویزارد.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx` — قاب کوتاه و background contain بدون تکرار و شبکه حداکثر سه ستون.
- `ZaminexF/src/features/propertyFiles/pages/PublicPropertyFilesPage.tsx` — عکس کامل کوتاه، حذف zoom برش‌دهنده کارت عمومی.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileDetailModal.tsx` — نمایش کامل تصویر جزئیات.
- `ZaminexF/src/features/propertyFiles/pages/PropertyFileDetailPage.tsx` — نمایش کامل تصویر جزئیات داخلی.
- `ZaminexF/src/features/propertyFiles/pages/PublicPropertyFileDetailPage.tsx` — نمایش کامل تصویر جزئیات عمومی.
- `ZaminexF/src/features/crm/components/AppraisalDetails.tsx` — تصویر کامل پیش‌نمایش کارشناسی.
- `ZaminexF/src/features/crm/pages/ReviewsQueuePage.tsx` — تصویر کامل مرور کارشناسی.
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` — تصویر کامل ذخیره‌شده و پیش‌نمایش انتخاب عکس.
- `ZaminexF/src/features/crm/components/IntroductionsComparison.tsx` — عکس بدون برش در مقایسه.
- `ZaminexF/src/features/crm/lib/printCrmContent.ts` — عکس بدون برش در خروجی چاپ.
- `ZaminexF/src/features/propertyFiles/pages/PropertyFilesPage.tsx` — عکس پس‌زمینه فایل‌های عرضه با contain و بدون تکرار.
- `ZaminexF/src/features/properties/PropertiesPage.tsx` — عکس کارت فهرست املاک بدون برش.
- `ZaminexF/src/features/properties/pages/MyPropertiesPage.tsx` — عکس کامل کارت املاک من.
- `ZaminexF/src/features/properties/pages/PropertyDetail.tsx` — عکس کامل فایل‌های ملک در جزئیات.
- `ZaminexF/src/features/properties/components/AddPropertyWizard.tsx` — پیش‌نمایش کامل عکس انتخابی ملک.
- `ZaminexF/src/features/properties/components/GalleryTab.tsx` — گالری بدون برش و zoom برش‌دهنده.
- `ZaminexF/src/features/crm/components/CrmUIKit.tsx` — اندازه اختیاری compact، ارتفاع حداقل ۴۰px و متن ۱۴px، بدون تغییر پیش‌فرض/comfortable.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx` — ردیف اقدام کارت شبکه دو ستونی هم‌عرض compact؛ دکمه مودال comfortable باقی است.
- `ZaminexF/src/features/crm/components/ViewingActions.tsx` — شبکه دو ستونی هم‌عرض compact برای اقدام کارت بازدید؛ دکمه مودال محفوظ.
- `ZaminexB/apps/common/media.py` — هماهنگی مجوز عکس با تیم ملک، اکسپلور فعال و پرونده مجاز، بدون تغییر گزارش و قرارداد.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py` — آزمون مجوز عکس مدیر رنج/مالک، دامنه اکسپلور و منع عکس خارج دامنه و سند خصوصی.

- `DESIGN.md` — تصمیم عکس کامل/کارت حداکثر سه‌ستونی و اقدام دو ستونی.
- `docs/DEVELOPER-HANDOFF.fa.md` — نقطه ورود تحویل.
- `docs/compact-complete-images-media-access-2026-11-03.fa.md` — همین گزارش.

## بررسی و انتقال

۲۴ آزمون چهار فایل کارت/معرفی/مقایسه/چاپ موفق؛ پس از compact دکمه‌ها ۲۹ آزمون چهار فایل کارت/معرفی/بازدید/مقایسه موفق. آزمون اولیه مجوز عکس فعال موفق و پس از تکمیل تیم ملک دوباره اجرا شد؛ نتیجه نهایی پایین ثبت می‌شود. lint/build نهایی و check و diff-check پایین ثبت می‌شوند. مرورگر طبق دستور کاربر و کل مجموعه‌های فرانت/بک‌اند این نوبت اجرا نشدند؛ آزمون guard مجوز، ادعای مشاهده تصویر در مرورگر نیست. backend و frontend هم‌نسخه منتقل و backend reload شود؛ build محلی ارائه یا در مقصد ساخته شود. مدل/migration، داده اصلی و فایل رسانه اصلی، تنظیمات و وابستگی تغییر نکردند. commit/push/استقرار خارجی انجام نشده؛ تغییرات قبلی مخزن به این نوبت نسبت داده نشده‌اند.


نتیجه نهایی: آزمون guard پس از تکمیل تیم ملک موفق؛ عکس فعال در اکسپلور برای مشاور دیگر و مدیر رنج، عکس غیرفعال فقط در دامنه تیم/مالک، عکس خارج دامنه ممنوع، غیروب‌سایت برای ناشناس ممنوع و سند خصوصی برای مدیر رنج ممنوع تأیید شد. هشدار موجود locale pg_trgm پایگاه مستقل باقی بود. lint/build نهایی ۱۰٫۷۱ ثانیه، check پس از ساخت بدون ایراد و diff-check موفق.

## دارایی‌های ساخت نسبت به ابتدای نوبت

ساخته:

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
- `ZaminexB/static/frontend/assets/main-DfR79-s1.css`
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

حذف:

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

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
