# بازدید پس از لغو و یکسان‌سازی منبع اکسپلور درخواست — ۳ نوامبر ۲۰۲۶

## خواسته و علت
کاربر بازدید را لغو و عدم علاقه ثبت کرده، سپس همان فایل را دوباره معرفی کرده بود؛ UI «بازدید ثبت شده» می‌گفت و سرور هم ایجاد بازدید تازه را رد می‌کرد. هر دو، تمام تاریخچه درخواست/فایل را بدون استثنای CANCELLED حساب می‌کردند. اکنون فقط بازدید غیرلغوشده مانع ثبت دوباره است؛ بازدید لغوشده و Task لغوشده دست‌نخورده می‌مانند و رکورد تازه و کار مستقل ساخته می‌شوند. ارسال تکراری دقیق فرمان معتبر هنوز همان رکورد را برمی‌گرداند و زمان متفاوت با وجود بازدید غیرلغوشده رد می‌شود. این تصمیم، استثنای قاعده پیشین منع بازدید مجدد است؛ سوابق قبلی این سند و گزارش قبلی حذف نشده‌اند.

کاربر همچنین با تصاویر اکسپلور عمومیِ فروش نشان داد فایل همکاران در درخواست غایب است. علت فقط نوع معامله نبود: منبع تطبیق/معرفی به دامنه خود/تیم/رنج محدود بود. اکنون منبع اکسپلور کارکنان مشترک است: فایل فعال، ملک تأییدشده و قابل عرضه/رزرو، مسئول فعال؛ فایل‌های همکار هم دیده و واقعاً معرفی می‌شوند. درخواست خرید همچنان فایل اجاره نمی‌پذیرد. دامنه مشاهده/اقدام روی خود درخواست، مجوز نقش، وضعیت پرونده، پذیرش و تأیید نیاز و ثبت مسئول فروشنده/خریدار حفظ است؛ دسترسی به سوابق خصوصی ملک همکار تعمیم داده نشده. هیچ فیلتر بودجه/متراژ/محله نیاز به جست‌وجوی دستی تحمیل نشده است.

## فایل‌های این نوبت و دلیل
- `ZaminexB/apps/crm/services/inquiry_workflow.py`: حذف CANCELLED از دو بررسی duplicate در schedule_viewing؛ استفاده از مجموعه مشترک اکسپلور به‌جای دامنه مالکیت در منبع تطبیق/معرفی؛ حذف دو import بی‌استفاده. قفل Inquiry و تراکنش حفظ است.
- `ZaminexB/apps/listings/explorer.py` (جدید): استخراج عین helper موجود مجموعه اکسپلور کارکنان، شامل فیلترهای اعتبار/فعالیت و گزینه صریح scope=mine، برای استفاده مشترک بدون وابستگی سرویس CRM به view.
- `ZaminexB/apps/listings/views.py`: import helper مشترک با نام قبلی؛ بدنه تکراری منتقل شد. اکسپلور مستقل تعریف قبلی خود را حفظ می‌کند.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: آزمون بازدید لغو→عدم علاقه→معرفی مجدد→بازدید تازه، حفظ Task/سابقه لغوشده، تکرار دقیق و رد زمان متفاوت؛ آزمون فایل فروش همکار خارج دامنه، ثبت واقعی معرفی و طرفین، رد اجاره و جلوگیری از مشاهده درخواست دیگران.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: محاسبه hasViewing بدون CANCELLED در کارت معرفی.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: همان استثنا برای دکمه ثبت بازدید ویزارد.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: سناریوی سابقه لغوشده روی معرفی قدیمی و فعال ماندن دکمه و مودال ثبت بازدید معرفی تازه.
- `DESIGN.md`: ثبت استثنای لغو و منبع مشترک اکسپلور.
- همین گزارش و `docs/DEVELOPER-HANDOFF.fa.md`: مستندسازی تصمیم نهایی، بررسی و انتقال.

تغییرات دیگرِ ازپیش‌موجود در این فایل‌ها/مخزن به این نوبت نسبت داده نمی‌شوند.

## دیتابیس و انتقال
در این نوبت تغییر مدل، migration، داده واقعی، تنظیمات یا وابستگی نداریم. migration لغو بازدیدِ نوبت قبلی باید در مقصد موجود باشد. بک‌اند و فرانت هم‌نسخه منتقل و سرویس بک‌اند reload شود؛ خروجی frontend یا build در مقصد لازم است. فایل جدید explorer.py نیز منتقل شود. commit، push و استقرار خارجی انجام نشده‌اند. مرورگر طبق دستور کاربر اجرا نشده است.

## بررسی‌های واقعی
دو آزمون تازه بک‌اند قبل از اصلاح با ۴۰۰ بازدید و فهرست خالی فایل همکار شکست خوردند؛ آزمون تازه UI نیز قبل از اصلاح شکست خورد. بعد از اصلاح، ۴۸ آزمون گروه‌های `apps.crm.tests.test_inquiry_workflow` و `apps.listings.tests_staff_explorer` موفق شدند. ۱۳ آزمون دو فایل `inquiryIntroductionFlow.runtime.test.tsx` و `viewingActions.runtime.test.tsx` موفق شدند. lint/build فرانت موفق (۱۰٫۶۸ ثانیه) و check محیط اصلی پس از build بدون ایراد بود. هشدار قدیمی pg_trgm مربوط به locale دیتابیس مستقل آزمون باقی است؛ هشدار قدیمی‌بودن build هنگام شروع آزمون با build نهایی رفع شد. اجرای کل بک‌اند/کل فرانت و مرورگر انجام نشده است.
خواندن بدون تغییر داده از پرونده گزارش‌شده نشان داد فهرست عمومی هم‌نوع معامله و فهرست زمینه درخواست اکنون هر دو ۵ فایل دارند.

## مسیر دقیق دارایی‌های خروجی ساخت
خروجی Vite در `ZaminexB/static/frontend` بازسازی شد؛ تغییر hash و ارجاعات import ناشی از build است.

ساخته‌شده:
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

حذف‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-CwB6U7tZ.js`
- `ZaminexB/static/frontend/assets/ActionMenu-hOLxdEKa.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DSrqS6RA.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CPAk-p0l.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CE9WEBN0.js`
- `ZaminexB/static/frontend/assets/App-Ds7MEiuI.js`
- `ZaminexB/static/frontend/assets/AreaChart-BB1xXnu1.js`
- `ZaminexB/static/frontend/assets/AttributesPage-_TlP6w-R.js`
- `ZaminexB/static/frontend/assets/Badge-C5J7JhTx.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DC87E3k5.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DtHMFZZ7.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-afkuVsiG.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-dW-OHK2Q.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Cl7nCT0n.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Ca2hgLNS.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DI-C8zUC.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Dq88gCE8.js`
- `ZaminexB/static/frontend/assets/CrmPages-BtdpZy-P.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-Cw7LXszk.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DHfnS3FX.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-DW9wuuMb.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DlizhbBH.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-B2DN_R6B.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BRMLJR3L.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BgCU7-sI.js`
- `ZaminexB/static/frontend/assets/Input-DjQPoiSX.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CDNBYLHm.js`
- `ZaminexB/static/frontend/assets/KpiCard-DXqSgWll.js`
- `ZaminexB/static/frontend/assets/LocationSelect-IejhiSzf.js`
- `ZaminexB/static/frontend/assets/LoginPage-5VVg0-pN.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DCquUKRO.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BeYw4AKb.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CdhWNsxI.js`
- `ZaminexB/static/frontend/assets/PageHeader-BIZVMFK4.js`
- `ZaminexB/static/frontend/assets/Pagination-CG2mqrg8.js`
- `ZaminexB/static/frontend/assets/PieChart-39QvhWfn.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DwSLFwgg.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-BZYScmW8.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CeoeRqfp.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-YItOU61k.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DUqL4zD5.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-BtlXV051.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CbrVS4XV.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CMKNvJpd.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CzVKKW4x.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DQHSwIrl.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BVyULffu.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BjakB0tH.js`
- `ZaminexB/static/frontend/assets/RadarChart-sLjRYadd.js`
- `ZaminexB/static/frontend/assets/SelectField-D9Ipmx_f.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BWgCgxsM.js`
- `ZaminexB/static/frontend/assets/StatusBadge-M0csQsic.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-4n-DuQwi.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BBMKeoXZ.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-zrEoQJj6.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BuwqXp2z.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-C6jSSuUt.js`
- `ZaminexB/static/frontend/assets/TicketsPage-b8y3Fmlk.js`
- `ZaminexB/static/frontend/assets/YAxis-DUtTuu51.js`
- `ZaminexB/static/frontend/assets/archive-BhbE3q3A.js`
- `ZaminexB/static/frontend/assets/arrow-left-DXmPai-B.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-TLKRbeug.js`
- `ZaminexB/static/frontend/assets/building-BCfwHjbj.js`
- `ZaminexB/static/frontend/assets/chevron-up-aRKYT4m-.js`
- `ZaminexB/static/frontend/assets/circle-alert-ChLzAGoG.js`
- `ZaminexB/static/frontend/assets/clock-3-D5ceywC4.js`
- `ZaminexB/static/frontend/assets/clock-zMonFuNU.js`
- `ZaminexB/static/frontend/assets/download-Cqms6_yf.js`
- `ZaminexB/static/frontend/assets/eye-0FoFaE5Q.js`
- `ZaminexB/static/frontend/assets/funnel-Bh7antaY.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DCm1Y139.js`
- `ZaminexB/static/frontend/assets/history-DN1qUDS1.js`
- `ZaminexB/static/frontend/assets/image-BqMkmVV6.js`
- `ZaminexB/static/frontend/assets/layers-DhLc5Xfm.js`
- `ZaminexB/static/frontend/assets/leaflet-eje10ZAS.js`
- `ZaminexB/static/frontend/assets/list-DsexqawP.js`
- `ZaminexB/static/frontend/assets/loader-circle-CSjn9xbl.js`
- `ZaminexB/static/frontend/assets/mail-DU0TFZ8h.js`
- `ZaminexB/static/frontend/assets/main-xqMUaveJ.js`
- `ZaminexB/static/frontend/assets/message-square-DeJgdDAb.js`
- `ZaminexB/static/frontend/assets/pageQuery-CRfoUcQ4.js`
- `ZaminexB/static/frontend/assets/pen-B0IgUtM2.js`
- `ZaminexB/static/frontend/assets/phone-Ds5uo3rH.js`
- `ZaminexB/static/frontend/assets/refresh-cw-tbVhkRjP.js`
- `ZaminexB/static/frontend/assets/ruler-_l8jQLkL.js`
- `ZaminexB/static/frontend/assets/search-D1uW5rAF.js`
- `ZaminexB/static/frontend/assets/send-BZvpTQo_.js`
- `ZaminexB/static/frontend/assets/smartphone-C97LnelF.js`
- `ZaminexB/static/frontend/assets/sparkles-Bukh1LhG.js`
- `ZaminexB/static/frontend/assets/tag-DqZjuZ9O.js`
- `ZaminexB/static/frontend/assets/target-BGoATRIt.js`
- `ZaminexB/static/frontend/assets/trash-2-DY8L6xOm.js`
- `ZaminexB/static/frontend/assets/upload-rNWMowwv.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DRo2JETh.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DvGe31Gk.js`
- `ZaminexB/static/frontend/assets/useRoles-BR9LG3-3.js`
- `ZaminexB/static/frontend/assets/user-round-BedusFoZ.js`
- `ZaminexB/static/frontend/assets/x-DcwhRUHq.js`

ویرایش‌شده:
- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

پس از تکمیل بررسی نوع معامله/دسترسی در آزمون تازه، همان آزمون روی دیتابیس مستقل دوباره اجرا و موفق شد: فایل فروش همکار قابل معرفی، اجاره در درخواست خرید حذف/رد، و دسترسی همکار به زمینه درخواست دیگران ۴۰۳ باقی ماند. diff-check فایل‌های این نوبت نیز موفق بود.
