# اصلاح حفظ مبلغ فایل و وضعیت بررسی ملک — ۲ نوامبر ۲۰۲۶

## خواسته و علت اثبات‌شده

کاربر خطای ۵۰۰ هنگام تغییر وضعیت فایل ۲۹ و برچسب مبهم «تکمیل‌نشده» را گزارش کرد و تأکید کرد ثمن را وارد کرده است. لاگ همان درخواست، ValidationError برای sale_price را نشان می‌داد. خواندن محدود فایل و نسخه‌ها ثابت کرد نسخه ۱ مبلغ ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان و terms متناظر داشته؛ نسخه ۲ پس از PATCH توقف عرضه خالی شده بود. رابط توقف فقط deal_type/status می‌فرستاد اما save_listing نبود مبالغ را پاک‌کردن آنها تفسیر می‌کرد. وضعیت واقعی ملک APPROVED بود؛ PropertyCaseSerializer آن را در فیلد مورد انتظار رابط نمی‌فرستاد و رابط نبود مقدار را اشتباهاً تکمیل‌نشده می‌خواند. توضیح اولیه ناقص‌بودن ملک با این شواهد تصحیح می‌شود.

## مسیر دقیق فایل‌های سورس

- ویرایش `ZaminexB/apps/crm/services/supply_workflow.py`: برای ویرایش همان نوع معامله بدون ارسال فیلد مالی، مبلغ‌ها، شرایط، جزئیات قیمت و نسخه منتشرشده متصل حفظ می‌شوند؛ وضعیت ارسال‌نشده نیز حفظ می‌شود. ایجاد یا تغییر نوع معامله همچنان اعتبارسنجی خودش را دارد.
- ویرایش `ZaminexB/apps/listings/views.py`: خطای اعتبارسنجی مدل در transition به خطای API با کد ۴۰۰ و متن فیلد تبدیل می‌شود؛ تغییر/ذخیره داخل تراکنش است.
- ویرایش `ZaminexB/apps/crm/serializers.py`: دو فیلد فقط‌خواندنی property_review_status و property_review_reason از ملک واقعی در قرارداد پرونده اضافه شد.
- ویرایش `ZaminexF/src/features/crm/lib/supplyDomain.ts`: نوع دلیل بررسی اضافه؛ NOT_SUBMITTED از وضعیت نامعلوم جدا و fallback نادرست تکمیل‌نشده حذف شد.
- ویرایش `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: نمایش توضیح وضعیت و دلیل اصلاح ثبت‌شده؛ ملک APPROVED بدون هشدار ناقص بودن نمایش داده می‌شود.
- ویرایش `ZaminexF/src/features/crm/PropertyRegisterAssignment.runtime.test.tsx`: چهار سناریوی وضعیت تأییدشده، نیازمند اصلاح با دلیل، کارشناسی نهایی‌نشده و نبود وضعیت.
- ساخت `ZaminexB/apps/crm/tests/test_listing_status_integrity.py`: حفظ مبلغ و تاریخچه هنگام توقف/فعال‌سازی، پاسخ ۴۰۰ و حفظ وضعیت در اعتبارسنجی ناموفق، و وضعیت/دلیل واقعی ملک در پاسخ پرونده.
- ویرایش `DESIGN.md`: ثبت قرارداد وضعیت و حفظ مبلغ.
- ساخت همین `docs/property-status-integrity-2026-11-02.fa.md`: گزارش فنی و فهرست خروجی ساخت.
- ویرایش `docs/DEVELOPER-HANDOFF.fa.md`: افزودن بخش تحویل؛ بخش‌های قبلی حفظ می‌شوند.

سورس حذف نشده؛ تغییرات از قبل موجود مخزن به این کار نسبت داده نمی‌شوند.

## بررسی‌های واقعی

سه آزمون جدید بک‌اند پیش از اصلاح، دو شکست و یک خطا داشتند و هر سه علت گزارش‌شده را بازتولید کردند. آزمون رابط پیش از اصلاح برای سه حالت شکست داشت. پس از اصلاح ۲۶ آزمون مرتبط بک‌اند شامل integrity، lifecycle و supply_pipeline موفق؛ ۳۶ آزمون متمرکز فرانت موفق؛ کل فرانت ۵۰۸/۵۰۸ آزمون در ۵۵ فایل موفق. lint و build موفق؛ manage.py check در محیط اصلی بدون مسئله. بررسی diff با درنظرگرفتن CRLF موفق؛ بررسی اولیه بدون این گزینه، پایان خط‌های موجود CRLF را whitespace گزارش می‌کرد. آزمون کامل بک‌اند و مرورگر اجرا نشدند؛ تست‌های خودکار تأیید مرورگری نیستند. پایگاه مستقل آزمون همان هشدار قدیمی locale جستجوی فارسی را داشت؛ داده اصلی برای تست استفاده نشد.

## بازیابی محدود داده اصلی و استقرار

با درخواست اصلاح همین خطا، فقط فایل ۲۹ در تراکنش و پس از تطبیق نسخه ۲ و وضعیت PAUSED بازیابی شد: sale_price و terms از snapshot نسخه ۱، مبلغ ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان. نسخه جدید ۳ و سابقه قیمت با توضیح بازیابی و changed_by خالی ایجاد شد تا به کاربر انسانی نسبت داده نشود. نسخه‌های ۱ و ۲ و سوابق قبلی دست‌نخورده‌اند؛ وضعیت PAUSED حفظ شد تا کاربر خودش وضعیت مقصد را انتخاب کند. بررسی فقط‌خواندنی پس از بازیابی، قابل انتشار بودن داده و APPROVED بودن ملک پرونده ۱۵ را تأیید کرد. سایر رکوردها تغییر نکردند. تلاش اول بازیابی به‌دلیل کنترل نام کلید snapshot پیش از ذخیره متوقف و تراکنش برگشت شد؛ اقدام نهایی با کلید صحیح انجام شد.

مهاجرت، تنظیمات یا وابستگی جدید وجود ندارد. خروجی فرانت محلی بازسازی شده و سرور توسعه reload خودکار دارد. برای انتقال، سورس بک‌اند و فرانت همراه خروجی هم‌نسخه منتقل یا در مقصد build شود و سرویس backend reload شود. بازیابی فایل ۲۹ اقدام محلی است؛ در محیط دیگر کورکورانه روی این شناسه اجرا نشود؛ ابتدا داده و سابقه همان محیط تطبیق یابد. commit، push و استقرار خارجی انجام نشده است. خروجی ساخت وضعیت کامل سورس موجود، شامل تغییرات قبلی، را بسته‌بندی می‌کند.

## مسیر دقیق خروجی ساخت

فهرست قبلی از گزارش ساخت بلافاصله پیشین و فهرست پیش از آن بازسازی شد؛ فایل‌های هش‌دار بر اساس نام محتوامحور مقایسه شدند. دو فایل متادیتا درجا ویرایش می‌شوند.

### ساخته‌شده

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

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-C4GGLmkU.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BWtJfzej.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CFbT5dTu.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BL57zVLf.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-D6cQtjsc.js`
- `ZaminexB/static/frontend/assets/App--AYvubK-.js`
- `ZaminexB/static/frontend/assets/AreaChart-CcQvrdaZ.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DiBOVZl8.js`
- `ZaminexB/static/frontend/assets/Badge-D3MlurBR.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-B3h4V6e2.js`
- `ZaminexB/static/frontend/assets/CityCombobox-D7Wwo-2i.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Cs8twD4Y.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BgLq70RE.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-QY8F_VwN.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-ClZ68ZC1.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BBQOC3fy.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-D3ST5QZo.js`
- `ZaminexB/static/frontend/assets/CrmPages-Br4NHhXQ.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-h9KH0_49.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DUBEq5X4.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CDgBQFJ-.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CwWnZu-y.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DJ61sJKR.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BiQNWk5u.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-dCwJK5UA.js`
- `ZaminexB/static/frontend/assets/Input-Bb30reYp.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-PYybHHyo.js`
- `ZaminexB/static/frontend/assets/KpiCard-D4kq7i30.js`
- `ZaminexB/static/frontend/assets/LocationSelect-BIkkme4_.js`
- `ZaminexB/static/frontend/assets/LoginPage-CDr5JniO.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CVpf_8Lv.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-apbLnF0v.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CMh5z5c_.js`
- `ZaminexB/static/frontend/assets/PageHeader-CW9rn17o.js`
- `ZaminexB/static/frontend/assets/Pagination-B-9HE1jk.js`
- `ZaminexB/static/frontend/assets/PieChart-C_uF5xAK.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-Dq5pp59y.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DxVehuyy.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DlQXpj11.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DAp4LWEB.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-C-abtL7g.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-1IbfweSI.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CNcE3Aj9.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-BdebSAf_.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-B296QK1t.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Cf6xbnpI.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-cN4qmShT.js`
- `ZaminexB/static/frontend/assets/RadarChart-DHYzoTCN.js`
- `ZaminexB/static/frontend/assets/SelectField-BwpuDeKI.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CvuZiWOS.js`
- `ZaminexB/static/frontend/assets/StatusBadge-wds4qrVT.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CcmAOPf7.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Bv0lQevF.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DEZZirik.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BnoJnWcB.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CyrdS-tH.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DEZC8kR7.js`
- `ZaminexB/static/frontend/assets/YAxis-Cb3lzOmM.js`
- `ZaminexB/static/frontend/assets/archive-BqWNcrXu.js`
- `ZaminexB/static/frontend/assets/arrow-left-DIno0VJ1.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CilzpFWF.js`
- `ZaminexB/static/frontend/assets/building-CWByEZCJ.js`
- `ZaminexB/static/frontend/assets/chevron-up-DCrsvgDM.js`
- `ZaminexB/static/frontend/assets/circle-alert-DcZ3jhbv.js`
- `ZaminexB/static/frontend/assets/clock-3-KwWqqvY0.js`
- `ZaminexB/static/frontend/assets/clock-CMZichCL.js`
- `ZaminexB/static/frontend/assets/download-CPzOM-8v.js`
- `ZaminexB/static/frontend/assets/eye-DuhXiMbS.js`
- `ZaminexB/static/frontend/assets/funnel-GbFlScMl.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CrJxKTJ2.js`
- `ZaminexB/static/frontend/assets/history-BQgdswNv.js`
- `ZaminexB/static/frontend/assets/image-CO3aeCa-.js`
- `ZaminexB/static/frontend/assets/index-q1vQ7FRw.js`
- `ZaminexB/static/frontend/assets/layers-BQOKGz3K.js`
- `ZaminexB/static/frontend/assets/leaflet-ByNDMEdO.js`
- `ZaminexB/static/frontend/assets/list-fHD3ymNl.js`
- `ZaminexB/static/frontend/assets/loader-circle-DutJUI4M.js`
- `ZaminexB/static/frontend/assets/mail-BjtDihBE.js`
- `ZaminexB/static/frontend/assets/main-CuY1ydIk.js`
- `ZaminexB/static/frontend/assets/message-square-DcAtcXxE.js`
- `ZaminexB/static/frontend/assets/pageQuery-DySZ-kSG.js`
- `ZaminexB/static/frontend/assets/pen-BP28TbkV.js`
- `ZaminexB/static/frontend/assets/phone-DbWwyVzl.js`
- `ZaminexB/static/frontend/assets/refresh-cw-lue-hmse.js`
- `ZaminexB/static/frontend/assets/ruler-DXZvKEf9.js`
- `ZaminexB/static/frontend/assets/search-EHpA-FU3.js`
- `ZaminexB/static/frontend/assets/send-CVIziJU_.js`
- `ZaminexB/static/frontend/assets/smartphone-Bvqq-Yfj.js`
- `ZaminexB/static/frontend/assets/sparkles-4IAlHguE.js`
- `ZaminexB/static/frontend/assets/tag-lMHkueYd.js`
- `ZaminexB/static/frontend/assets/target-BrojEzR4.js`
- `ZaminexB/static/frontend/assets/trash-2-CV8SPf9X.js`
- `ZaminexB/static/frontend/assets/upload-BxL4QFaV.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DqKY7FGI.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DxLDzLhE.js`
- `ZaminexB/static/frontend/assets/useRoles-6A0ytTYx.js`
- `ZaminexB/static/frontend/assets/user-round-C20JyDh1.js`
- `ZaminexB/static/frontend/assets/x-B7GqyqAG.js`
