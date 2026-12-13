# اصلاح اشخاص، مهلت کارشناسی و عرضه — ۲ نوامبر ۲۰۲۶

این گزارش فقط تغییرات همین نوبت را ثبت می‌کند؛ تغییرات فراوان قبلی مخزن به این نوبت نسبت داده نمی‌شوند.

## خواسته و رفتار

ثبت شخص از ستون دائمی به دکمه «شخص جدید» و سپس مودال همان صفحه منتقل شد؛ ثبت موفق مودال را می‌بندد و همان شخص را انتخاب می‌کند. شماره کوتاه/حروف‌دار در ایجاد و ویرایش فرم رد می‌شود و سرور هم قالب شماره کامل ایران (موبایل یا ثابت، با پیش‌شماره) را کنترل می‌کند؛ ارقام فارسی/عربی و پیش‌شماره بین‌المللی ایران پذیرفته می‌شوند. این کنترل قالب است، نه اثبات مالکیت یا فعال‌بودن شماره. داده‌های قدیمی پاک یا بازنویسی نشدند.

کارشناس پرونده ملک حق درخواست تمدید یا انصراف ندارد. فرم انصراف قبلاً حذف شده بود ولی مسیر مستقیم سرور هنوز درخواست را می‌پذیرفت؛ اکنون درخواست انصراف جدید پرونده ملک در سرور نیز رد می‌شود. سوابق تاریخی و گردش مستقل متقاضی در این تغییر حذف نشده‌اند.

بعد از موعد دقیق کارشناسی، ذخیره و تکمیل در سرور قفل می‌شود و فرم جزئیات بدون ویرایش همراه راهنمای تماس با مدیر نشان می‌دهد. مدیر می‌تواند با مسیر موجود تمدیدِ تأییدشده یا تغییر کارشناس و موعد آینده کار را باز کند. برچسب «مهلت کارشناسی گذشته» در کارت، جدول و جزئیات اضافه شد؛ «راکد» در مرحله کارشناسی از موعد می‌آید و نه سه روز بی‌تغییری. نمایش فایل‌های عرضه مرتبط با ملک پرونده به مشاهده پرونده افزوده شد، برای مشاور نیز در حوزه دسترسی سرور. خطای دریافت مستقل نمایش داده می‌شود.

اولین عرضه در مرحله پنجم پیش‌فرض پیش‌نویس است و ذخیره آن پیام عدم نمایش در اکسپلور دارد. انتخاب فعال یا انتشار/فعال‌سازی فایل موجود نیازمند تأیید در مودال است. نوع معامله اولیه ملک از نوع معامله فایل‌های مستقل عرضه با برچسب و توضیح جدا شد؛ داده تاریخی معامله تغییر نکرد. مراحل ملک پنج‌گانه باقی‌اند.

## فایل‌های سورس و دلیل

- `ZaminexF/src/features/crm/pages/ContactsPage.tsx`: مودال ساخت، انتخاب نتیجه موفق و خطای فارسی شماره در ساخت/ویرایش.
- `ZaminexF/src/features/crm/sharedContacts.runtime.test.tsx`: آزمون مودال، ذخیره، انصراف انتخاب شماره مشترک، رد شماره کوتاه و پذیرش رقم فارسی.
- `ZaminexB/apps/crm/phones.py`: کنترل قالب شماره کامل.
- `ZaminexB/apps/crm/serializers.py`: اعمال کنترل در شماره‌های اشخاص.
- `ZaminexB/apps/crm/tests/test_contact_phone_validation.py` (جدید): شماره‌های معتبر/نامعتبر و منع انصراف ملک.
- `ZaminexB/apps/crm/services/__init__.py`: رد درخواست انصراف جدید پرونده ملک در سرور.
- `ZaminexB/apps/crm/services/supply_workflow.py`: کنترل موعد ذخیره و تکمیل کارشناسی روی پرونده قفل‌شده.
- `ZaminexB/apps/crm/tests/test_appraisal_deadline.py` (جدید): آزمون کنترل قفل پیش از نوشتن با بدل دریافت پرونده؛ آزمون مستقیم بدنه سرویس برای استقلال از اتصال دیتابیس.
- `ZaminexB/apps/crm/tests/test_supply_pipeline.py`: آزمون API قفل موعد، عدم تغییر داده، بازشدن با تمدید مدیر و تغییر کارشناس روی PostgreSQL مستقل.
- `ZaminexF/src/features/crm/components/AppraisalDeadline.tsx` (جدید): برچسب و پایش موعد در صفحه باز.
- `ZaminexF/src/features/crm/components/AppraisalDeadline.test.tsx` (جدید): مرز نمایش برچسب در مراحل و موعدها.
- `ZaminexF/src/features/crm/components/CaseListings.tsx` (جدید): فهرست فقط‌خواندنی عرضه‌های همان ملک و جزئیات فایل، با دریافت/خطا/تلاش مجدد.
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: نمایش موعد، برچسب و عرضه‌ها در پرونده.
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`: قفل رابط کارشناسی منقضی، پیش‌فرض پیش‌نویس و تأیید انتشار.
- `ZaminexF/src/features/crm/lib/supplyDomain.ts`: هماهنگی راکد کارشناسی با موعد.
- `ZaminexF/src/features/crm/supplyPipeline.test.tsx`: عدم راکدشدن پیش از موعد به علت بی‌تغییری.
- `ZaminexF/src/features/crm/PropertyRegisterAssignment.runtime.test.tsx`: قفل کارشناسی منقضی و نمایش عرضه به مشاور.
- `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx`: پیش‌نویس و الزام تأیید انتشار.
- `ZaminexF/src/features/properties/pages/PropertyDetail.tsx`: توضیح تفاوت نوع معامله اولیه ملک و عرضه‌ها.
- `DESIGN.md`: قواعد تصمیم نهایی؛ `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل؛ همین گزارش تفصیلی (جدید).

## بررسی و انتقال

اجرای کامل فرانت در این نقطه ۵۱۶ آزمون در ۵۶ فایل موفق بود؛ تغییرات تکمیلی بعدی و نتیجه نهایی جدا در سند تحویل ثبت می‌شوند. ۵۴ آزمون متمرکز نیز موفق بود. آزمون‌های جدید شماره و قفل پیش از اصلاح شکست خوردند. در اجرای ۳۳ آزمون بک‌اند، ۳۱ آزمون شامل گردش واقعی قفل/تمدید/ارجاع موفق بود؛ دو شکست مربوط به ورود بدنه آزمون SimpleTestCase به transaction بود و با اجرای صریح بدنه سرویس در آزمون واحد اصلاح شد؛ نتیجه اجرای مجدد جدا ثبت می‌شود. پایگاه PostgreSQL موقت هشدار قدیمی locale دارد. داده اصلی برای تست استفاده نشده است.

مرورگر طبق دستور کاربر اجرا نشده و تأیید دیداری ادعا نمی‌شود. دیتابیس اصلی، مهاجرت، تنظیمات و وابستگی تغییر نکردند. سورس حذف نشده است. انتقال بک‌اند و فرانت هم‌نسخه، ساخت مجدد یا انتقال خروجی ساخت و reload سرویس بک‌اند لازم است. commit، push یا استقرار خارجی انجام نشده است. build تمام وضعیت جاری سورس را بسته‌بندی می‌کند.

## مسیر دقیق تغییرات خروجی ساخت تا این نقطه

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-VPePBIbu.js`
- `ZaminexB/static/frontend/assets/ActionMenu-15-QLhQi.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DtO1DrNE.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DOsH5-3x.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-8DAMc5vJ.js`
- `ZaminexB/static/frontend/assets/App-CPOHfmIM.js`
- `ZaminexB/static/frontend/assets/AreaChart-dKXagUng.js`
- `ZaminexB/static/frontend/assets/AttributesPage-ukkEG7N0.js`
- `ZaminexB/static/frontend/assets/Badge-D55_nmc5.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-C6nlNsou.js`
- `ZaminexB/static/frontend/assets/CityCombobox-xQ1oI_TB.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Bjru8VTW.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CYfOKlZv.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DuMeVab9.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-eCo7WqLu.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DLvmexjV.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BXJHh_rQ.js`
- `ZaminexB/static/frontend/assets/CrmPages-NF-fwK5i.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-fNyjAPfP.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DQB02WFx.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BFMKKspy.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BXSirESZ.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DHksDgbZ.js`
- `ZaminexB/static/frontend/assets/EmptyChart-D3ITrNPi.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DxyJZZrX.js`
- `ZaminexB/static/frontend/assets/Input-7kgb_uuI.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CenafE8h.js`
- `ZaminexB/static/frontend/assets/KpiCard-wBnKRuTU.js`
- `ZaminexB/static/frontend/assets/LocationSelect-r3md3pcD.js`
- `ZaminexB/static/frontend/assets/LoginPage-GrWtE63G.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CAiJrmf7.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BJmNcUxf.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DX5teNil.js`
- `ZaminexB/static/frontend/assets/PageHeader-Iyq3IwCH.js`
- `ZaminexB/static/frontend/assets/Pagination-BOvZyTBH.js`
- `ZaminexB/static/frontend/assets/PieChart-Cazq2o9Y.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-ByFw5xLB.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-BbfziyBZ.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Bbacf7TF.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-D1euPL4G.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Xct1IK19.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-Bv4-V8Kg.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BSS02b4Y.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CEoOUgF5.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DG67qROD.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Cc___yTL.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-Cgu--uhB.js`
- `ZaminexB/static/frontend/assets/RadarChart-CxaApvre.js`
- `ZaminexB/static/frontend/assets/SelectField-BwG5thX3.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DcD6rBPJ.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Cyl5loV5.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CjdtuQd5.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CWvuMo_M.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BpLiI80z.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CxcAcNDD.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-O8oLgJGp.js`
- `ZaminexB/static/frontend/assets/TicketsPage-4fg6_YpS.js`
- `ZaminexB/static/frontend/assets/YAxis-BugoDa7F.js`
- `ZaminexB/static/frontend/assets/archive-Cnq2tI5Y.js`
- `ZaminexB/static/frontend/assets/arrow-left-BiItanr9.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BxDN-80I.js`
- `ZaminexB/static/frontend/assets/building-Ce0qQhiX.js`
- `ZaminexB/static/frontend/assets/chevron-up-C9ULQQn1.js`
- `ZaminexB/static/frontend/assets/circle-alert-Bhn73xeX.js`
- `ZaminexB/static/frontend/assets/clock-3-CtIeM0Zt.js`
- `ZaminexB/static/frontend/assets/clock-Bi8O_Rs1.js`
- `ZaminexB/static/frontend/assets/download-Cud_xfx3.js`
- `ZaminexB/static/frontend/assets/eye-m8wfLskY.js`
- `ZaminexB/static/frontend/assets/funnel-haY-SdFw.js`
- `ZaminexB/static/frontend/assets/grip-vertical-3xD2YdPH.js`
- `ZaminexB/static/frontend/assets/history-bSUuHFjb.js`
- `ZaminexB/static/frontend/assets/image-BvzDBl3d.js`
- `ZaminexB/static/frontend/assets/index-CBGBCY-g.js`
- `ZaminexB/static/frontend/assets/layers-CCh4MDxQ.js`
- `ZaminexB/static/frontend/assets/leaflet-DET-bkWE.js`
- `ZaminexB/static/frontend/assets/list-BgIC64pl.js`
- `ZaminexB/static/frontend/assets/loader-circle-B2dxEFDh.js`
- `ZaminexB/static/frontend/assets/mail-DkpXySlv.js`
- `ZaminexB/static/frontend/assets/main-35qeVgD-.js`
- `ZaminexB/static/frontend/assets/message-square-DiQDNDqn.js`
- `ZaminexB/static/frontend/assets/pageQuery-TZ4cbb0l.js`
- `ZaminexB/static/frontend/assets/pen-DVux5paj.js`
- `ZaminexB/static/frontend/assets/phone-6vT-YEgx.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CqWKswiO.js`
- `ZaminexB/static/frontend/assets/ruler-CcZGSWri.js`
- `ZaminexB/static/frontend/assets/search-D7Hn2T_h.js`
- `ZaminexB/static/frontend/assets/send-BiO_Wk_U.js`
- `ZaminexB/static/frontend/assets/smartphone-B6BI_fAg.js`
- `ZaminexB/static/frontend/assets/sparkles-CPynwgJe.js`
- `ZaminexB/static/frontend/assets/tag-D3scCX6M.js`
- `ZaminexB/static/frontend/assets/target-B2mnrobL.js`
- `ZaminexB/static/frontend/assets/trash-2-DJs_9tQY.js`
- `ZaminexB/static/frontend/assets/upload-B5kMJ7Wr.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BmaTu2d5.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CUqK8YtP.js`
- `ZaminexB/static/frontend/assets/useRoles-RIz0BH3I.js`
- `ZaminexB/static/frontend/assets/user-round-W4J4kAja.js`
- `ZaminexB/static/frontend/assets/x-DrS9cBDR.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-CogHK1yx.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CoW0BDXH.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-5ggguRlf.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CgXzzPe2.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B3boYZTo.js`
- `ZaminexB/static/frontend/assets/App-Cuk9XKD9.js`
- `ZaminexB/static/frontend/assets/AreaChart-k_OzPQK5.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DN_6lTRS.js`
- `ZaminexB/static/frontend/assets/Badge-DsGmCqYQ.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CDUBwLKs.js`
- `ZaminexB/static/frontend/assets/CityCombobox-C9bBDjJp.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-D26okhXv.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DzGipvhm.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-oE_Gd2GQ.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DySFPFOC.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CwSgSEkH.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-x0WkMSDq.js`
- `ZaminexB/static/frontend/assets/CrmPages-DBCalhef.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DbECTtfV.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CtDKu1EC.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-Bhbj_pEk.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CVrRFRki.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BcYJTzhb.js`
- `ZaminexB/static/frontend/assets/EmptyChart-jt5aCQ_t.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CIv0DQeE.js`
- `ZaminexB/static/frontend/assets/Input-BQjcf2y8.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-Blfs3tCJ.js`
- `ZaminexB/static/frontend/assets/KpiCard-Bu5xsUid.js`
- `ZaminexB/static/frontend/assets/LocationSelect-D8nV0Xlk.js`
- `ZaminexB/static/frontend/assets/LoginPage-BjpPfz9m.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CJO9ZqlK.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-DJbZyzqq.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Cd7oDauL.js`
- `ZaminexB/static/frontend/assets/PageHeader-BxZTL-yX.js`
- `ZaminexB/static/frontend/assets/Pagination-C1AgVH_Y.js`
- `ZaminexB/static/frontend/assets/PieChart-YT76Q00m.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-C5ajkIR5.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CuNRdhX7.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-C8m4FQ55.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DmgkL2iT.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Cug719q9.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-C_7XHZ58.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-PLjOc-aO.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-B_ovklCD.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-C1dy0Aek.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-D5NY0_kx.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BnlUYLc9.js`
- `ZaminexB/static/frontend/assets/RadarChart-B5dCME46.js`
- `ZaminexB/static/frontend/assets/SelectField-BSWlgajX.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DnrJvizk.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Cuf8QH2F.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Ci8a8xmR.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CRwEMbkN.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DYfodHUD.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BaV94Han.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BVflUkhR.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DwgW6HVD.js`
- `ZaminexB/static/frontend/assets/YAxis-BdW4e-p_.js`
- `ZaminexB/static/frontend/assets/archive-Bg0kuEdU.js`
- `ZaminexB/static/frontend/assets/arrow-left-B00nA7Sy.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CnIbmQLX.js`
- `ZaminexB/static/frontend/assets/building-DT9uVk4-.js`
- `ZaminexB/static/frontend/assets/chevron-up-BrwF88z3.js`
- `ZaminexB/static/frontend/assets/circle-alert-D8gJnGQb.js`
- `ZaminexB/static/frontend/assets/clock-3-BTcNXp7t.js`
- `ZaminexB/static/frontend/assets/clock-ElZBgFA2.js`
- `ZaminexB/static/frontend/assets/download-BtwGqAxD.js`
- `ZaminexB/static/frontend/assets/eye-BqrL8Lvj.js`
- `ZaminexB/static/frontend/assets/funnel-CBnNufqe.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CyApqTtZ.js`
- `ZaminexB/static/frontend/assets/history-dg34jULd.js`
- `ZaminexB/static/frontend/assets/image-z46vPxKN.js`
- `ZaminexB/static/frontend/assets/index-Cj35YzRo.js`
- `ZaminexB/static/frontend/assets/layers-BeeblrZ5.js`
- `ZaminexB/static/frontend/assets/leaflet-D8K5ahm5.js`
- `ZaminexB/static/frontend/assets/list-B3tv8zi7.js`
- `ZaminexB/static/frontend/assets/loader-circle-C8HKwPw1.js`
- `ZaminexB/static/frontend/assets/mail-ASF7mMLb.js`
- `ZaminexB/static/frontend/assets/main-CuScQpiz.js`
- `ZaminexB/static/frontend/assets/message-square-DHCCdc4W.js`
- `ZaminexB/static/frontend/assets/pageQuery-DyqGKkRN.js`
- `ZaminexB/static/frontend/assets/pen-D06fnzPI.js`
- `ZaminexB/static/frontend/assets/phone-Yyd_-NKh.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DT6nQ8Ms.js`
- `ZaminexB/static/frontend/assets/ruler-ChFple2X.js`
- `ZaminexB/static/frontend/assets/search-C1vAQTDM.js`
- `ZaminexB/static/frontend/assets/send-B_mCK1c4.js`
- `ZaminexB/static/frontend/assets/smartphone-B0cG3gtp.js`
- `ZaminexB/static/frontend/assets/sparkles-BNkYdloY.js`
- `ZaminexB/static/frontend/assets/tag-CbAuX7uS.js`
- `ZaminexB/static/frontend/assets/target-BfkwPUl9.js`
- `ZaminexB/static/frontend/assets/trash-2-DrwkFOmj.js`
- `ZaminexB/static/frontend/assets/upload-BqpqkVQu.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-C6FKk_Il.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-KvIWhp_f.js`
- `ZaminexB/static/frontend/assets/useRoles-Ca1RhBtR.js`
- `ZaminexB/static/frontend/assets/user-round-DiCGUvDN.js`
- `ZaminexB/static/frontend/assets/x-BhszgV6Z.js`

