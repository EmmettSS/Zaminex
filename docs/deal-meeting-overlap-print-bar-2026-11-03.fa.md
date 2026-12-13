# تداخل جلسه مذاکره و نوار چاپ بازدید — ۳ نوامبر ۲۰۲۶

## تصمیم نهایی و رفتار

کاربر ابتدا منع هم‌پوشانی قرار را خواست و سپس تصریح کرد بازدید سخت‌گیرانه محدود نشود: یک مشاور می‌تواند چهار ملک را در یک ساعت همراه متقاضی ببیند. بنابراین بازدیدها هیچ کنترل زمانی تازه‌ای ندارند. تعداد پرونده‌های مذاکره و مسیر مستقل قرارداد/پرداخت هر فایل نیز قفل نشده است. شروع پرونده مذاکره از تعیین زمان جلسه آن جداست.

قبلاً Deal تنها started_at خودکار زمان ایجاد داشت و جلسه برنامه‌ریزی‌شده نداشت. دو فیلد nullable meeting_at و meeting_ends_at اضافه شدند؛ پرونده‌های قدیمی جلسه ساختگی یا backfill ندارند. در بخش مذاکره جزئیات درخواست، ویزارد و صفحه مستقل مذاکره، مؤلفه مشترک تعیین/تغییر/لغو جلسه و زمان ثبت‌شده نمایش داده می‌شود. شروع و پایان تایپی/تقویم شمسی قابل تنظیم‌اند؛ پس از نخستین انتخاب شروع، پایان یک ساعت بعد پیشنهاد می‌شود و قابل تغییر است. زمان جلسه اجباری برای ایجاد پرونده مذاکره نیست.

endpoint واقعی versioned `POST /crm/api/deals/{id}/schedule_meeting/` مجوز deal.manage، دیدپذیری queryset، مسئول/مشارکت مجاز، درخواست ACTIVE و مرحله NEGOTIATION/AGREED را بررسی می‌کند. تاریخ آینده و پایان بعد از شروع الزامی است. بازه نیمه‌باز است: پایان یک جلسه و شروع بعدی در همان لحظه مجاز. جلسه دیگر همان assigned_to در تمام درخواست‌های ACTIVE و مراحل مذاکره/توافق‌شده با شرط start < other_end و end > other_start رد می‌شود؛ پیام عمومی اطلاعات پرونده دیگر را افشا نمی‌کند. lock ردیف مشاور برای سریال‌کردن رزروهای هم‌زمان بین پرونده‌هاست. جلسه خود رکورد هنگام ویرایش مستثناست؛ مشاور متفاوت هم‌زمان مجاز. cancel=true فقط زمان جلسه را پاک می‌کند و پرونده مذاکره را نمی‌بندد. نسخه افزایش و رویداد واقعی ثبت می‌شود؛ فیلدهای زمان read_only serializer هستند و تغییر عمومی CrmBase نیز مجاز نیست. چندجلسه تکرارشونده/همراهان جلسه در این نوبت اضافه نشده‌اند؛ هر پرونده یک جلسه برنامه‌ریزی‌شده قابل جایگزینی دارد و کنترل روی مسئول پرونده است.

درخواست بعدی کاربر از تصویر: چاپ بازدید مانند نوار مقایسه باشد. نوار مستقل با عنوان/توضیح راست و دکمه چپ، همان اندازه و سبک نوار مقایسه اضافه شد؛ مودال انتخاب و محتوای برگه قبلی حفظ است.

## مسیر دقیق فایل‌ها و دلیل

- `ZaminexB/apps/crm/models.py`: دو تاریخ nullable جلسه روی Deal.
- `ZaminexB/apps/crm/migrations/0016_deal_meeting_times.py` (جدید): افزودن دو ستون بدون تغییر رکوردهای قدیمی.
- `ZaminexB/apps/crm/serializers.py`: خروجی خواندنی زمان جلسه.
- `ZaminexB/apps/crm/services/inquiry_workflow.py`: مجوز، نسخه، بازه زمانی، قفل مشاور و کنترل تداخل/لغو.
- `ZaminexB/apps/crm/views.py`: action اختصاصیِ idempotent تنظیم جلسه با get_object مجاز.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: هم‌پوشانی، مجاورت، ویرایش خود، پایان نامعتبر، مشاور متفاوت، نسخه منقضی، لغو و حفظ چند مذاکره.
- `ZaminexF/src/features/crm/components/DealMeetingActions.tsx` (جدید): نمایش و مودال زمان جلسه، پایان پیشنهادی، خطای واقعی سرور/refresh/مجوز/busy و لغو.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: اتصال مؤلفه جلسه در هر مذاکره درخواست.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: اتصال مؤلفه جلسه در مذاکره ویزارد.
- `ZaminexF/src/features/crm/pages/DealsPage.tsx`: اتصال مؤلفه جلسه در صفحه مستقل همان مذاکره.
- `ZaminexF/src/features/crm/dealMeetingActions.runtime.test.tsx` (جدید): ارسال تاریخ/نسخه، پایان قابل تغییر، خطای برخورد و لغو بدون بستن پرونده.
- `ZaminexF/src/features/crm/components/ViewingPrintSheet.tsx`: نوار چاپ مطابق تصویر کاربر.
- `DESIGN.md`: تصمیم نهایی عدم محدودیت بازدید، جلسه مستقل و نوار چاپ.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/deal-meeting-overlap-print-bar-2026-11-03.fa.md`: همین گزارش.

## بررسی و انتقال

۸ آزمون گروه DealAndContractTests بک‌اند موفق، شامل آزمون تازه بازه/لغو/نسخه؛ ۲۱ آزمون سه فایل فرانت موفق. تست هم‌زمانی چند connection و مرورگر/چاپ واقعی طبق درخواست کاربر اجرا نشد؛ وجود lock به معنی ادعای اجرای تست رقابت نیست. کل بک‌اند و کل فرانت این نوبت اجرا نشدند. هشدار locale موجود pg_trgm پایگاه آزمون مستقل باقی است. lint/build اولیه و check پس از آن موفق؛ نتیجه ساخت/بررسی نهایی پس از نوار چاپ در یادداشت پایان ثبت می‌شود.

migration 0016 محلی اجرا و OK شد. در مقصد حتماً پیش از سرویس‌دهی کد جدید migration اجرا و backend reload شود؛ سورس فرانت و خروجی build هم‌نسخه منتقل یا build مقصد انجام شود. warning موقت manifest هنگام اجرای migrate هم‌زمان با ساخت، با پایان build رفع شد. داده اصلی کاربران اصلاح نشد، تنها دو ستون nullable اضافه شد؛ تنظیمات و وابستگی تغییر نکردند. commit/push/استقرار خارجی انجام نشده است؛ تغییرهای قبلی مخزن به این نوبت نسبت داده نمی‌شوند.


نتیجه نهایی: پس از نوار چاپ ۴ آزمون چاپ/جلسه موفق، lint/build نهایی ۹٫۱۶ ثانیه موفق؛ check پس از ساخت بدون ایراد و makemigrations --check --dry-run بدون تغییرِ ثبت‌نشده بود.

## خروجی ساخت نسبت به ابتدای نوبت

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-D1yAKvZg.js`
- `ZaminexB/static/frontend/assets/ActionMenu-D0RRKkKf.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DtMIyBKZ.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DbYY0Oxu.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B_mjhWqk.js`
- `ZaminexB/static/frontend/assets/App-DQgPf8-x.js`
- `ZaminexB/static/frontend/assets/AreaChart-BmKqY-_K.js`
- `ZaminexB/static/frontend/assets/AttributesPage-Cyog2vFP.js`
- `ZaminexB/static/frontend/assets/Badge-4E2YBROY.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-D1q-qzRv.js`
- `ZaminexB/static/frontend/assets/CityCombobox-C1OOF6DJ.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-CbY8Nght.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Bi4cJy1X.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CpS547zK.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DHEN_dKq.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-D4GsWqQh.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DhG7uZ8x.js`
- `ZaminexB/static/frontend/assets/CrmPages-DprW5W9G.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CqOS2Fwb.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-Bs2xajWd.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-D3isonpD.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-Dzn5LGE8.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CwrO0Ote.js`
- `ZaminexB/static/frontend/assets/EmptyChart-ur8LGDGe.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-B56FdbSf.js`
- `ZaminexB/static/frontend/assets/Input-BkRJullO.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CTr4JjgD.js`
- `ZaminexB/static/frontend/assets/KpiCard-BU0Wetd4.js`
- `ZaminexB/static/frontend/assets/LocationSelect-_qxHqRcI.js`
- `ZaminexB/static/frontend/assets/LoginPage-B6B7GuAE.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CJy_w5iW.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-75dxw-EJ.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BlYU3mTX.js`
- `ZaminexB/static/frontend/assets/PageHeader-BIrAqUKb.js`
- `ZaminexB/static/frontend/assets/Pagination-m1rmt4bD.js`
- `ZaminexB/static/frontend/assets/PieChart-bQliClqr.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-hSk-eJL6.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D4PAC578.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-1BwlKSHr.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CMlgOWHT.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-aHb6ELlo.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-BORBTpCL.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CO4zQEGi.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-B6KmQ8jk.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DqbXmwie.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-UyjSSa7R.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CXw8ogjn.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-C2b_PtP3.js`
- `ZaminexB/static/frontend/assets/RadarChart-D1vw6ByA.js`
- `ZaminexB/static/frontend/assets/SelectField-Buf8nBWM.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CkdREnQb.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CHY9PVo5.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Cop1r3dh.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Cjb3O9ib.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BpVDXNNo.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-B0yG0hO7.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-C7XAouw1.js`
- `ZaminexB/static/frontend/assets/TicketsPage-7I4zat_2.js`
- `ZaminexB/static/frontend/assets/YAxis-B6hoSK3G.js`
- `ZaminexB/static/frontend/assets/archive-BS-oWmHi.js`
- `ZaminexB/static/frontend/assets/arrow-left-B8NDk6Gm.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-LQzMKMNJ.js`
- `ZaminexB/static/frontend/assets/building-C9HrZpA_.js`
- `ZaminexB/static/frontend/assets/chevron-up-CGxr4MKa.js`
- `ZaminexB/static/frontend/assets/circle-alert-CJyKJriw.js`
- `ZaminexB/static/frontend/assets/clock-3-BTkyng35.js`
- `ZaminexB/static/frontend/assets/clock-CeR8VFXp.js`
- `ZaminexB/static/frontend/assets/download-PvPyQS2M.js`
- `ZaminexB/static/frontend/assets/eye-DW34ZfSj.js`
- `ZaminexB/static/frontend/assets/funnel-2G3Qx927.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DRHJAw8r.js`
- `ZaminexB/static/frontend/assets/history-BA387VMa.js`
- `ZaminexB/static/frontend/assets/image-CZuU1btr.js`
- `ZaminexB/static/frontend/assets/layers-BNQaXgaB.js`
- `ZaminexB/static/frontend/assets/leaflet-c43zzKlf.js`
- `ZaminexB/static/frontend/assets/list-CPKRftyI.js`
- `ZaminexB/static/frontend/assets/loader-circle-Bo7btE4Q.js`
- `ZaminexB/static/frontend/assets/mail-C7g9ccLX.js`
- `ZaminexB/static/frontend/assets/main-MS-3wL3s.js`
- `ZaminexB/static/frontend/assets/message-square-Cj8-iuQZ.js`
- `ZaminexB/static/frontend/assets/pageQuery-NCo44Zqu.js`
- `ZaminexB/static/frontend/assets/pen-CIecHkZV.js`
- `ZaminexB/static/frontend/assets/phone-ByZfB9yF.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CXg8z05n.js`
- `ZaminexB/static/frontend/assets/ruler-2u8PC6gM.js`
- `ZaminexB/static/frontend/assets/search-CK8d5Qdj.js`
- `ZaminexB/static/frontend/assets/send-Bd9LnVQq.js`
- `ZaminexB/static/frontend/assets/smartphone-De0LWZ3R.js`
- `ZaminexB/static/frontend/assets/sparkles-nviHQUYM.js`
- `ZaminexB/static/frontend/assets/tag-CIyWgvaM.js`
- `ZaminexB/static/frontend/assets/target-Cx3XpWE5.js`
- `ZaminexB/static/frontend/assets/trash-2-CwjpcQQf.js`
- `ZaminexB/static/frontend/assets/upload-BYjig_Zv.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BdqjmTKJ.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B0o6ynSA.js`
- `ZaminexB/static/frontend/assets/useRoles-CHK5R2sx.js`
- `ZaminexB/static/frontend/assets/user-round-DG8_pFas.js`
- `ZaminexB/static/frontend/assets/x-D_11paEQ.js`

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-D32KPzb7.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BMcT6ceY.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-BPccfb5Z.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DAP3Aeej.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-C9jNJte2.js`
- `ZaminexB/static/frontend/assets/App-CkwKBs_8.js`
- `ZaminexB/static/frontend/assets/AreaChart-0ATrvrWC.js`
- `ZaminexB/static/frontend/assets/AttributesPage-Bo-tsfm6.js`
- `ZaminexB/static/frontend/assets/Badge-Bt_ixQ-R.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DCVx9Rzq.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BqPt7ewz.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-D8n9FtIE.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DmJuocs8.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-BoN8DQPr.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DNa_9l3w.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-6SxFEpoC.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DaQny_sb.js`
- `ZaminexB/static/frontend/assets/CrmPages-D-SBINnk.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-Ch7T7U_t.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-BXPAvThX.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CZqwygaS.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CPPbOAW5.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BNJpVgx5.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BQKtXmAT.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-LzvVKsUj.js`
- `ZaminexB/static/frontend/assets/Input-iZ3oLMX7.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-D2lreiFZ.js`
- `ZaminexB/static/frontend/assets/KpiCard-BiJxkLGB.js`
- `ZaminexB/static/frontend/assets/LocationSelect-sbSk-ZKZ.js`
- `ZaminexB/static/frontend/assets/LoginPage-DJ1WrUTH.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CZIFXKZI.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-CY7URHJL.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DuXc1Zy2.js`
- `ZaminexB/static/frontend/assets/PageHeader-CORVxuOR.js`
- `ZaminexB/static/frontend/assets/Pagination-Bzk3oS-I.js`
- `ZaminexB/static/frontend/assets/PieChart-UdSWYmOS.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-B0KhiM17.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-BP3gx25l.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BLeFafwU.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BcbjqKpy.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-FGgB9qbB.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-fZYIRYe7.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BeYj34Gl.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-B8baze9F.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DJaWMyjM.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DM5ln7R6.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CjDVqP7i.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-D6czbGOM.js`
- `ZaminexB/static/frontend/assets/RadarChart-iCRH7BtL.js`
- `ZaminexB/static/frontend/assets/SelectField--vvTExB6.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Oh3Gh8rA.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BYKDTtQt.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-3kGsqeeX.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DbJW5fs6.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CxZc8Aab.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-C3D6x0Jd.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BX6_Biw4.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BsUMX1hJ.js`
- `ZaminexB/static/frontend/assets/YAxis-CKwGDzQq.js`
- `ZaminexB/static/frontend/assets/archive-Li1jkTIZ.js`
- `ZaminexB/static/frontend/assets/arrow-left-BtmifbrI.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DRA8wg4A.js`
- `ZaminexB/static/frontend/assets/building-Dy1-WWkl.js`
- `ZaminexB/static/frontend/assets/chevron-up-B2B6_N-Y.js`
- `ZaminexB/static/frontend/assets/circle-alert-C_0mPJOZ.js`
- `ZaminexB/static/frontend/assets/clock-3-DqLQCc7-.js`
- `ZaminexB/static/frontend/assets/clock-DTdI9mEC.js`
- `ZaminexB/static/frontend/assets/download-DX1ILtdW.js`
- `ZaminexB/static/frontend/assets/eye-Cbqrom6o.js`
- `ZaminexB/static/frontend/assets/funnel-CERAAPFi.js`
- `ZaminexB/static/frontend/assets/grip-vertical-BnMtSx9K.js`
- `ZaminexB/static/frontend/assets/history-BeUCZKOv.js`
- `ZaminexB/static/frontend/assets/image-D605UJNi.js`
- `ZaminexB/static/frontend/assets/layers-CQfnkncn.js`
- `ZaminexB/static/frontend/assets/leaflet-CkGTTFli.js`
- `ZaminexB/static/frontend/assets/list-BYlCVQLN.js`
- `ZaminexB/static/frontend/assets/loader-circle-hXwQ8xH0.js`
- `ZaminexB/static/frontend/assets/mail-DMgyELfF.js`
- `ZaminexB/static/frontend/assets/main-DlXlZbIJ.js`
- `ZaminexB/static/frontend/assets/message-square-BSDlNs0t.js`
- `ZaminexB/static/frontend/assets/pageQuery-B6kFs-rq.js`
- `ZaminexB/static/frontend/assets/pen-DwHeqX__.js`
- `ZaminexB/static/frontend/assets/phone-BTFqk55y.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CEyCQEz-.js`
- `ZaminexB/static/frontend/assets/ruler-C0O81O8K.js`
- `ZaminexB/static/frontend/assets/search-BULMLjni.js`
- `ZaminexB/static/frontend/assets/send-Br_xuhmb.js`
- `ZaminexB/static/frontend/assets/smartphone-D-SIu0L9.js`
- `ZaminexB/static/frontend/assets/sparkles-C3KjXEy_.js`
- `ZaminexB/static/frontend/assets/tag-B-za5x83.js`
- `ZaminexB/static/frontend/assets/target-B-RbjHMZ.js`
- `ZaminexB/static/frontend/assets/trash-2-CBbiyrfB.js`
- `ZaminexB/static/frontend/assets/upload-BYtH5r40.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CE7Wyjcf.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CH83ip5J.js`
- `ZaminexB/static/frontend/assets/useRoles-Bhd38STW.js`
- `ZaminexB/static/frontend/assets/user-round-CR9wh9Tf.js`
- `ZaminexB/static/frontend/assets/x-q5M2TraD.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
