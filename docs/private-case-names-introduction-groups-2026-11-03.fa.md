# نام شخصی پرونده و گروه‌بندی معرفی‌ها — ۳ نوامبر ۲۰۲۶

خواسته نهایی کاربر: همه معرفی‌ها یا به تفکیک پرونده؛ نام نمایشی خصوصی برای هر کاربر در درخواست و ثبت ملک، با حفظ شماره اصلی. پیش از این نام خصوصی وجود نداشت و معرفی‌ها تنها فهرست تخت بودند. اکنون هر کاربرِ دارای دسترسی می‌تواند پس از ثبت پرونده نام خودش را ثبت، ویرایش یا با ذخیره کادر خالی حذف کند. نام دیگران به مدیر هم داده نمی‌شود؛ مالک از نشست تعیین می‌شود و API پارامتر کاربر نمی‌پذیرد. عنوان شخصی در کارت‌ها دیده و در جست‌وجوی سمت سرور قابل یافتن است؛ کد اصلی و اطلاعات اصلی دست‌نخورده است. نام خصوصی در زمان ثبت اولیه هنوز پرونده ندارد و دکمه پس از ثبت در دسترس است. نام‌گذاری، وضعیت/مرحله و نسخه workflow را تغییر نمی‌دهد.

## مسیرهای تغییر همین نوبت

- `ZaminexB/apps/crm/models.py`: مدل نام شخصی با مالک کاربر، فقط یکی از دو پرونده و قید یکتایی هر کاربر/پرونده.
- `ZaminexB/apps/crm/migrations/0017_personal_case_name.py`: ایجاد جدول و قیود؛ محلی اعمال شد.
- `ZaminexB/apps/crm/views.py`: اکشن personal-name با بررسی دسترسی، مالک از نشست و اعتبارسنجی؛ annotation نام همان کاربر و جست‌وجوی آن.
- `ZaminexB/apps/crm/serializers.py`: فیلد فقط خواندنی personal_name برای دو نوع پرونده؛ پاسخ workflow هم فقط نام کاربر درخواست‌کننده.
- `ZaminexB/apps/crm/tests/test_personal_case_names.py`: جدایی نام کاربران، جست‌وجو، حذف، ثبات کد، منع دسترسی و ورودی نامعتبر برای دو نوع پرونده.
- `ZaminexF/src/features/crm/components/PersonalCaseNameButton.tsx`: مودال مشترک ثبت/ویرایش/حذف نام خصوصی با توضیح شماره اصلی و خطای قابل مشاهده.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: دو نمای همه و گروه‌بندی پرونده با نام متقاضی، کد و تعداد معرفی؛ حفظ فیلترهای جاری.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: نمایش عنوان شخصی در کارت با حفظ نام متقاضی و شماره؛ دکمه در جزئیات.
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: عنوان شخصی کارت و جزئیات، دکمه ویرایش نام.
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`: دکمه نام در نوار پرونده ثبت‌شده و نمایش نام با حفظ شماره.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: دکمه و نمایش نام شخصی روی پرونده ثبت‌شده.
- `ZaminexF/src/features/crm/lib/supplyDomain.ts`: نوع personal_name اختیاری روی PropertyCaseRecord.
- `ZaminexF/src/features/crm/personalCaseName.runtime.test.tsx`: آزمون ذخیره واقعی از مودال و حفظ شماره اصلی.
- `ZaminexF/src/features/crm/standaloneIntroductions.runtime.test.tsx`: آزمون رفت‌وبرگشت نمای تفکیک پرونده و همه.
- `DESIGN.md`: ثبت نام خصوصی بدون جایگزینی شناسه اصلی و گروه‌بندی معرفی.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود ثبت تحویل.
- `docs/private-case-names-introduction-groups-2026-11-03.fa.md`: همین گزارش تفصیلی.

## بررسی و انتقال

۲۰ آزمون فرانت در سه فایل و دو آزمون بک‌اند موفق؛ آزمون‌های بک‌اند هر دو نوع پرونده را پوشش می‌دهند. lint/build نهایی موفق (۹٫۵۴ ثانیه)، check بدون ایراد، migration محلی موفق؛ بررسی نبود migration اضافه و diff-check فایل‌های اصلی اجرا شد. آزمون مرورگر و کل مجموعه‌ها اجرا نشدند. هشدار locale/pg_trgm در دیتابیس آزمون وجود داشت و به این قابلیت مربوط نیست. تغییرات قبلی مخزن به این نوبت نسبت داده نمی‌شوند.

در مقصد backend و frontend هم‌نسخه منتقل، migration 0017 اجرا، backend reload و build منتقل یا ساخته شود. وابستگی و تنظیمات جدید ندارد. داده کاربران قبلی و کدهای اصلی تغییر نکردند؛ جدول نام شخصی افزوده شد. commit/push/استقرار خارجی انجام نشد.

## دارایی‌های تولیدشده ساخت نهایی

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
- `ZaminexB/static/frontend/assets/AIDescription-CE3F2RLr.js`
- `ZaminexB/static/frontend/assets/ActionMenu-hQkh8auM.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CJO5t9Zz.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-WM6AnE7a.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CTzoNcBz.js`
- `ZaminexB/static/frontend/assets/App-6c2rJCTZ.js`
- `ZaminexB/static/frontend/assets/AreaChart-CQLyZyNp.js`
- `ZaminexB/static/frontend/assets/AttributesPage-kUGvRteI.js`
- `ZaminexB/static/frontend/assets/Badge-BrvlUiIT.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-06-wbY4f.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CRvRs1lr.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BVvIHqgF.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-PEKTnfJd.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-I1S0N2kq.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-mgqotsw1.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-9ZqBYRA8.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BJTxhDCG.js`
- `ZaminexB/static/frontend/assets/CrmPages-BmYeatkY.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CKU4cMD-.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CzL2LU82.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BBXA-N3y.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CwHOul12.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-Df732gRr.js`
- `ZaminexB/static/frontend/assets/EmptyChart-B2Bee77a.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-Cwr8c0zy.js`
- `ZaminexB/static/frontend/assets/IRAN-Rounded-D2Kyv3j2.ttf`
- `ZaminexB/static/frontend/assets/IRAN-Rounded-ZboYwLJ5.woff`
- `ZaminexB/static/frontend/assets/IRAN-Rounded-riRwvuG0.eot`
- `ZaminexB/static/frontend/assets/Input-R0nM1qP3.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-D9rBXRM1.js`
- `ZaminexB/static/frontend/assets/KpiCard-CKPIePZP.js`
- `ZaminexB/static/frontend/assets/LocationSelect-X2ZeZAbN.js`
- `ZaminexB/static/frontend/assets/LoginPage-C4K6NriJ.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-C-jM3PR8.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-B11t-hJf.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BAb5FB09.js`
- `ZaminexB/static/frontend/assets/PageHeader-ksY7DOck.js`
- `ZaminexB/static/frontend/assets/Pagination-EpZ5PZud.js`
- `ZaminexB/static/frontend/assets/PieChart-BwlLEtbm.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-NWiWsUWX.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-BEsdhQy2.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DNJsvpBb.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BgZDIKDS.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CCZPy6uC.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-B3UeqDKo.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BjhsL_cS.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CZlHU3jl.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-krcg2LKQ.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DJOkl7Sj.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BZxMAvu7.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CXKm-Z8b.js`
- `ZaminexB/static/frontend/assets/RadarChart-CLQv0TPt.js`
- `ZaminexB/static/frontend/assets/SelectField-D-0iaL74.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BP2d4Y1D.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CtFsFgoC.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CItPFqQu.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BIXH40oP.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-Cq3FKGrr.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CfoT22-L.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-B5v0sPeU.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CyeC6UTE.js`
- `ZaminexB/static/frontend/assets/Time24Input-Djj4b2CR.js`
- `ZaminexB/static/frontend/assets/YAxis-DFK08FL9.js`
- `ZaminexB/static/frontend/assets/archive-CGnz5q5z.js`
- `ZaminexB/static/frontend/assets/arrow-left-DSQXQVld.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CjjYSVdW.js`
- `ZaminexB/static/frontend/assets/building-BeoAoz5w.js`
- `ZaminexB/static/frontend/assets/chevron-up-Cad5DlJR.js`
- `ZaminexB/static/frontend/assets/circle-alert-1vzr8fu9.js`
- `ZaminexB/static/frontend/assets/clock-3-BzIVYQ4a.js`
- `ZaminexB/static/frontend/assets/clock-Brn-dP0I.js`
- `ZaminexB/static/frontend/assets/constants-DzYkPT1g.js`
- `ZaminexB/static/frontend/assets/consultantColors-DGyzCnBA.js`
- `ZaminexB/static/frontend/assets/download-CHI5_I-F.js`
- `ZaminexB/static/frontend/assets/eye-DpuOJ--s.js`
- `ZaminexB/static/frontend/assets/funnel-DlQs1QXg.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DRAMteEQ.js`
- `ZaminexB/static/frontend/assets/history-Cd2-g7Td.js`
- `ZaminexB/static/frontend/assets/image-C_nBn-OR.js`
- `ZaminexB/static/frontend/assets/jdate-fJPPaTJa.js`
- `ZaminexB/static/frontend/assets/layers-qobFirUc.js`
- `ZaminexB/static/frontend/assets/leaflet-CIGW-MKW.css`
- `ZaminexB/static/frontend/assets/leaflet-DUng7cYw.js`
- `ZaminexB/static/frontend/assets/list-D6tzFTHp.js`
- `ZaminexB/static/frontend/assets/loader-circle-bVyJKW9H.js`
- `ZaminexB/static/frontend/assets/mail-DZKNAp9y.js`
- `ZaminexB/static/frontend/assets/main-COR9QPfv.js`
- `ZaminexB/static/frontend/assets/main-XtipOzc6.css`
- `ZaminexB/static/frontend/assets/message-square-BFe4Ikv-.js`
- `ZaminexB/static/frontend/assets/pageQuery-DkZMANv3.js`
- `ZaminexB/static/frontend/assets/pen-CgznuKnU.js`
- `ZaminexB/static/frontend/assets/phone-CFKcnwYd.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CgnOGAwA.js`
- `ZaminexB/static/frontend/assets/ruler-BVa-S58n.js`
- `ZaminexB/static/frontend/assets/search-SkcZF4pb.js`
- `ZaminexB/static/frontend/assets/send-Cj-xBZ_t.js`
- `ZaminexB/static/frontend/assets/smartphone-OajLViuN.js`
- `ZaminexB/static/frontend/assets/sparkles-DX2ehT4Z.js`
- `ZaminexB/static/frontend/assets/tag-BNoa19na.js`
- `ZaminexB/static/frontend/assets/target-CG7PBIfp.js`
- `ZaminexB/static/frontend/assets/trash-2-D86tqQ3i.js`
- `ZaminexB/static/frontend/assets/upload-CiJyN3Ce.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-D6_bf5hm.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BRQiidOG.js`
- `ZaminexB/static/frontend/assets/useRoles-D-0GLfDM.js`
- `ZaminexB/static/frontend/assets/user-round-CfnQO1hh.js`
- `ZaminexB/static/frontend/assets/x-Cwj0JzMy.js`
