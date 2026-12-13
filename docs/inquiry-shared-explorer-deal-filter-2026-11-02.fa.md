# اکسپلور مشترک، مشاهده فایل و نوع معامله متقاضی — ۲ نوامبر ۲۰۲۶

## خواسته‌ها و رفتار نهایی

کاربر خواست جست‌وجوی معرفی همان اکسپلور فایل‌های عرضه باشد؛ پیشنهادهای تطبیق دکمه مشاهده داشته باشند؛ کارت‌های فهرست متقاضی مانند پرونده ملک باشند؛ فایل اجاره به درخواست فقط خرید پیشنهاد نشود، حتی در جست‌وجوی عادی؛ و راهنمای قدم بعد در جزئیات متقاضی کوتاه‌تر شود.

روش دستی معرفی اکنون همان PropertyFileExplorer موجود است و فرم جست‌وجوی اختصاصی قبلی از انتخابگر معرفی حذف شده است. ظاهر کارت‌ها، فیلترها، تصاویر، مبالغ، صفحه‌بندی و جزئیات از مؤلفه موجود می‌آیند. در زمینه درخواست، اکشن «معرفی به این متقاضی» به همان درخواست فعلی وصل است؛ فرم عمومی ساخت تیکت/استعلام مشتری تازه در جزئیات نمایش داده نمی‌شود و اطلاعات شخص دوباره خواسته نمی‌شود. در حالت عادی و مستقل اکسپلور، رفتار معرفی/استعلام قبلی حفظ است. مشاهده جزئیات در زمینه درخواست، کاربر را از پرونده بیرون نمی‌برد.

دکمه «مشاهده فایل» برای ردیف‌های تطبیق اضافه شد و همان جزئیات مشترک فایل را باز می‌کند. از آنجا هم انتخاب برای معرفی همین متقاضی ممکن است. پیش از بازشدن تأیید معرفی، API سرور فایل را با شناسه دقیق برای درخواست فعلی بررسی می‌کند؛ عرضه نامجاز/غیرفعال/نوع معامله نامرتبط قابل معرفی نیست و خطای فارسی می‌گیرد. اختلاف بودجه و منطقه در پنجره تأیید قبلی حفظ است؛ snapshot و معرفی و اختیار سرور عوض نشده‌اند.

اصلاح نوع معامله فقط نمایشی نیست: matches در سرویس سرور از ابتدا به deal_type_idهای نیاز درخواست محدود است. اکسپلور در زمینه درخواست، inquiry_id می‌فرستد؛ سرور دسترسی مشاهده همان درخواست را احراز و queryset اکسپلور را با queryset مجاز معرفی همان درخواست تقاطع می‌دهد. بنابراین درخواست فقط خرید، اجاره نمی‌بیند؛ حتی انتخاب فیلتر اجاره نتایج را باز نمی‌کند. درخواست دارای دو نوع معامله هر دو را می‌بیند. اکسپلور بدون زمینه درخواست محدودیت تازه‌ای نمی‌گیرد. برچسب خرید و هویت مشترک نوع فروش در بک‌اند همان تصمیم قبلی‌اند؛ رفتار از متن نام معامله حدس زده نشده است.

فهرست متقاضی در حالت بدون انتخاب، کارت‌های شبکه یک/دو/سه ستونه همانند پرونده ملک دارد؛ کارت عمودی، اطلاعات و مرحله در بالا و footer وضعیت، ویزارد و بازکردن درخواست در پایین است. جزئیات جدا و تمام‌عرض و تب مرحله جاری حفظ شده‌اند. راهنمای «الان چه کاری انجام بدهم؟» در جزئیات متقاضی متن کوچک‌تر و حاشیه کمتر دارد و دکمه در کنار متن است تا یک سطر مستقل بلند ایجاد نکند. ستون کارها و پیگیری‌های ملک دست‌نخورده است.

## مسیر دقیق فایل‌های این نوبت

- `ZaminexB/apps/crm/services/inquiry_workflow.py`: فیلتر قطعی نوع معامله از ابتدای تطبیق.
- `ZaminexB/apps/crm/views.py`: فیلتر listing_id دقیق و اعتبارسنجی شناسه برای ارزیابی فایل انتخاب‌شده از اکسپلور.
- `ZaminexB/apps/listings/views.py`: زمینه اختیاری inquiry_id اکسپلور، اعتبارسنجی شناسه، احراز دسترسی درخواست و تقاطع queryset مجاز؛ حفظ حالت مستقل.
- `ZaminexB/apps/crm/tests/test_manual_introduction_search.py`: آزمون شناسه دقیق و نامعتبر و ناموجود؛ خرید بدون اجاره در تطبیق/اکسپلور، نبود دورزدن با فیلتر اجاره، دو نوع معامله و منع دسترسی مالی.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx`: استفاده مجدد با زمینه درخواست، انتخاب برای متقاضی فعلی و حفظ جزئیات داخل صفحه، ارسال inquiry_id به سرور.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileDetailModal.tsx`: اکشن انتخاب برای درخواست به‌جای فرم عمومی تیکت در زمینه معرفی؛ حالت مستقل حفظ است.
- `ZaminexF/src/features/crm/components/IntroductionFilePicker.tsx`: استفاده از اکسپلور مشترک، حذف جست‌وجوی اختصاصی، ارزیابی انتخاب از سرور و مشاهده جزئیات مشترک؛ حفظ کنترل توالی و لغو شبکه.
- `ZaminexF/src/features/crm/components/MatchPanel.tsx`: اکشن مشاهده فایل.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: اتصال انتخابگر به مسیرهای واقعی برنامه.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: اتصال مسیرها، شبکه کارت‌ها مانند ملک و راهنمای کم‌ارتفاع.
- `ZaminexF/src/features/crm/manualIntroduction.runtime.test.tsx`: آزمون اکسپلور واقعی، ارسال زمینه درخواست، ارزیابی انتخاب، مشاهده جزئیات تطبیق و نبود فرم تیکت نامرتبط؛ حفظ آزمون تأیید اختلاف‌ها.
- `DESIGN.md`: قواعد مؤلفه مشترک، نوع معامله و ظاهر نهایی.
- `docs/inquiry-shared-explorer-deal-filter-2026-11-02.fa.md`: همین گزارش و خروجی ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل برنامه‌نویس.

سورس حذف نشده؛ سایر کارهای پیشین مخزن به این نوبت نسبت داده نمی‌شوند. داده اصلی، ساختار دیتابیس، migration، تنظیمات و وابستگی تغییر نکردند. مرورگر طبق دستور کاربر اجرا نشده؛ تست خودکار تأیید دیداری نیست. بک‌اند و فرانت هم‌نسخه منتقل و سرویس بک‌اند مطابق روش تیم reload شود. خروجی build هم‌نسخه یا ساخت در مقصد لازم است؛ ساخت کل وضعیت موجود سورس را بسته‌بندی می‌کند. commit، push و استقرار خارجی انجام نشده‌اند. نتیجه نهایی بررسی و فهرست دقیق دارایی‌ها در ادامه ثبت می‌شود.


## نتیجه نهایی بررسی‌ها

۴۵ آزمون مرتبط بک‌اند روی PostgreSQL مستقل شامل گردش متقاضی، معرفی دستی و اکسپلور کارکنان موفق. مجموعه کامل فرانت **۵۵۲/۵۵۲ آزمون در ۶۲ فایل موفق**. lint/build نهایی، check محیط اصلی و diff-check سورس‌های مرتبط موفق. مرورگر و کل بک‌اند خارج دامنه نام‌برده اجرا نشدند. هشدار locale پایگاه مستقل آزمون باقی است و به محیط اصلی تعمیم داده نمی‌شود.

## فهرست دقیق خروجی ساخت

ساخته‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-Z8WIG2wD.js`
- `ZaminexB/static/frontend/assets/ActionMenu-R9uif9SU.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CaEyUIs_.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-B4jixa2L.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-BFJb3TaO.js`
- `ZaminexB/static/frontend/assets/App-DZoenCgP.js`
- `ZaminexB/static/frontend/assets/AreaChart-BeklzOKi.js`
- `ZaminexB/static/frontend/assets/AttributesPage-oXmYponb.js`
- `ZaminexB/static/frontend/assets/Badge-VdEfCpKK.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BsRUiHzT.js`
- `ZaminexB/static/frontend/assets/CityCombobox-YUqkR0Ry.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-pjHXf_qP.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-avbc4L1k.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-WUYKgcIO.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CkzjnwpT.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DJ92RQpj.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Bj_LdB0O.js`
- `ZaminexB/static/frontend/assets/CrmPages-CP7Yo5TP.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DiBQyMOv.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DyqkaXEh.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-DLvYP0Uj.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D8l5xo1U.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-x6ZxvaP5.js`
- `ZaminexB/static/frontend/assets/EmptyChart-OEoVTK4x.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CeWVDkx5.js`
- `ZaminexB/static/frontend/assets/Input-DiujjXD6.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-zDDiTy8c.js`
- `ZaminexB/static/frontend/assets/KpiCard--1U3esP8.js`
- `ZaminexB/static/frontend/assets/LocationSelect-KgEw1tq_.js`
- `ZaminexB/static/frontend/assets/LoginPage-CmrUE_Jc.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B8YtuJy9.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-D84BMenw.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CfnbudCN.js`
- `ZaminexB/static/frontend/assets/PageHeader-Co-04l2A.js`
- `ZaminexB/static/frontend/assets/Pagination-1o72fNnQ.js`
- `ZaminexB/static/frontend/assets/PieChart-V6k5P8Jk.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-D6SY6wQf.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CLyEhdOe.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CEhbwpq6.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DrFZiw_p.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CslIJco1.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-k32CR2i6.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-C1RoVHiu.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-4r-V-Ph8.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-B-um7jc_.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-ve78fID3.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-HOdKf3Fc.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CkDfAIjS.js`
- `ZaminexB/static/frontend/assets/RadarChart-CX-0tGB5.js`
- `ZaminexB/static/frontend/assets/SelectField-cdQk_pC4.js`
- `ZaminexB/static/frontend/assets/SettingsPage-B1KQyhTs.js`
- `ZaminexB/static/frontend/assets/StatusBadge-3ZraOc-1.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DNuCb7Tn.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BmHS-Ly4.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DPdCB0G4.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-kMf-eeh3.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Bka1qL8W.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DVvUAC20.js`
- `ZaminexB/static/frontend/assets/YAxis-DFUrA0A4.js`
- `ZaminexB/static/frontend/assets/archive-ChYnUxLf.js`
- `ZaminexB/static/frontend/assets/arrow-left-Dia452V_.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DXhewps6.js`
- `ZaminexB/static/frontend/assets/building-w1WPGZWY.js`
- `ZaminexB/static/frontend/assets/chevron-up-BcQKyZHV.js`
- `ZaminexB/static/frontend/assets/circle-alert-C9depgpL.js`
- `ZaminexB/static/frontend/assets/clock-3-BQeJrXIw.js`
- `ZaminexB/static/frontend/assets/clock-N-xBEYsP.js`
- `ZaminexB/static/frontend/assets/download-aj2IMCB3.js`
- `ZaminexB/static/frontend/assets/eye-chAZ-9nC.js`
- `ZaminexB/static/frontend/assets/funnel-JMtGIf0v.js`
- `ZaminexB/static/frontend/assets/grip-vertical-C-rKCu1B.js`
- `ZaminexB/static/frontend/assets/history-CKBBXlhs.js`
- `ZaminexB/static/frontend/assets/image-BsfVm1lq.js`
- `ZaminexB/static/frontend/assets/index-Dpoc2q4Q.js`
- `ZaminexB/static/frontend/assets/layers-DZyKbWNh.js`
- `ZaminexB/static/frontend/assets/leaflet-KDIduRxz.js`
- `ZaminexB/static/frontend/assets/list-BNkzre0n.js`
- `ZaminexB/static/frontend/assets/loader-circle-fEp30-Ol.js`
- `ZaminexB/static/frontend/assets/mail-BbSjqhx2.js`
- `ZaminexB/static/frontend/assets/main-CIvLiXmK.js`
- `ZaminexB/static/frontend/assets/message-square-Dfycv_A-.js`
- `ZaminexB/static/frontend/assets/pageQuery-NqvkA-P2.js`
- `ZaminexB/static/frontend/assets/pen-DBqQqU21.js`
- `ZaminexB/static/frontend/assets/phone-DKuy-Mvm.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CD4DFYQz.js`
- `ZaminexB/static/frontend/assets/ruler-rBiRbpoV.js`
- `ZaminexB/static/frontend/assets/search-B_ABxDAT.js`
- `ZaminexB/static/frontend/assets/send-Yc6OXeif.js`
- `ZaminexB/static/frontend/assets/smartphone-3M5bNRRC.js`
- `ZaminexB/static/frontend/assets/sparkles-lnp9KekZ.js`
- `ZaminexB/static/frontend/assets/tag-DAKS5Opa.js`
- `ZaminexB/static/frontend/assets/target-yYmHEy78.js`
- `ZaminexB/static/frontend/assets/trash-2-UJvcTZeF.js`
- `ZaminexB/static/frontend/assets/upload-9TEw9XyQ.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CHC9yzc2.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-3Shhb23s.js`
- `ZaminexB/static/frontend/assets/useRoles-Cg7MTFnM.js`
- `ZaminexB/static/frontend/assets/user-round-Myrqrau3.js`
- `ZaminexB/static/frontend/assets/x-DGcUX9cw.js`

ویرایش‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-COFVhHom.js`
- `ZaminexB/static/frontend/assets/ActionMenu-C6posBIY.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-BiXKkOIN.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-COu_0I1w.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Cvg6rvcn.js`
- `ZaminexB/static/frontend/assets/App-BZ0VNq8B.js`
- `ZaminexB/static/frontend/assets/AreaChart-Cbh4RGUU.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BXpbXuQP.js`
- `ZaminexB/static/frontend/assets/Badge-qUEsdJsu.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BvO_dLA-.js`
- `ZaminexB/static/frontend/assets/CityCombobox-ZQstkZ8a.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-3Rt385jJ.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DLZmrVAl.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CoVL0tVg.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-CDP9FqG7.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-Dd0bcNqQ.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-gNrOeLUn.js`
- `ZaminexB/static/frontend/assets/CrmPages-nN9JykW5.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-D2yFT_XB.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CjfgqOE7.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CDcCBra_.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-XuydhTZx.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-B2EJxos8.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BWgXHtEZ.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DjFDC0QM.js`
- `ZaminexB/static/frontend/assets/Input-CnZk4CYo.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DHZNWQNY.js`
- `ZaminexB/static/frontend/assets/KpiCard-C4gnPBQu.js`
- `ZaminexB/static/frontend/assets/LocationSelect-Ccz8rYYe.js`
- `ZaminexB/static/frontend/assets/LoginPage-BXUa8Tq3.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DKfcKbpE.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BsnTxyEG.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CTIGDbUJ.js`
- `ZaminexB/static/frontend/assets/PageHeader-DhA-yEa_.js`
- `ZaminexB/static/frontend/assets/Pagination-BnvQIA4Z.js`
- `ZaminexB/static/frontend/assets/PieChart-BjV66ROq.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CTBlchFN.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DivEs_Ve.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DObhZFvo.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DlMigZdS.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage--iK4ZhXl.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BWU9jkTZ.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Da4Cv5R4.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-SthR2hhG.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DH6NxUM9.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-B2En5pd-.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CQ7lCQtA.js`
- `ZaminexB/static/frontend/assets/RadarChart-DAmKMxaF.js`
- `ZaminexB/static/frontend/assets/SelectField-CGSioS4j.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DIY060P7.js`
- `ZaminexB/static/frontend/assets/StatusBadge--BFaTeia.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-CsTqqnTD.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CjxiZwFj.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DvXZsNBK.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-Is_4nY5X.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-DB3WG7iq.js`
- `ZaminexB/static/frontend/assets/TicketsPage-Wanvyx5c.js`
- `ZaminexB/static/frontend/assets/YAxis-3lvInKRz.js`
- `ZaminexB/static/frontend/assets/archive-BdDqHXGl.js`
- `ZaminexB/static/frontend/assets/arrow-left-QjqEfhD1.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-bV7NYPGm.js`
- `ZaminexB/static/frontend/assets/building-CVjjvX2K.js`
- `ZaminexB/static/frontend/assets/chevron-up-BP2MVF0U.js`
- `ZaminexB/static/frontend/assets/circle-alert-Dw7HQoow.js`
- `ZaminexB/static/frontend/assets/clock-3-D0QKAH3b.js`
- `ZaminexB/static/frontend/assets/clock-nus_tURp.js`
- `ZaminexB/static/frontend/assets/download-Yit9qufI.js`
- `ZaminexB/static/frontend/assets/eye-CLlAWPRi.js`
- `ZaminexB/static/frontend/assets/funnel-Du2_1w42.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Dc9cVS-c.js`
- `ZaminexB/static/frontend/assets/history-DrZ0hUB7.js`
- `ZaminexB/static/frontend/assets/image-CDiVhAxX.js`
- `ZaminexB/static/frontend/assets/index-B7VdjWpi.js`
- `ZaminexB/static/frontend/assets/layers-bBVRcz3R.js`
- `ZaminexB/static/frontend/assets/leaflet-gqMNvmVX.js`
- `ZaminexB/static/frontend/assets/list-JjDpWSi0.js`
- `ZaminexB/static/frontend/assets/loader-circle-Cp6vNFbI.js`
- `ZaminexB/static/frontend/assets/mail-B5no9k-f.js`
- `ZaminexB/static/frontend/assets/main-mV69Sz8k.js`
- `ZaminexB/static/frontend/assets/message-square-Bm6XHVIq.js`
- `ZaminexB/static/frontend/assets/pageQuery-C-b-vAn4.js`
- `ZaminexB/static/frontend/assets/pen-DZweWdFI.js`
- `ZaminexB/static/frontend/assets/phone-CtP9crB-.js`
- `ZaminexB/static/frontend/assets/refresh-cw-t4pRuz-z.js`
- `ZaminexB/static/frontend/assets/ruler-B47qCdY_.js`
- `ZaminexB/static/frontend/assets/search-CtUjTqw8.js`
- `ZaminexB/static/frontend/assets/send-Bhuf0cCM.js`
- `ZaminexB/static/frontend/assets/smartphone-CKS3ikGQ.js`
- `ZaminexB/static/frontend/assets/sparkles-C4bl92mD.js`
- `ZaminexB/static/frontend/assets/tag-Bx3pue1a.js`
- `ZaminexB/static/frontend/assets/target-DmsmjHQK.js`
- `ZaminexB/static/frontend/assets/trash-2-CBqJdL4d.js`
- `ZaminexB/static/frontend/assets/upload-DL-8FqYU.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BdjFZuwW.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B459V-EF.js`
- `ZaminexB/static/frontend/assets/useRoles-D_9pIqpR.js`
- `ZaminexB/static/frontend/assets/user-round-Ctw_st13.js`
- `ZaminexB/static/frontend/assets/x-DSMhaoAm.js`
