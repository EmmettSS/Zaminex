# بازدید و مذاکره مستقل هر فایل، چاپ بازدید و مقایسه — ۳ نوامبر ۲۰۲۶

## خواسته و رفتار

کاربر طرح برگه بازدید گروهی و ثبت مستقل نتایج/مذاکره چند فایل یک درخواست را تأیید کرد و سپس چاپ مقایسه را خواست. شروع مذاکره یک فایل نباید بازدیدهای دیگر را قفل کند. قفل fieldset ویزارد برای مرور مرحله بازدیدِ درخواست ACTIVE برداشته شد؛ سایر مراحل گذشته و درخواست بسته با این استثنا فعال نمی‌شوند. کنترل مجوزهای اقدام و نسخه و سرویس سرور حفظ شده است. هر کارت بازدید، نتیجه و شروع/مشاهده مذاکره خود را دارد. منطق backend از قبل مذاکره فعال را بر اساس درخواست/فایل مستقل نگه می‌داشت و تکرار همان فایل را برمی‌گرداند؛ این نوبت آزمون API مسیر دو فایل این قرارداد را می‌سنجد، نه مذاکره نمایشی فرانت.

چاپ برگه بازدیدها در تب بازدید جزئیات و ویزارد مودال انتخاب دارد؛ پیش‌فرض بازدیدهای بی‌نتیجه است، انتخاب همه/پاک‌کردن/انتخاب تک‌تک ممکن است و لغوشده‌ها وارد نمی‌شوند. خروجی A4 عمودی برای هر فایل عنوان، شناسه فایل و بازدید، زمان تهران، نشانی، مسئول و موبایل مسئول بازدید، چهار مربع کاغذی مورد پسند/بدون تمایل/انجام نشد/هنوز تصمیم نگرفته و فضای یادداشت دارد. اطلاعات غایب ثبت نشده/جای دستی دارد؛ مقدار ساختگی ندارد. نشانی و شماره فقط در serializer موجودِ بازدیدِ مجاز خواندنی افزوده شدند؛ مجوز و دامنه queryset دست‌نخورده و روابط قبلاً select_related هستند.

تیک‌های برگه فقط کاغذی‌اند؛ سیستم خودکار از چاپ نتیجه ثبت نمی‌کند. نتیجه مثبت/منفی با مودال موجود وارد می‌شود؛ حالت تصمیم‌نگرفته روی کاغذ الزام به نتیجه نهایی ایجاد نمی‌کند. این نوبت enum یا وضعیت دائمی جدید تصمیم‌نگرفته/انجام‌نشده به دیتابیس اضافه نشده است.

چاپ مقایسه در مودال پس از حداقل دو انتخاب و دریافت کامل ویژگی‌ها فعال است. جدول منتخب‌ها، عکس/مشخصات/امکانات دارد/ندارد/ثبت نشده و بازخورد فعلی در A4 افقی چاپ می‌شوند؛ دکمه‌ها و ردیف اقدام نظر متقاضی حذف می‌شوند. چاپ هنگام خطا یا دریافت ناقص ویژگی‌ها فعال نیست. خروجی از DOM مجاز موجود کپی می‌شود؛ متن کاربر HTML اجراشدنی نمی‌شود. چاپ در iframe جدا از پنل است، کنترل‌ها حذف و برای تصاویر تا دریافت یا حداکثر سه ثانیه صبر می‌شود؛ پس از چاپ یا چاپ بعدی frame جمع می‌شود. به backend برای چاپ چیزی نوشته یا ارسال نمی‌شود.

## فایل‌های این نوبت و دلیل

- `ZaminexF/src/features/crm/components/ViewingPrintSheet.tsx` (جدید): انتخاب بازدید و ساخت برگه از داده واقعی مجاز.
- `ZaminexF/src/features/crm/lib/printCrmContent.ts` (جدید): چاپ مستقل متن/DOM امن، اندازه کاغذ، حذف کنترل‌ها، آمادگی عکس و پاک‌سازی.
- `ZaminexF/src/features/crm/components/IntroductionsComparison.tsx`: دکمه چاپ، ref جدول، بازخورد خواندنی و حذف اقدام‌ها از چاپ.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: چاپ بازدیدهای درخواست منتخب.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: چاپ بازدیدها و رفع قفل بازدید گذشته درخواست فعال هنگام ادامه مذاکره فایل دیگر.
- `ZaminexB/apps/crm/serializers.py`: property_address و coordination_phone خواندنی در ViewingSerializer برای برگه.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: آزمون مستقل دو بازدید/دو مذاکره، تکرارنشدن و نشانی برگه.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: بازماندن اقدام کارت دوم با وجود مذاکره کارت اول در ویزارد.
- `ZaminexF/src/features/crm/viewingPrintSheet.runtime.test.tsx` (جدید): انتخاب، حذف لغوشده، متن امن، داده/جای تیک و یادداشت چاپ.
- `ZaminexF/src/features/crm/introductionComparison.runtime.test.tsx`: چاپ منتخب‌ها و ویژگی واقعی بدون دکمه عملیاتی.
- `DESIGN.md`: تصمیم چاپ و استقلال بازدیدها.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/multiple-viewings-print-comparison-2026-11-03.fa.md`: همین گزارش.

## بررسی و انتقال

مجموعه کامل فرانت ۵۹۹ آزمون در ۷۳ فایل موفق. پس از تکمیل کوچک انتظار آمادگی چاپ و wrapper استاندارد DOM، ۹ آزمون چاپ/مقایسه دوباره موفق؛ lint/build نهایی موفق (۱۲٫۸۲ ثانیه)، check پس از ساخت بدون ایراد و diff-check سورس موفق. ۲۸ آزمون هدفمند قبل از آن موفق بودند. اجرای ۳۰ آزمون workflow، ۲۹ موفق و آزمون تازه خطای fixture داشت (ابتدا created_by فایل و سپس ارتباط مالک ملک آزمایشی جا افتاده بود)؛ fixture اصلاح و نتیجه اجرای مجدد در یادداشت پایان ثبت می‌شود. هیچ validation محصول برای سبزشدن تست حذف نشد. هشدار موجود locale پایگاه مستقل pg_trgm در آزمون هست.

مرورگر و چاپ واقعی طبق دستور کاربر اجرا نشدند؛ نتیجه آزمون DOM تأیید کاغذ/مرورگر نیست. کل بک‌اند خارج workflow اجرا نشد. مدل/migration، تنظیمات، وابستگی و داده اصلی تغییر نکردند. بک‌اند با فیلدهای افزایشی serializer، سورس فرانت و build هم‌نسخه منتقل؛ سرویس backend reload و خروجی build ارائه یا در مقصد ساخته شود. commit/push/استقرار انجام نشده است. تغییرات قبلی مخزن به این نوبت نسبت داده نشده‌اند.

## مسیر دقیق خروجی ساخت نسبت به ابتدای نوبت

ساخته:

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

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-DyHJnjZa.js`
- `ZaminexB/static/frontend/assets/ActionMenu-83FPU4VI.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DnuyzxnJ.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Dwz9Eu_m.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-D57OtBJW.js`
- `ZaminexB/static/frontend/assets/App-BIJsq_y9.js`
- `ZaminexB/static/frontend/assets/AreaChart-D7Ii2pVw.js`
- `ZaminexB/static/frontend/assets/AttributesPage-C6Om36rB.js`
- `ZaminexB/static/frontend/assets/Badge-CjuOqd_s.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DbbYH_di.js`
- `ZaminexB/static/frontend/assets/CityCombobox-D4OeXvq0.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-B8AvYsua.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BN57Bj_3.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-u-jGFBgA.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BsysUWPA.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-ZdgX_Mxy.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-2NTwiUHj.js`
- `ZaminexB/static/frontend/assets/CrmPages-DACjikW6.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DXf_X7zd.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DYbHv3dc.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BlP0Qwtv.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CZeZuQ6Q.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-B7-vYVpb.js`
- `ZaminexB/static/frontend/assets/EmptyChart-uONI5k0S.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DaNe0AGG.js`
- `ZaminexB/static/frontend/assets/Input-CJMQMPZs.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DI_jZqOQ.js`
- `ZaminexB/static/frontend/assets/KpiCard-BaarvCB-.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DX2VeIP8.js`
- `ZaminexB/static/frontend/assets/LoginPage-Y8Vqc4D3.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Dnb8h9sE.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-xeoWlxxX.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-COnK1jkx.js`
- `ZaminexB/static/frontend/assets/PageHeader-BJKtFOrE.js`
- `ZaminexB/static/frontend/assets/Pagination-Bxyld5MG.js`
- `ZaminexB/static/frontend/assets/PieChart-CPSR9P-o.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DRrlkJvz.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DLKM3WIE.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BrMI_dX4.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BPToYxp_.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-Dwu1M8xO.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DwDTZ1yI.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CED1W6Gt.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-1DC6tox1.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-fzAujEib.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-yc3MRX4H.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DijPG2xF.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CXSlO9iE.js`
- `ZaminexB/static/frontend/assets/RadarChart-DjpCB7tG.js`
- `ZaminexB/static/frontend/assets/SelectField-phZAqHEE.js`
- `ZaminexB/static/frontend/assets/SettingsPage-C-ks5hna.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BK6eInIl.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BHXNF68t.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CSdf5fCx.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BvUg0W_Z.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CNTR5W87.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BOV52Vu_.js`
- `ZaminexB/static/frontend/assets/TicketsPage-_9XPsTL_.js`
- `ZaminexB/static/frontend/assets/YAxis-BXYlbAEA.js`
- `ZaminexB/static/frontend/assets/archive-C7yzn530.js`
- `ZaminexB/static/frontend/assets/arrow-left-B1xyeprz.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CzyQPf61.js`
- `ZaminexB/static/frontend/assets/building-BG8DLYUJ.js`
- `ZaminexB/static/frontend/assets/chevron-up-Nr1WnSVj.js`
- `ZaminexB/static/frontend/assets/circle-alert-Bd3Zlek7.js`
- `ZaminexB/static/frontend/assets/clock-3-DnUsqml4.js`
- `ZaminexB/static/frontend/assets/clock-C0WYEify.js`
- `ZaminexB/static/frontend/assets/download-7uwTo6U4.js`
- `ZaminexB/static/frontend/assets/eye-N5jndwA2.js`
- `ZaminexB/static/frontend/assets/funnel-aECvU7re.js`
- `ZaminexB/static/frontend/assets/grip-vertical-W7kgigJx.js`
- `ZaminexB/static/frontend/assets/history-BG9dIx3a.js`
- `ZaminexB/static/frontend/assets/image-BnCsKjPo.js`
- `ZaminexB/static/frontend/assets/layers-Drc7uB3c.js`
- `ZaminexB/static/frontend/assets/leaflet-vuxzWZaM.js`
- `ZaminexB/static/frontend/assets/list-Cm0rnjZU.js`
- `ZaminexB/static/frontend/assets/loader-circle-D6ELr7on.js`
- `ZaminexB/static/frontend/assets/mail-CEEMIl3A.js`
- `ZaminexB/static/frontend/assets/main-C_SBU6ud.js`
- `ZaminexB/static/frontend/assets/message-square-CdR2prlS.js`
- `ZaminexB/static/frontend/assets/pageQuery-CmnnMHAt.js`
- `ZaminexB/static/frontend/assets/pen-R6gBhcYe.js`
- `ZaminexB/static/frontend/assets/phone-C82Xa87e.js`
- `ZaminexB/static/frontend/assets/refresh-cw-mmCrsm9u.js`
- `ZaminexB/static/frontend/assets/ruler-DM_rYYCc.js`
- `ZaminexB/static/frontend/assets/search-BsYnqOXj.js`
- `ZaminexB/static/frontend/assets/send-CEYQTOTK.js`
- `ZaminexB/static/frontend/assets/smartphone-dZ2nRhZO.js`
- `ZaminexB/static/frontend/assets/sparkles-C6wazPuB.js`
- `ZaminexB/static/frontend/assets/tag-op4Lfx83.js`
- `ZaminexB/static/frontend/assets/target-BAVv9xHo.js`
- `ZaminexB/static/frontend/assets/trash-2-B1fosHa8.js`
- `ZaminexB/static/frontend/assets/upload-CE487xkF.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-B-pBdNYI.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-Bw26ZM-D.js`
- `ZaminexB/static/frontend/assets/useRoles-CJki9ZE3.js`
- `ZaminexB/static/frontend/assets/user-round-Bg9QUy2N.js`
- `ZaminexB/static/frontend/assets/x-DFLo464x.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`


نتیجه نهایی اجرای مجدد: آزمون API دو فایل/دو مذاکره پس از اصلاح fixture با موفقیت گذشت؛ بازدید دوم پس از شروع مذاکره اول نتیجه گرفت، مذاکره دوم مستقل ساخته شد، ارسال تکراری همان مذاکره را برگرداند و نشانی واقعی بازدید در API تأیید شد. ۲۹ آزمون دیگر در اجرای قبلی موفق بودند؛ اجرای کامل ۳۰تایی پس از اصلاح fixture تکرار نشد.
