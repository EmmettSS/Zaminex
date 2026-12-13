# درشت‌تر شدن کارت‌ها، جزئیات فایل و قاب عکس — ۳ نوامبر ۲۰۲۶

## خواسته و رفتار
کاربر دکمه‌ها و نوشته‌های معرفی‌شده‌ها را کوچک دانست، امکان دیدن جزئیات خواست و سپس ناپایداری سایز عکس‌ها را مطرح کرد. اکنون اقدام‌های معرفی دکمه با متن ۱۶px و حداقل ارتفاع ۴۴px و فاصله بیشتر دارند؛ عنوان کارت ۱۸px، مشخصات ۱۴px و مبلغ/متن اصلی ۱۶px است. اندازه پیش‌فرض دکمه‌های سایر بخش‌ها عوض نشده؛ فقط مصرف‌کننده‌ای که size=comfortable می‌دهد از اندازه تازه استفاده می‌کند.

در کارت معرفی و بازدید دکمه «جزئیات فایل» با id واقعی فایل، مودال مشترک قبلی را باز می‌کند. این مصرف جدید readOnly است: مشخصات فایل را نمایش می‌دهد و فرم عمومی «معرفی/استعلام به مشتری» یا معرفی دوباره ندارد؛ اقدام‌های معرفی/بازدید همان زیر کارت باقی‌اند. مقدار پیش‌فرض readOnly=false است و مسیرهای اکسپلور/تطبیق قبلی رفتار خود را حفظ می‌کنند. مجوزهای API فایل عوض نشده‌اند؛ خطای دریافت/نبود دسترسی را همان مودال موجود نشان می‌دهد.

قاب عکس فعالیت‌ها و اکسپلور اکنون نسبت ثابت ۴:۳ و shrink-0 دارد، نه ارتفاع ثابت مستقل از عرض. تصویر عمودی/افقی داخل قاب با object-cover برش می‌خورد و کشیده نمی‌شود. img کارت فعالیت width/height متناظر ۸۰۰×۶۰۰ و جایگاه absolute دارد؛ ارتفاع قاب قبل از دریافت تصویر هم مشخص و placeholder بدون تصویر هم‌اندازه است. با تغییر عرض صفحه، عرض/ارتفاع متناسب تغییر می‌کند؛ ادعای اندازه پیکسلی ثابت نمی‌شود.

## فایل‌های این نوبت
- `ZaminexF/src/features/crm/components/CrmUIKit.tsx`: size اختیاری default/comfortable برای Btn؛ رفتار و اندازه پیش‌فرض محفوظ.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: اندازه comfortable برای اقدام‌ها/ثبت‌های همان مؤلفه، فاصله دکمه‌ها و خوانایی بازخورد.
- `ZaminexF/src/features/crm/components/PropertyFileActivityCard.tsx`: اندازه متن‌ها، دکمه جزئیات، شناسه واقعی فایل و مودال readOnly، قاب ۴:۳ با ابعاد img و object-cover.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: انتقال navigate به کارت و افزایش نوشته‌های ریز معرفی.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: انتقال navigate به کارت‌های معرفی/بازدید ویزارد.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: انتقال navigate به کارت‌های معرفی/بازدید مستقل.
- `ZaminexF/src/features/crm/pages/ViewingsPage.tsx`: navigate اختیاری برای مصرف تقویم و انتقال آن به کارت روز منتخب؛ فراخوان‌های آزمون قبلی بدون navigate معتبرند.
- `ZaminexF/src/features/crm/CrmPages.tsx`: انتقال navigate واقعی برنامه به Viewings.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileDetailModal.tsx`: حالت افزایشی readOnly و عنوان دسترس‌پذیر جزئیات خواندنی؛ عدم نمایش فرم ثبت در این حالت، حالت‌های قبلی محفوظ.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx`: نسبت قاب عکس همسان ۴:۳ و جلوگیری از shrink.
- `ZaminexF/src/features/crm/propertyActivityCards.runtime.test.tsx`: آزمون بازشدن جزئیات همان فایل و نبود فرم معرفی/تیکت در حالت خواندنی.
- `DESIGN.md`، همین گزارش و `docs/DEVELOPER-HANDOFF.fa.md`: تصمیم، محدودیت قاب و نتیجه تحویل.

تغییرات قدیمی مخزن متعلق به این نوبت نیستند.

## بررسی و انتقال
۲۴ آزمون در پنج فایل propertyActivityCards، inquiryIntroductionFlow، manualIntroduction، viewingActions و dateConsistency موفق شدند؛ حالت‌های قبلی جزئیات تطبیق نیز پوشش دارند. lint/build نهایی موفق (۹٫۴۸ ثانیه) ، check محیط اصلی پس از build بدون ایراد و diff-check موفق است. یک خطای lint موقت مربوط به ارسال navigate به تقویم شناسایی و با انتقال واقعی آن از CrmPages اصلاح شد؛ suppress/skip یا callback ساختگی اضافه نشده است. مرورگر طبق دستور کاربر، آزمون‌های بک‌اند و کل فرانت در این نوبت اجرا نشدند؛ آزمون خودکار تأیید دیداری نیست.

این نوبت backend، مدل، migration، داده/عکس اصلی، تنظیمات و وابستگی را تغییر نداد. فرانت و build هم‌نسخه یا ساخت در مقصد لازم است؛ commit، push و استقرار خارجی انجام نشد.

## مسیر دقیق دارایی‌های ساخت
خروجی Vite بازسازی شده؛ hash و importها ناشی از همین ساخت‌اند.

ساخته‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-Csw-9MZ8.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BmhArMZy.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-o9SArRv9.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-89pcIB81.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CrzmJcbx.js`
- `ZaminexB/static/frontend/assets/App-CuYqe5XU.js`
- `ZaminexB/static/frontend/assets/AreaChart-DOCnS0xM.js`
- `ZaminexB/static/frontend/assets/AttributesPage--SBJg1dp.js`
- `ZaminexB/static/frontend/assets/Badge-BITAvQLW.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BWA6-lYz.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BaYYPbC5.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-CSOo-drW.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DX_oXDbG.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-WHRKL2XO.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-m23CbATS.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CTsDLRUU.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BierhOav.js`
- `ZaminexB/static/frontend/assets/CrmPages-Dqt6cxCT.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CBiEq4DV.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-_OqhAuBf.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CDdiLbft.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CszAUPVw.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-_s9v-Bw7.js`
- `ZaminexB/static/frontend/assets/EmptyChart-D8jHD8zC.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-C0QX_xBC.js`
- `ZaminexB/static/frontend/assets/Input-DWouDCDj.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-nBfUzdmG.js`
- `ZaminexB/static/frontend/assets/KpiCard-Nyf8dsow.js`
- `ZaminexB/static/frontend/assets/LocationSelect-D3lynnJG.js`
- `ZaminexB/static/frontend/assets/LoginPage-CAr-By9I.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-C8gXLez5.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Cq7Q9j_T.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-D1oAH_tQ.js`
- `ZaminexB/static/frontend/assets/PageHeader-BfmOq6S-.js`
- `ZaminexB/static/frontend/assets/Pagination-MG4NGPG4.js`
- `ZaminexB/static/frontend/assets/PieChart-C54viWyW.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CBVoMGfU.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CSbSjEtl.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DdxSAOZT.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-Dq9tBiXZ.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CaAkld5x.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DJ02Wr1M.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BjeV_Rho.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DH08LYkS.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-D8LxJSbr.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DpiACcdz.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-icZscoU3.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DAoFWOnq.js`
- `ZaminexB/static/frontend/assets/RadarChart-C3DTetuO.js`
- `ZaminexB/static/frontend/assets/SelectField-DQZldzv4.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BjSg-4Tv.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BGhO2csl.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-C2Bd1PiC.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-ChNkVY2Z.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-KF0wiXJb.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-XvKWHGTt.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-D3b0zHkL.js`
- `ZaminexB/static/frontend/assets/TicketsPage-xDEXxMrQ.js`
- `ZaminexB/static/frontend/assets/YAxis-BrkHjMOG.js`
- `ZaminexB/static/frontend/assets/archive-DOIK29DX.js`
- `ZaminexB/static/frontend/assets/arrow-left-CcsUxTYV.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dt7o7R31.js`
- `ZaminexB/static/frontend/assets/building-B-kizCql.js`
- `ZaminexB/static/frontend/assets/chevron-up-BNiTmJOd.js`
- `ZaminexB/static/frontend/assets/circle-alert-DOrQq7Or.js`
- `ZaminexB/static/frontend/assets/clock-3-DAJJMU46.js`
- `ZaminexB/static/frontend/assets/clock-6jqctOrQ.js`
- `ZaminexB/static/frontend/assets/download-D8OJ2M-L.js`
- `ZaminexB/static/frontend/assets/eye-Dj1wNGN5.js`
- `ZaminexB/static/frontend/assets/funnel-DjQs9XS-.js`
- `ZaminexB/static/frontend/assets/grip-vertical-D6VsuhRu.js`
- `ZaminexB/static/frontend/assets/history-BATLT8GG.js`
- `ZaminexB/static/frontend/assets/image-B0JpdnMt.js`
- `ZaminexB/static/frontend/assets/layers-Cx3RNLm5.js`
- `ZaminexB/static/frontend/assets/leaflet-B2fxsBFD.js`
- `ZaminexB/static/frontend/assets/list-BZAsop_Z.js`
- `ZaminexB/static/frontend/assets/loader-circle-v_FMdfhT.js`
- `ZaminexB/static/frontend/assets/mail-B6-5V47T.js`
- `ZaminexB/static/frontend/assets/main-Dwai3xui.js`
- `ZaminexB/static/frontend/assets/main-dVyNxI6k.css`
- `ZaminexB/static/frontend/assets/message-square-YXiEYK4Z.js`
- `ZaminexB/static/frontend/assets/pageQuery-9HgVtG_A.js`
- `ZaminexB/static/frontend/assets/pen-BdWDf-yw.js`
- `ZaminexB/static/frontend/assets/phone-hBS3Udu5.js`
- `ZaminexB/static/frontend/assets/refresh-cw-I5bnJ2uo.js`
- `ZaminexB/static/frontend/assets/ruler-B5ZhzZw_.js`
- `ZaminexB/static/frontend/assets/search-DcL1cdkZ.js`
- `ZaminexB/static/frontend/assets/send-Dv-6tgvZ.js`
- `ZaminexB/static/frontend/assets/smartphone-BC-Jvtxi.js`
- `ZaminexB/static/frontend/assets/sparkles-zoeu2b7K.js`
- `ZaminexB/static/frontend/assets/tag-BPo865p2.js`
- `ZaminexB/static/frontend/assets/target-CyfWuFLQ.js`
- `ZaminexB/static/frontend/assets/trash-2-qdMQPSZK.js`
- `ZaminexB/static/frontend/assets/upload-D9H5xzhU.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BwnTCv6L.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DRjqwdUV.js`
- `ZaminexB/static/frontend/assets/useRoles-CtyRdbf_.js`
- `ZaminexB/static/frontend/assets/user-round-DBPDsjca.js`
- `ZaminexB/static/frontend/assets/x-2pCb_Hgj.js`

حذف‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-UXSK62yb.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CoyEgBWG.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CEH4iisv.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BNNIBW-L.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B38-29Ko.js`
- `ZaminexB/static/frontend/assets/App-CVlFzVio.js`
- `ZaminexB/static/frontend/assets/AreaChart-BedvgPZr.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BYZwQgRU.js`
- `ZaminexB/static/frontend/assets/Badge-ppcT8kC7.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-Dch9Ystj.js`
- `ZaminexB/static/frontend/assets/CityCombobox-B9w3YPY8.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Dw8T6n7g.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-B-MsxudD.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DjW6wkPQ.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BJs6jT8A.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CWHBpQ-8.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DWCjC_UW.js`
- `ZaminexB/static/frontend/assets/CrmPages-CnnRwK-w.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CBWXNPTh.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-BUKgTswm.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-L5sTXaLr.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CRHoXvgE.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C7vf6FUg.js`
- `ZaminexB/static/frontend/assets/EmptyChart-B6Cxf0N7.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-GTct1Iww.js`
- `ZaminexB/static/frontend/assets/Input-CW1aZP5K.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BvPYUOef.js`
- `ZaminexB/static/frontend/assets/KpiCard-D44kxASk.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DIX97m5Y.js`
- `ZaminexB/static/frontend/assets/LoginPage-ieKxp78d.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-D1EUotie.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-6GAII5JH.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DCn8lnTL.js`
- `ZaminexB/static/frontend/assets/PageHeader-Cxtagqjd.js`
- `ZaminexB/static/frontend/assets/Pagination-Sch4H3TV.js`
- `ZaminexB/static/frontend/assets/PieChart-TlERiwLr.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-qHFtIeCY.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CGnBvzEC.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BoAQbFRx.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DNgUqWnq.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-D25Hjxbt.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-D2IcMZJx.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-cJmNkqwt.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Bhix-ybt.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DxXeiOaG.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-mqwausug.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BFpEwtRw.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-ZpoulPyO.js`
- `ZaminexB/static/frontend/assets/RadarChart-CoWvyJag.js`
- `ZaminexB/static/frontend/assets/SelectField-8rJKNRTw.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Ir5d_epG.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BJvJKOvk.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-uDP83BOv.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Cyccszao.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-B8j4YA-p.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-tPyExsAl.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-oUlii5Di.js`
- `ZaminexB/static/frontend/assets/TicketsPage-7UQKKuD7.js`
- `ZaminexB/static/frontend/assets/YAxis-JloGaPAJ.js`
- `ZaminexB/static/frontend/assets/archive-CBG5p-hr.js`
- `ZaminexB/static/frontend/assets/arrow-left-Cw_MLHRl.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BMU8j98f.js`
- `ZaminexB/static/frontend/assets/building-DP5TSfeP.js`
- `ZaminexB/static/frontend/assets/chevron-up-Dh5jsJnB.js`
- `ZaminexB/static/frontend/assets/circle-alert-OijYdx6X.js`
- `ZaminexB/static/frontend/assets/clock-3-EQMTrExa.js`
- `ZaminexB/static/frontend/assets/clock-CsCvOjox.js`
- `ZaminexB/static/frontend/assets/download-B06v-xF2.js`
- `ZaminexB/static/frontend/assets/eye-asWhTFMQ.js`
- `ZaminexB/static/frontend/assets/funnel-q7cVV0xh.js`
- `ZaminexB/static/frontend/assets/grip-vertical-LaeNJa5F.js`
- `ZaminexB/static/frontend/assets/history-B04RwvBf.js`
- `ZaminexB/static/frontend/assets/image-DG3R6zRW.js`
- `ZaminexB/static/frontend/assets/layers-BlGwVQkU.js`
- `ZaminexB/static/frontend/assets/leaflet-DHZUHheT.js`
- `ZaminexB/static/frontend/assets/list-CTu2XjaC.js`
- `ZaminexB/static/frontend/assets/loader-circle-BfjXneGv.js`
- `ZaminexB/static/frontend/assets/mail-ZOZcSwn1.js`
- `ZaminexB/static/frontend/assets/main-Cl8IQC6c.js`
- `ZaminexB/static/frontend/assets/main-IvRJIuwB.css`
- `ZaminexB/static/frontend/assets/message-square-Bkjbpb7j.js`
- `ZaminexB/static/frontend/assets/pageQuery-BXTXUSaN.js`
- `ZaminexB/static/frontend/assets/pen-Pe9Sfmwz.js`
- `ZaminexB/static/frontend/assets/phone-DRnfTjud.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CgFFtKgA.js`
- `ZaminexB/static/frontend/assets/ruler-BHiQmi-S.js`
- `ZaminexB/static/frontend/assets/search-BZxac7gF.js`
- `ZaminexB/static/frontend/assets/send-L-y8w8oi.js`
- `ZaminexB/static/frontend/assets/smartphone-ByNNijx2.js`
- `ZaminexB/static/frontend/assets/sparkles-DhJvR0Dp.js`
- `ZaminexB/static/frontend/assets/tag-LxMYjqiB.js`
- `ZaminexB/static/frontend/assets/target-CC4ARhRq.js`
- `ZaminexB/static/frontend/assets/trash-2-BxRU9NXX.js`
- `ZaminexB/static/frontend/assets/upload-BSvcGW32.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-3BF2zmO8.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B4AKxR-5.js`
- `ZaminexB/static/frontend/assets/useRoles-CTgCytlR.js`
- `ZaminexB/static/frontend/assets/user-round-DcLQPsvY.js`
- `ZaminexB/static/frontend/assets/x-BMXg_rmm.js`

ویرایش‌شده:
- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
