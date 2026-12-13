# یکپارچه‌سازی مرجع شرایط معامله — ۲ نوامبر ۲۰۲۶

درخواست تأییدشده کاربر: اصلاح استاندارد منبع رفتار در بک‌اند و ادمین، حذف شرط نام معامله از فرانت و حفظ سوابق با نسخه‌بندی.

طرح: `DealTypeVersion.terms_schema` مرجع واحد نمایش و اعتبارسنجی است. رفتار انتخاب‌شده در ادمین قالب پیش‌فرض سرور را ایجاد می‌کند؛ قالب سفارشی صریح حفظ می‌شود. مهاجرت فقط برای نوعی که آخرین نسخه منتشرشده‌اش قالب خالی دارد، نسخه تازه با شماره بعد از همه نسخه‌ها می‌سازد. نگاشت نام فنی انواع تاریخی فقط در مهاجرت یک‌باره قرار می‌گیرد؛ رکورد نسخه‌های منتشرشده قبلی و اتصال فایل/قراردادهای قبلی تغییر نمی‌کند. خانواده نوع جاری با نسخه تازه هماهنگ می‌شود. فرانت فقط قالب منتشرشده API را نمایش می‌دهد و برای قالب خالی خطای روشن دارد.

محدودسازی ادمین: نسخه منتشرشده از inline قابل بازنویسی/حذف نباشد؛ صفحه مستقل نسخه برای ساخت نسخه جدید و تعیین رفتار و شرایط استفاده شود. فیلدهای مالی از قالب استخراج شوند تا فهرست مستقل ناسازگار ساخته نشود. انتشار نسخه جدید باید خانواده جاری را هماهنگ کند. قالب سفارشی و نوع سفارشی از روی نام نمایشی حدس زده نمی‌شوند.

مراحل: آزمون شکست برای مهاجرت/حفظ سوابق و رفتار ادمین؛ پیاده‌سازی بک‌اند و مهاجرت؛ حذف تفسیر فرانت و تطبیق آزمون API؛ تست‌های مرتبط، کل فرانت، check و build؛ اعمال مهاجرت محلی و راستی‌آزمایی خواندنی؛ ثبت تحویل و خروجی ساخت. آزمون مرورگر طبق دستور کاربر اجرا نمی‌شود.

## فایل‌ها و تغییر واقعی

ساخته‌شده:

- `ZaminexB/apps/basics/migrations/0010_repair_legacy_deal_terms.py`: مهاجرت داده تاریخی؛ نگاشت منجمد نام‌های قدیمی فقط برای ساخت نسخه تازه؛ حفظ نسخه‌های منتشرشده و همه اتصال‌های قبلی؛ تکرارپذیر، شماره بعد از تمام نسخه‌ها شامل پیش‌نویس؛ بازگشت migration نسخه تازه را حذف نمی‌کند تا ارجاعات جدید آسیب نبینند.
- `ZaminexB/apps/crm/tests/test_deal_type_source.py`: شش سناریو شامل مهاجرت شش نوع، حفظ عکس وضعیت فایل قدیمی و نسخه‌های قبلی، تکرارپذیری، حفظ قالب سفارشی، انتشار/همگامی خانواده/API، دسترسی ادمین، تقدم نسخه بالاتر و ساخت قالب از انتخاب رفتار در فرم واقعی ادمین.
- `docs/property-deal-source-2026-11-02.fa.md`: همین طرح، ترتیب اجرا، گزارش و فهرست خروجی ساخت.

ویرایش‌شده:

- `ZaminexB/apps/basics/models.py`: استخراج فهرست مالی از قالب معتبر، کنترل خانواده، قفل تراکنشی نوع هنگام ذخیره نسخه، ثبت زمان انتشار و هماهنگی رفتار جاری فقط با بالاترین نسخه منتشرشده؛ ذخیره محدود `update_fields` نیز قالب و داده مشتق را حفظ می‌کند.
- `ZaminexB/apps/basics/admin.py`: inline نسخه‌ها فقط خواندنی با لینک صفحه نسخه؛ جلوگیری از افزودن و حذف از inline؛ کد و رفتار نوع منتشرشده در صفحه نوع فقط خواندنی؛ فهرست مالی و زمان انتشار فقط خواندنی؛ راهنمای ساخت نسخه و قالب در ادمین؛ بستن حذف گروهی نسخه‌ها و حذف نسخه منتشرشده.
- `ZaminexB/apps/crm/serializers.py`: اعلام `financial_fields` به‌عنوان خروجی فقط خواندنی در قرارداد نسخه؛ ورودی مستقل و ناسازگار مرجع نیست.
- `ZaminexF/src/features/crm/lib/supplyDomain.ts`: حذف کامل ساخت قالب بر اساس نام فنی/خانواده/فهرست مالی؛ خواندن مستقیم قالب منتشرشده.
- `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx`: نمونه‌ها از قالب سرور استفاده می‌کنند؛ تعویض پشت‌سرهم شش نوع و عدم حدس‌زدن قالب خالی آزمون می‌شود.
- `DESIGN.md`: ثبت تصمیم نهایی و اعلام جایگزینی قراردادهای قبلی فرانت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل و نتیجه نهایی.

سورس حذف نشده است. فایل‌های ساخت در ادامه جدا فهرست می‌شوند. تغییرات قبلی و همزمان مخزن به این درخواست نسبت داده نمی‌شوند. فایل migration تاریخی `0006` بازنویسی نشده است؛ پایگاه‌های موجود با migration تازه اصلاح می‌شوند.

## بررسی واقعی

آزمون‌های تازه پیش از پیاده‌سازی، نبود مهاجرت، فهرست مالی ناسازگار و مجوز تغییر inline را آشکار کردند. آزمون فرانتِ «قالب خالی را از نام معامله حدس نزن» پیش از حذف راه‌حل قبلی شکست خورد. پس از اصلاح، **۶۶ آزمون مرتبط بک‌اند** در `test_deal_type_source`، `test_foundation`، `test_supply_pipeline` و `test_inquiry_workflow` موفق شدند؛ مسیر ثبت فایل هر شش رفتار و گردش متقاضی نیز پوشش موجود دارد. **۵۰۴/۵۰۴ آزمون فرانت در ۵۵ فایل** موفق شدند. lint و build موفق بودند. پایگاه آزمون PostgreSQL مستقل از داده اصلی بود؛ هشدار قدیمی locale جستجوی فارسی آن باقی است. هشدار قدیمی‌بودن خروجی فرانت در شروع تست قبل از build ثبت شد؛ نتیجه check نهایی پس از build و migrate جدا ثبت می‌شود.

آزمون مرورگر مطابق دستور کاربر اجرا نشد؛ تست خودکار فرم ادمین تأیید دیداری یا نشست مرورگری نیست. تست کامل همه بک‌اند اجرا نشد و موفقیت کل محصول ادعا نمی‌شود. تنظیمات، وابستگی‌ها و رمزها تغییر نکردند. commit، push و استقرار خارجی انجام نشده است.

## انتقال و استقرار

در مقصد، سورس بک‌اند، migration جدید و خروجی فرانت هم‌نسخه منتقل شوند؛ `migrate` اجرا و سرویس بک‌اند مطابق روش تیم reload شود. سورس فرانت بدون build به‌تنهایی کافی نیست. برای تغییر رفتار بعدی، در «نسخه‌های نوع معامله» ادمین نسخه تازه با شماره بالاتر و رفتار مطلوب بسازید؛ قالب خالی، شرایط پیش‌فرض همان رفتار را می‌گیرد و قالب سفارشی صریح قابل تعریف است. پس از انتشار، صفحه نوع معامله رفتار جاری هماهنگ را نشان می‌دهد. نسخه منتشرشده قبلی قابل بازنویسی نیست. عقب‌بردن migration داده جدید را حذف نمی‌کند؛ برگشت رفتار باید با نسخه تازه و تصمیم صریح انجام شود.

مبنای روش migration: مستندات رسمی [RunPython و مدل تاریخی](https://docs.djangoproject.com/en/stable/ref/migration-operations/#runpython). تعریف پیش‌فرض runtime از `apps/basics/terms.py` موجود می‌آید؛ تعریف داخل migration عمداً منجمد است تا تغییر آینده runtime بازاجرای تاریخ را عوض نکند.

## نتیجه اعمال محلی

مهاجرت `basics.0010` در محیط محلی اصلی اعمال شد: ۶ نسخه تازه (نسخه ۲) ساخته شد؛ مقایسه همه ستون‌های ۶ نسخه قبلی ثابت کرد هیچ‌کدام تغییر نکرده‌اند. مقایسه شناسه نسخه متصل به فایل‌ها، قراردادها، مذاکرات/معامله‌ها و ترجیحات متقاضی قبل و بعد یکسان بود. رهن‌واجاره اکنون رفتار RENT و قالب ودیعه/اجاره دارد؛ بقیه شش نوع نیز قالب کامل خود را از نسخه ۲ می‌گیرند. check نهایی بدون مسئله و makemigrations --check بدون تغییر مدل پایان یافت.

## مسیر دقیق خروجی ساخت

ساخت از کل سورس جاری تهیه شده و سایر تغییرات موجود را نیز بسته‌بندی می‌کند؛ این فهرست اختلاف قبل و بعد build همین نوبت است.

### ساخته‌شده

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

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-ajSfcwE7.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CO6jSc1-.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DDDRDXBU.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BGnFNFhq.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-lDdEjBKG.js`
- `ZaminexB/static/frontend/assets/App-ORgGRoj0.js`
- `ZaminexB/static/frontend/assets/AreaChart-r2YwhcP8.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DGrqPNzl.js`
- `ZaminexB/static/frontend/assets/Badge-BdNbHRBA.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BKBd2jJZ.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CncPl6Zh.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BgWsFPPw.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-22UVNSWQ.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-FdrfV_ww.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CRY30Ow7.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-9gJlYPa1.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BUq4yvW4.js`
- `ZaminexB/static/frontend/assets/CrmPages-ieKD9R-2.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CJ5ZaxLp.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CgQLietV.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BYbFM5j8.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-XMqgybkw.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DFhHdbQ-.js`
- `ZaminexB/static/frontend/assets/EmptyChart-a_1s3kFf.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-HRvNCeat.js`
- `ZaminexB/static/frontend/assets/Input-DUCB_3eB.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-C_noFbRL.js`
- `ZaminexB/static/frontend/assets/KpiCard-BIUc3RLk.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DdFGmsU1.js`
- `ZaminexB/static/frontend/assets/LoginPage-BDYQ5KbC.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B2MyMFpS.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-D7L4e7ak.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Dx8IEMZx.js`
- `ZaminexB/static/frontend/assets/PageHeader-BVCoFK9Q.js`
- `ZaminexB/static/frontend/assets/Pagination-B1E5krwd.js`
- `ZaminexB/static/frontend/assets/PieChart-DUaEOjfy.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BimU-SLy.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DTVK_n_7.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Cr3nZt9U.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BA8j9bS7.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-qfFsNwQU.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-DLwUe8Kc.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CkQpR3tw.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CWjhu1sJ.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DOwg0s79.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-0wliUfyK.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DQslwYT9.js`
- `ZaminexB/static/frontend/assets/RadarChart-a3k3xIGf.js`
- `ZaminexB/static/frontend/assets/SelectField-BxhHwE5y.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Wov2Q0p5.js`
- `ZaminexB/static/frontend/assets/StatusBadge-DiESyeOF.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DLRiAL_F.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-D__dBc4b.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DFlXVkNE.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CYlrdkZQ.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CFrUBZwz.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BZTXzOim.js`
- `ZaminexB/static/frontend/assets/YAxis-B5PiB9Sp.js`
- `ZaminexB/static/frontend/assets/archive-Dva71OFd.js`
- `ZaminexB/static/frontend/assets/arrow-left-CYVYjGrF.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CMdZoZwZ.js`
- `ZaminexB/static/frontend/assets/building-M0tIuJ2E.js`
- `ZaminexB/static/frontend/assets/chevron-up-4KMQcXVT.js`
- `ZaminexB/static/frontend/assets/circle-alert-Dlyeinss.js`
- `ZaminexB/static/frontend/assets/clock-3-BoM_gZqU.js`
- `ZaminexB/static/frontend/assets/clock-DpqZRVL9.js`
- `ZaminexB/static/frontend/assets/download-CTFG-T8D.js`
- `ZaminexB/static/frontend/assets/eye-DoLPyzaZ.js`
- `ZaminexB/static/frontend/assets/funnel-BqvumfbN.js`
- `ZaminexB/static/frontend/assets/grip-vertical-0dDUfqjR.js`
- `ZaminexB/static/frontend/assets/history-Cldr8pMC.js`
- `ZaminexB/static/frontend/assets/image-1TDGXYRa.js`
- `ZaminexB/static/frontend/assets/index-BH9bVnwX.js`
- `ZaminexB/static/frontend/assets/layers-CcWxY5bi.js`
- `ZaminexB/static/frontend/assets/leaflet-okwrhYJj.js`
- `ZaminexB/static/frontend/assets/list-CE8X1tnO.js`
- `ZaminexB/static/frontend/assets/loader-circle-IbjRsXnC.js`
- `ZaminexB/static/frontend/assets/mail-CYJoEqvE.js`
- `ZaminexB/static/frontend/assets/main-B7V1RL5a.js`
- `ZaminexB/static/frontend/assets/message-square-7VytMuwD.js`
- `ZaminexB/static/frontend/assets/pageQuery-BS7ejswn.js`
- `ZaminexB/static/frontend/assets/pen-BPXMaZyd.js`
- `ZaminexB/static/frontend/assets/phone-CYZTqgPH.js`
- `ZaminexB/static/frontend/assets/refresh-cw-Bh2WSdWH.js`
- `ZaminexB/static/frontend/assets/ruler-DBHiOqGh.js`
- `ZaminexB/static/frontend/assets/search-BBvSzrPl.js`
- `ZaminexB/static/frontend/assets/send-CT8IMfKN.js`
- `ZaminexB/static/frontend/assets/smartphone-CV8i6gjA.js`
- `ZaminexB/static/frontend/assets/sparkles-DVv5_UMh.js`
- `ZaminexB/static/frontend/assets/tag-DZ5Lymh_.js`
- `ZaminexB/static/frontend/assets/target-CYZrIc1e.js`
- `ZaminexB/static/frontend/assets/trash-2-BgSgRa2h.js`
- `ZaminexB/static/frontend/assets/upload-CU2EAJuz.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-NWjVNx72.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-Bg2qub5t.js`
- `ZaminexB/static/frontend/assets/useRoles-BhTleQbe.js`
- `ZaminexB/static/frontend/assets/user-round-C2DP13AS.js`
- `ZaminexB/static/frontend/assets/x-BMjLGh24.js`
