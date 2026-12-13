# وضعیت کار کارشناسی، کارت‌های ثابت و حذف ساخت فایل مستقل — ۲ نوامبر ۲۰۲۶

## خواسته‌ها و قبل/بعد

کاربر گزارش داد کارشناسی ثبت نهایی شده ولی کار آن خودکار تمام نشده؛ سپس تعیین کرد از زمان ارجاع، کار کارشناسی باید در حال انجام باشد و فهرست/تخته/کارهای من بررسی شوند. همچنین جای نشان و عنوان کارت‌های متقاضی را ناهماهنگ دید و قالب ثابت خواست؛ در ادامه حذف کامل بخش مستقل ساخت فایل در پنل را خواست.

کار کارشناسی جدید هنگام ارجاع ملک IN_PROGRESS و از نوع SITE_VISIT با ارتباط property_case است. کارهای دیگرِ make_task پیش‌فرض PENDING قبلی خود را حفظ می‌کنند. ذخیره workspace یا پیش‌نویس—even is_complete—به‌تنهایی وظیفه را نمی‌بندد؛ پس از اعتبارسنجی و ثبت نهایی submit_property_for_review و تأیید خودکار، فقط کار تولیدشده کارشناسی همین مسئول/پرونده با عنوان دقیق «کارشناسی ملک {code}» یا «کارشناسی مجدد {code}» تکمیل می‌شود. پیگیری دستی دیگری در همان پرونده تمام نمی‌شود. سازگاری کار قدیمیِ بدون ارتباط فقط با عنوان دقیق، مسئول همین پرونده، نبود inquiry و property سازگار/خالی محدود است؛ جست‌وجوی آزاد contains برای تکمیل استفاده نشده است.

تکمیل در همان تراکنش جریان پرونده است و Task.save وضعیت و completed_at و updated_at را ثبت می‌کند تا رویداد سابقه نیز ساخته شود؛ actor واقعی ثبت‌کننده به‌طور موقت bind و سپس بازگردانده می‌شود. کارهای قبلاً انجام‌شده دوباره تکمیل یا سابقه‌سازی نمی‌شوند. پذیرش ارجاع قدیمی ملک، کار کارشناسی را در حال انجام می‌کند نه انجام‌شده. تغییر مسئول کار باز قبلی را لغو و کار مسئول تازه را در حال انجام می‌سازد؛ بازگشایی کار جدا کارشناسی مجدد با ارتباط پرونده و وضعیت IN_PROGRESS می‌سازد، کار تکمیل‌شده قبلی حفظ است.

در summary وظایف، کار لغوشده از overdue خارج شد تا مانند مدل و رابط، فقط PENDING/IN_PROGRESS عقب‌افتاده باشند. یک ایراد مستقل فهرست/تخته هم رفع شد: نتیجه درخواست فیلتر وضعیت/تاریخ فهرست، دیگر tasks مشترک تخته و تقویم را جایگزین نمی‌کند؛ فهرست نتیجه خودش را می‌گیرد و مجموعه کامل مجاز برای دو نمای دیگر حفظ می‌شود. دامنه مجوز کاربران تغییر نکرده است.

## اصلاح محدود داده محلی

خواندن فقط‌خواندنی نشان داد تنها کار باز کارشناسی این محیط Task 40 با property_case 15 بود؛ پرونده COMPLETED، کارشناسی is_complete، ملک APPROVED و بررسی تأییدشده با ثبت‌کننده مطابق مسئول واقعی داشت. پس از همین تطبیق، داخل transaction و با helper محدود، **فقط کار ۴۰** از PENDING به COMPLETED اصلاح شد و completed_at از زمان تأیید واقعی بررسی ۴ گرفته شد. رویداد سابقه به‌صورت عادی ساخته شد. اطلاعات خود ملک، مبلغ، درخواست یا سوابق قدیمی بازنویسی نشدند. این یک اصلاح وضعیت داده در محیط محلی است و نباید روی شناسه ۴۰ محیط دیگر بدون تطبیق اجرا شود. برای داده قدیمی محیط دیگر ابتدا شواهد پرونده و بررسی و مسئول تطبیق داده شود؛ migration یا backfill عمومی مخفی در GET اضافه نشده است.

## ظاهر کارت و حذف بخش مستقل

سربرگ مشترک CaseCardHeader برای ملک و متقاضی ایجاد شد: کد و نشان مرحله در ردیف اول ثابت، عنوان در ردیف مستقل با جای دو سطر؛ footer کارت‌ها پایین می‌ماند و طول نام، نشان مرحله را جابه‌جا نمی‌کند.

ساخت فایل عرضه مستقل از منو، دکمه‌های ساخت فایل فهرست عرضه/جزئیات ملک، راهنمای منو و فرم جداگانه حذف شد. route قدیمی new و navigation قدیمی به فهرست پرونده ملک هدایت می‌شوند؛ شناسه ملک قدیمی اشتباهاً شناسه پرونده تلقی نمی‌شود. ویرایش عرضه که از همان مؤلفه مشترک استفاده می‌کند حفظ است؛ مؤلفه CreatePropertyFileWizard به‌دلیل استفاده در ویرایش پاک نشده است. افزودن عرضه از مرحله آخر پرونده ملک ادامه دارد. مجوز backend ساخت عرضه و API که مسیر مجاز پرونده نیز استفاده می‌کند حذف نشده‌اند؛ حذف مربوط به بخش UI مستقل بوده است.

## مسیر دقیق فایل‌های تغییرکرده این نوبت

- `ZaminexB/apps/crm/services/__init__.py`: وضعیت اولیه اختیاری make_task؛ کارشناسی ارجاعی در حال انجام و نوع SITE_VISIT؛ پذیرش قدیمی ملک بدون تکمیل زودرس کار.
- `ZaminexB/apps/crm/services/supply_workflow.py`: تکمیل محدود وظیفه پس از ثبت نهایی با سابقه؛ ارتباط و وضعیت در تغییر مسئول/بازگشایی؛ لغو کار باز مسئول قبلی.
- `ZaminexB/apps/crm/tests/test_supply_pipeline.py`: ارجاع در حال انجام، پیش‌نویس باز، تکمیل واقعی و تاریخ/سابقه، عدم تغییر کار نامرتبط، فهرست و summary و بازگشایی؛ حفظ آزمون‌های تغییر مسئول.
- `ZaminexB/apps/tasks/views.py`: عدم شمارش وظیفه لغوشده در عقب‌افتاده.
- `ZaminexF/src/features/crm/components/CrmUIKit.tsx`: سربرگ مشترک ثابت کارت‌ها.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: استفاده از سربرگ مشترک و بدنه کارت با جای دکمه‌های ثابت.
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: استفاده از همان سربرگ کارت ملک.
- `ZaminexF/src/app/App.tsx`: حفظ مجموعه کامل تخته/تقویم هنگام فیلتر فهرست؛ حذف رندر ایجاد مستقل و هدایت navigation قدیمی به پرونده‌های ملک.
- `ZaminexF/src/app/taskViewsData.runtime.test.tsx`: فایل تازه؛ آزمون واقعی رندر App و حفظ داده تخته/تقویم پس از پاسخ فیلتر فهرست.
- `ZaminexF/src/shared/lib/navigation.ts`: حذف ساخت فایل از منو و نتایج وابسته به registry.
- `ZaminexF/src/shared/lib/appRouting.ts`: مسیر قدیمی ساخت به پرونده ملک، بدون حمل شناسه ملک به‌عنوان پرونده.
- `ZaminexF/src/shared/lib/appRouting.test.ts`: آزمون هدایت مسیر بازنشسته.
- `ZaminexF/src/shared/lib/navPages.test.ts`: انتظار نبود ساخت فایل و حفظ سایر قابلیت‌ها/ترتیب منو.
- `ZaminexF/src/features/auth/Sidebar.test.tsx`: اثبات نبود دکمه ساخت فایل و حفظ چیدمان سایر مدخل‌ها.
- `ZaminexF/src/features/propertyFiles/pages/PropertyFilesPage.tsx`: حذف دکمه‌های ایجاد مستقل از toolbar و حالت خالی.
- `ZaminexF/src/features/properties/pages/PropertyDetail.tsx`: حذف ساخت فایل مستقل از جزئیات و حالت خالی عرضه‌های ملک؛ سایر تغییرات قبلی این فایل متعلق به این نوبت نیستند.
- `ZaminexF/src/mounts/propertyFileListMount.tsx`: هدایت navigation قدیمی ایجاد به پرونده‌های ملک.
- `ZaminexF/src/features/guide/guideContent.ts`: حذف معرفی بخش مستقل ساخت فایل از راهنمای پنل.
- `DESIGN.md`: تصمیم‌های وضعیت وظیفه، کارت ثابت و ورودی عرضه.
- `docs/appraisal-tasks-cards-retired-file-creation-2026-11-02.fa.md`: همین گزارش و دارایی‌های build.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل برنامه‌نویس.

سورس حذف نشده و کارهای قبلی مخزن به این نوبت نسبت داده نمی‌شوند. migration، ساختار دیتابیس، تنظیمات و وابستگی جدید نداریم؛ اصلاح داده محلی دقیقاً در بخش بالا ثبت است. بک‌اند و فرانت هم‌نسخه و build یا ساخت در مقصد منتقل و سرویس بک‌اند مطابق روش تیم reload شود. ساخت کل وضعیت موجود سورس را نیز بسته‌بندی می‌کند. مرورگر طبق دستور کاربر اجرا نشده و تأیید دیداری یا بی‌اشکال‌بودن مطلق کل سیستم ادعا نمی‌شود. commit، push و استقرار خارجی انجام نشده‌اند. نتیجه نهایی بررسی و فهرست دقیق دارایی‌ها در ادامه می‌آید.

## نتیجه نهایی بررسی‌ها

۵۴ آزمون بک‌اند در گروه‌های test_supply_pipeline و apps.tasks.tests و test_tasks_scale روی پایگاه مستقل موفق شدند؛ ۵۵۴ آزمون فرانت در ۶۳ فایل موفق شدند. lint و build نهایی، manage.py check محیط اصلی و بررسی whitespace فایل‌های مرتبط موفق بودند. آزمون حفظ مجموعه تخته پس از فیلتر فهرست ابتدا پیش از اصلاح شکست خورد و پس از اصلاح در مجموعه نهایی موفق شد. مرورگر و کل بک‌اند خارج گروه‌های نام‌برده اجرا نشدند. این نتایج تأیید رفع همه یافته‌های ارزیابی کارهای من/تخته نیستند.

## دارایی‌های خروجی ساخت همین نوبت

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-swBA2mjW.js`
- `ZaminexB/static/frontend/assets/ActionMenu-Btjzu2Bn.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-TNiML9ki.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CMMpahUC.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Bcyzp_zo.js`
- `ZaminexB/static/frontend/assets/App-B1zAXh1q.js`
- `ZaminexB/static/frontend/assets/AreaChart-BDfspfIe.js`
- `ZaminexB/static/frontend/assets/AttributesPage-I44lsFyB.js`
- `ZaminexB/static/frontend/assets/Badge-CV8gB7YR.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BKBxNwGO.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CxmYGLhe.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BJaB430p.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-B8PSduO8.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CzCJdI8v.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-D2KNbsZz.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-ZWk-FRNJ.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BEemo0cj.js`
- `ZaminexB/static/frontend/assets/CrmPages-C5WEyGQq.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DuGdMI5l.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-8AOvG0T-.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-M7pFi3dx.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DgFURaZC.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-Da8Xf_Q-.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BQ48nLbk.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-TmELlC2K.js`
- `ZaminexB/static/frontend/assets/Input-CN1D2Vuc.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-8HcrN9cD.js`
- `ZaminexB/static/frontend/assets/KpiCard-Pp5e-ThY.js`
- `ZaminexB/static/frontend/assets/LocationSelect-BOZsnxEx.js`
- `ZaminexB/static/frontend/assets/LoginPage-DgB9QhZX.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B7gX6xPQ.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-B7Fr9vkh.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-C2Q2WnYp.js`
- `ZaminexB/static/frontend/assets/PageHeader-CMI4waQH.js`
- `ZaminexB/static/frontend/assets/Pagination-C9uqEtCh.js`
- `ZaminexB/static/frontend/assets/PieChart-BDNYTkgW.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BbuxoH3b.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DgyBvMDs.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CC_d3ss7.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-B-J275bf.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BFEM1zEm.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-Dyj0pza3.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BsKUFuqU.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BilND4jS.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DIbGCxtz.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-ZkRPG58S.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Dc4jqR4h.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-ByTQjui1.js`
- `ZaminexB/static/frontend/assets/RadarChart-Bb2nqVpe.js`
- `ZaminexB/static/frontend/assets/SelectField-BBhNVTIa.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CxNtUNRo.js`
- `ZaminexB/static/frontend/assets/StatusBadge-cQVzy7b1.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CI0GCskR.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Be77kk_Z.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CtehPKp4.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-FFFibA86.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Cs1-U1jN.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BpUoJM0s.js`
- `ZaminexB/static/frontend/assets/YAxis-kaAqqCy2.js`
- `ZaminexB/static/frontend/assets/archive-BCwGW9ot.js`
- `ZaminexB/static/frontend/assets/arrow-left-YNE1X0p6.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CrUsGjxl.js`
- `ZaminexB/static/frontend/assets/building-t35RJQiN.js`
- `ZaminexB/static/frontend/assets/chevron-up-BLE_4BDN.js`
- `ZaminexB/static/frontend/assets/circle-alert-CzOZYcTE.js`
- `ZaminexB/static/frontend/assets/clock-3-CkAFTSFp.js`
- `ZaminexB/static/frontend/assets/clock-CGblCJq2.js`
- `ZaminexB/static/frontend/assets/download-WTd4cLV0.js`
- `ZaminexB/static/frontend/assets/eye-DfFWqYEU.js`
- `ZaminexB/static/frontend/assets/funnel-BMLylV_t.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Cy62lZwr.js`
- `ZaminexB/static/frontend/assets/history-BK5B5Xat.js`
- `ZaminexB/static/frontend/assets/image--SpYVNhv.js`
- `ZaminexB/static/frontend/assets/index-DzeiFoAE.js`
- `ZaminexB/static/frontend/assets/layers-BI5PaoPT.js`
- `ZaminexB/static/frontend/assets/leaflet-BWwfcU_u.js`
- `ZaminexB/static/frontend/assets/list-oJrSLg_-.js`
- `ZaminexB/static/frontend/assets/loader-circle-CvDZ1U-i.js`
- `ZaminexB/static/frontend/assets/mail-3vaU3cFU.js`
- `ZaminexB/static/frontend/assets/main-CTEPRkog.js`
- `ZaminexB/static/frontend/assets/message-square-DrB9300Z.js`
- `ZaminexB/static/frontend/assets/pageQuery-DPqQgNuV.js`
- `ZaminexB/static/frontend/assets/pen-COS1sv6F.js`
- `ZaminexB/static/frontend/assets/phone-CoNhrZj2.js`
- `ZaminexB/static/frontend/assets/refresh-cw-Cvb_MLwk.js`
- `ZaminexB/static/frontend/assets/ruler-_8PBKQ_z.js`
- `ZaminexB/static/frontend/assets/search-BQSLyBfw.js`
- `ZaminexB/static/frontend/assets/send-awirAH5t.js`
- `ZaminexB/static/frontend/assets/smartphone-BFxzGtkG.js`
- `ZaminexB/static/frontend/assets/sparkles-CyQS8-RV.js`
- `ZaminexB/static/frontend/assets/tag-CKEGwnGh.js`
- `ZaminexB/static/frontend/assets/target-64cx61Q-.js`
- `ZaminexB/static/frontend/assets/trash-2-ca1BTvh3.js`
- `ZaminexB/static/frontend/assets/upload-CMS_zHYr.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-niPobH4S.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-C56zhEcU.js`
- `ZaminexB/static/frontend/assets/useRoles-CbwINEIk.js`
- `ZaminexB/static/frontend/assets/user-round-9uNKXd6m.js`
- `ZaminexB/static/frontend/assets/x-Ch-u9ifu.js`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-CAhTHzAu.js`
- `ZaminexB/static/frontend/assets/ActionMenu-DgrVdskk.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DFWGe6jY.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-B85LfHIQ.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-DwMbEN-i.js`
- `ZaminexB/static/frontend/assets/App-B3cPubez.js`
- `ZaminexB/static/frontend/assets/AreaChart-DmxFzxMF.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BEx0M9Zz.js`
- `ZaminexB/static/frontend/assets/Badge-CUXiB0cr.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-D2iaP4nr.js`
- `ZaminexB/static/frontend/assets/CityCombobox-38CwUQ2-.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DDL36bJq.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-33eE71Jj.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-BlEpzPaJ.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BiICAI67.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CG-WufXK.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-D-L2s-9V.js`
- `ZaminexB/static/frontend/assets/CrmPages-1eshTFPZ.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-D374gspu.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CFcRSJlk.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-AVuqAwRJ.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BTbroGVO.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C_E3yZfV.js`
- `ZaminexB/static/frontend/assets/EmptyChart-CCBvVI6D.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BxCCrMiE.js`
- `ZaminexB/static/frontend/assets/Input-IUrKQRim.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BrLRlcWo.js`
- `ZaminexB/static/frontend/assets/KpiCard-DXF0i4Y2.js`
- `ZaminexB/static/frontend/assets/LocationSelect-ixc8kNgg.js`
- `ZaminexB/static/frontend/assets/LoginPage-BhOZrSva.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-BgpM3hLx.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Co7dQG7b.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Dsl9AZa8.js`
- `ZaminexB/static/frontend/assets/PageHeader-D_-em675.js`
- `ZaminexB/static/frontend/assets/Pagination-DY9MLExV.js`
- `ZaminexB/static/frontend/assets/PieChart-CRBBoXiG.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-B7ayYMAk.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-Bj3sNWJh.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DEOTDTWA.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-JsU_Nmb_.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Dzpqhsr7.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-twNQSHYL.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-igqhsdjs.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Ds7XG2kp.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DT2ylomx.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-0XsIeJ0r.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-be2NdYTI.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DD4-WXWv.js`
- `ZaminexB/static/frontend/assets/RadarChart-BJy0Yumz.js`
- `ZaminexB/static/frontend/assets/SelectField-DdLP0nZF.js`
- `ZaminexB/static/frontend/assets/SettingsPage-6w_h-adc.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Oev9b0xK.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CKGXUK4_.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-B15E09lQ.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-T7BNVgw3.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CrynpXBw.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Bvv_jfM1.js`
- `ZaminexB/static/frontend/assets/TicketsPage-C0ldLHEe.js`
- `ZaminexB/static/frontend/assets/YAxis-nw-9WJKX.js`
- `ZaminexB/static/frontend/assets/archive-ClXIBXJR.js`
- `ZaminexB/static/frontend/assets/arrow-left-DsNeUZzn.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-v2rN50ml.js`
- `ZaminexB/static/frontend/assets/building-8bEJUFRc.js`
- `ZaminexB/static/frontend/assets/chevron-up-BBn4ETQ7.js`
- `ZaminexB/static/frontend/assets/circle-alert-8RqFEFxa.js`
- `ZaminexB/static/frontend/assets/clock-3-BA_J5Vmu.js`
- `ZaminexB/static/frontend/assets/clock-TK3zz9_9.js`
- `ZaminexB/static/frontend/assets/download-CjD6easB.js`
- `ZaminexB/static/frontend/assets/eye-JSvCU4QX.js`
- `ZaminexB/static/frontend/assets/funnel-VhqQd6V3.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Dp1Mhp-6.js`
- `ZaminexB/static/frontend/assets/history-BV5qHrZP.js`
- `ZaminexB/static/frontend/assets/image-OgqY7mPN.js`
- `ZaminexB/static/frontend/assets/index-Cvl7gKJ-.js`
- `ZaminexB/static/frontend/assets/layers-DYOK-UqZ.js`
- `ZaminexB/static/frontend/assets/leaflet-Ctq8YDvg.js`
- `ZaminexB/static/frontend/assets/list-BHmJeY2U.js`
- `ZaminexB/static/frontend/assets/loader-circle-CIU_g8o4.js`
- `ZaminexB/static/frontend/assets/mail-Wja16eqn.js`
- `ZaminexB/static/frontend/assets/main-CLrqmFLm.js`
- `ZaminexB/static/frontend/assets/message-square-CwV-fuJ0.js`
- `ZaminexB/static/frontend/assets/pageQuery-DqtK9O0v.js`
- `ZaminexB/static/frontend/assets/pen-C4JSTizj.js`
- `ZaminexB/static/frontend/assets/phone-D3LEtSVo.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BpOQIxiT.js`
- `ZaminexB/static/frontend/assets/ruler-nBMiloZV.js`
- `ZaminexB/static/frontend/assets/search-Cf3-JJBk.js`
- `ZaminexB/static/frontend/assets/send-BjoWg9Ai.js`
- `ZaminexB/static/frontend/assets/smartphone-BCPLOCRd.js`
- `ZaminexB/static/frontend/assets/sparkles-R31SZ0FO.js`
- `ZaminexB/static/frontend/assets/tag-DWTiGYXA.js`
- `ZaminexB/static/frontend/assets/target-DtKNCLtT.js`
- `ZaminexB/static/frontend/assets/trash-2-DCjpDlzp.js`
- `ZaminexB/static/frontend/assets/upload-CwV3Irdq.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BDTFv5Ff.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CWBJKjBm.js`
- `ZaminexB/static/frontend/assets/useRoles-erUiyDvM.js`
- `ZaminexB/static/frontend/assets/user-round-s_3dviLx.js`
- `ZaminexB/static/frontend/assets/x-DtuneUmV.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
