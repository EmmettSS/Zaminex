# راهنمای درخواست، یافته‌های باز و قفل انتظار تأیید — ۲ نوامبر ۲۰۲۶

## خواسته و رفتار نهایی

کاربر خواست راهنمای «الان چه کاری انجام بدهم؟» در متقاضی هم باشد و V07/V12/V13/V09 اصلاح شوند؛ سپس تصریح کرد ثبت موفق مشاور باید گام اول را تمام و گام دوم را در انتظار تأیید نشان دهد، با نتیجه خواندنی و بدون اجازه تغییر فرم. این تصمیم جایگزین اجازه قبلی ذخیره نیاز پیش از تأیید مدیر است؛ نوشته‌های قبلی برای سابقه حفظ شده‌اند.

- راهنمای یکسان از stepGuidance موجود در ویزارد و جزئیات درخواست نمایش داده می‌شود؛ جزئیات در همه تب‌ها راهنما و در صورت مجازبودن، مسیر ورود به مرحله جاری دارد. ثبت تازه مدیر و مشاور متن متفاوت دارند؛ درخواست بسته اقدام تازه پیشنهاد نمی‌دهد.
- V07: نوع معامله، بودجه، متراژ و منطقه در قسمت اصلی مانده‌اند؛ انواع ملک و شروط ضروری در جزئیات تکمیلی اختیاری جمع‌شونده‌اند. داده ذخیره‌شده با بستن جزئیات حذف نمی‌شود.
- V12: تب‌های معرفی، بازدید، پیگیری، مذاکره و قرارداد، حالت خالی با توضیح گام بعد و راه ادامه دارند. فرم پیگیری تازه در همان تب است؛ مسیر قرارداد اختیار جدیدی به مشاور نمی‌دهد.
- V13: پیش‌نیاز پیشنهادها تکمیل نیاز و تأیید و ارجاع واقعی سرور است. نبود پیشنهاد با علل احتمالی و دکمه بازبینی نیاز برای ویرایشگر مجاز همراه است؛ علت قطعی بدون پاسخ سرور ساخته نمی‌شود. تغییر معیار باید با تأیید متقاضی باشد.
- V09: تب‌های مرتبط هنگام انتخاب جدا دریافت می‌شوند؛ خطای یک تب مانع مشاهده خلاصه و نیاز نمی‌شود. هنگام بارگذاری یا خطا پیام خالی و نتیجه صفر نمایش داده نمی‌شود؛ خطا فارسی با تلاش مجدد همان بخش است. خطای اصلی فهرست نیز هم‌زمان «درخواستی یافت نشد» نشان نمی‌دهد. در تاریخچه مشترک، خطا و حالت خالی از هم جدا و تلاش مجدد اضافه شد.
- انتظار مدیر: نیاز همراه ثبت اولیه در همان تراکنش ایجاد ذخیره می‌شود، اما endpoint ذخیره نیاز بعد از ثبت برای درخواست PENDING به مدیر و سازنده اجازه ویرایش نمی‌دهد. پرچم داخلی initial_submission فقط آرگومان سرویس در ایجاد است و ارسال آن در بدنه API دورزن قفل نیست. can_edit_needs سرور در انتظار false است؛ پس از پذیرش و ارجاع، اختیار عادی مسئول/مدیر طبق قواعد موجود برقرار می‌ماند. پیمایش اصلاح‌شده قبلی شناسه پرونده را حفظ می‌کند و گام دوم از stage=reception سرور نمایش داده می‌شود. اطلاعات شخص و شرح و نیاز به‌صورت خواندنی باقی است؛ خلاصه نیاز شامل بودجه، متراژ، اتاق، مناطق، انواع ملک و شروط است.

## مسیر دقیق فایل‌های این نوبت

- `ZaminexB/apps/crm/services/inquiry_workflow.py`: قفل نیاز در انتظار و استثنای داخلی ثبت اولیه اتمیک.
- `ZaminexB/apps/crm/serializers.py`: اعلام false برای اختیار ویرایش نیاز پیش از پذیرش.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: اصلاح انتظار آزمون به منع تغییر پس از ثبت مطابق تصمیم تازه کاربر.
- `ZaminexB/apps/crm/tests/test_inquiry_direct_assignment.py`: نیاز اولیه معتبر، منع تغییر توسط سازنده و مدیر و منع دورزدن با پارامتر بدنه، حفظ مبلغ، سپس ارجاع واقعی.
- `ZaminexF/src/features/crm/components/NeedsEditor.tsx`: جزئیات اختیاری جمع‌شونده بدون تغییر قرارداد داده.
- `ZaminexF/src/features/crm/components/MatchPanel.tsx`: حالت خالی راهنما و اقدام بازبینی نیاز.
- `ZaminexF/src/features/crm/components/InquiryNeedsSummary.tsx`: فایل تازه برای خلاصه خواندنی اطلاعات نیاز در انتظار.
- `ZaminexF/src/features/crm/components/CasePanels.tsx`: تفکیک خطا از خالی در سوابق و تلاش مجدد؛ این اصلاح مشترک در پرونده ملک نیز استفاده می‌شود.
- `ZaminexF/src/features/crm/lib/commercialDomain.ts`: متن راهنمای نقش‌ها و درخواست بسته.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: راهنمای برجسته، خلاصه قفل‌شده انتظار و تفکیک خطا/بارگذاری پیشنهادها.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: راهنما در همه تب‌ها، دریافت مستقل تب، حالت‌های خالی و خطای جدا، قفل نیاز در انتظار و خلاصه ثبت‌شده.
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx`: آزمون‌های تازه راهنما، جزئیات اختیاری، بارگذاری/خطا/تلاش مجدد/خالی پیشنهادها، راه تب‌های خالی و خطای اصلی و سوابق.
- `ZaminexF/src/features/crm/inquiryInitialFlow.runtime.test.tsx`: آزمون خلاصه و مرحله دوم انتظار و نبود فرم ثبت/ویرایش؛ پیام فارسی دریافت ناموفق به‌جای متن سرور.
- `ZaminexF/src/features/crm/components/NeedsEditorMoney.runtime.test.tsx`: بازکردن جزئیات تکمیلی پیش از آزمون شرط مالی.
- `DESIGN.md`: تصمیم نهایی تعامل، راهنما و انتظار.
- `docs/inquiry-guidance-and-pending-lock-2026-11-02.fa.md`: همین گزارش و فهرست خروجی ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل و تصمیم جایگزین قبلی.

سورس حذف نشده و کارهای قبلی مخزن به این درخواست نسبت داده نمی‌شوند. نتیجه بررسی نهایی و فهرست دقیق دارایی‌های build در ادامه اضافه می‌شود.

## محدودیت و انتقال

مرورگر طبق دستور کاربر اجرا نشده و اصلاح کد، بسته‌شدن ارزیابی دیداری سه نقش نیست. کل بک‌اند خارج از آزمون‌های نام‌برده اجرا نشده است. داده اصلی، ساختار دیتابیس، migration، تنظیمات و وابستگی جدید تغییر نکرده‌اند. بک‌اند و فرانت هم‌نسخه منتقل و سرویس بک‌اند مطابق روش تیم reload شود. خروجی build جدید یا ساخت در مقصد لازم است؛ build کل وضعیت موجود سورس را نیز بسته‌بندی می‌کند. commit، push و استقرار خارجی انجام نشده‌اند.


## نتیجه نهایی بررسی‌ها

- ۲۸ آزمون مرتبط بک‌اند روی PostgreSQL مستقل شامل گردش درخواست، ارجاع مستقیم، ثبت شخص و عنوان معامله موفق شد؛ نسخه نهایی آزمون، منع تغییر مبلغ توسط سازنده و مدیر و قبول ثبت اولیه را بررسی می‌کند.
- مجموعه کامل فرانت پس از اصلاحات: ۵۴۱/۵۴۱ آزمون در ۶۰ فایل موفق. پس از آخرین تغییر کوچک برای ندادن شمار صفر هنگام دریافت ناموفق/بارگذاری، ۴۳ آزمون مرتبط در چهار فایل دوباره موفق شد.
- lint و build نهایی موفق؛ check محیط اصلی بدون مسئله و diff-check سورس‌های مرتبط موفق. خروجی جدید ساخته شد.
- در توسعه، آزمون‌های تازه ابتدا نقش button را برای تب دارای role=tab می‌خواستند؛ انتخابگر آزمون با نقش واقعی اصلاح شد. انتظار قدیمی متن خطای سرور با پیام عمومی فارسی تازه هماهنگ شد؛ assertهای نبود فرم تازه و نبود داده خالی هنگام خطا حفظ شدند. آزمون حفظ مبلغ یک بار انتظار دو رقم اعشار برای فیلد بدون اعشار داشت؛ به مقایسه عددی مقدار واقعی اصلاح شد. هیچ قاعده مجوز محصول برای موفق‌کردن آزمون تضعیف نشد.
- هشدار locale مربوط به پایگاه مستقل تست باقی است؛ به محیط اصلی تعمیم داده نمی‌شود. کل بک‌اند و مرورگر اجرا نشدند.

## مسیر دقیق تغییرات خروجی ساخت نهایی


ساخته‌شده (دارایی‌های build و manifest هم‌نسخه؛ خروجی دارای hash قبلی با تازه جایگزین شد):

- `ZaminexB/static/frontend/assets/AIDescription-BzdhynII.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BDrQSBhP.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Y_ErtPdb.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BEqDurMV.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Bmtl17Dj.js`
- `ZaminexB/static/frontend/assets/App-Cm8HGCSy.js`
- `ZaminexB/static/frontend/assets/AreaChart-DDi6y80k.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DZD2n4uu.js`
- `ZaminexB/static/frontend/assets/Badge-BgI1J7fe.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DwNloGzK.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DLYXsAFg.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-1yjE5kwx.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DGUQrhiL.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Z4dV1Ctg.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BoQAvVoP.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BeVV_wtV.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BwvtWjcW.js`
- `ZaminexB/static/frontend/assets/CrmPages-BclVNFNP.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-BuR58An2.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-4Pqm7KVC.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BZiYL_KN.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D4AmwBH7.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BlOkKKxI.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BwFSNj98.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-6zOeQESq.js`
- `ZaminexB/static/frontend/assets/Input-5eYF9fSd.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BbySuVsD.js`
- `ZaminexB/static/frontend/assets/KpiCard-DlwGm1HT.js`
- `ZaminexB/static/frontend/assets/LocationSelect-k2ipblZx.js`
- `ZaminexB/static/frontend/assets/LoginPage-DpsD670X.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-BuIB9EWw.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Dj_SR6mZ.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-C6QuIu7Y.js`
- `ZaminexB/static/frontend/assets/PageHeader-VeKShKaQ.js`
- `ZaminexB/static/frontend/assets/Pagination-DhSpoiEc.js`
- `ZaminexB/static/frontend/assets/PieChart-D3b7h1tc.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-Cx7O2pKR.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-D4wWBNNc.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BOBQ3Hiu.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DF9JcZC1.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-XVoqXCvt.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-D_CuL6oq.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Bdn5B6yF.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-D2QmnTZ_.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BB-ywoDY.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CHv-P71-.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CcMWywRi.js`
- `ZaminexB/static/frontend/assets/RadarChart-BVCDrsAM.js`
- `ZaminexB/static/frontend/assets/SelectField-CpE-fqK8.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BGJyQ85l.js`
- `ZaminexB/static/frontend/assets/StatusBadge-B0v1OcUh.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BFAi5h9l.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DRak_ii8.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-BLf-i9hZ.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BBd8AIm6.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-VAsg9jcP.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DD4NiFrL.js`
- `ZaminexB/static/frontend/assets/YAxis-XK54brm8.js`
- `ZaminexB/static/frontend/assets/archive-bHX-xi55.js`
- `ZaminexB/static/frontend/assets/arrow-left-BHr8XUm2.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-CMJVQ-Vu.js`
- `ZaminexB/static/frontend/assets/building-u4HusH1w.js`
- `ZaminexB/static/frontend/assets/chevron-up-kl0ae886.js`
- `ZaminexB/static/frontend/assets/circle-alert-Cepp8RDv.js`
- `ZaminexB/static/frontend/assets/clock-3-BKL9Am_M.js`
- `ZaminexB/static/frontend/assets/clock-cnK2hei8.js`
- `ZaminexB/static/frontend/assets/download-CaRRCUwr.js`
- `ZaminexB/static/frontend/assets/eye-C-GI6utZ.js`
- `ZaminexB/static/frontend/assets/funnel-CFuJ7Vhr.js`
- `ZaminexB/static/frontend/assets/grip-vertical-B4befb42.js`
- `ZaminexB/static/frontend/assets/history-Dq8m4Q93.js`
- `ZaminexB/static/frontend/assets/image-DJoHuzuc.js`
- `ZaminexB/static/frontend/assets/index-BosqK1wG.js`
- `ZaminexB/static/frontend/assets/layers-BxFVWZIF.js`
- `ZaminexB/static/frontend/assets/leaflet-BkkWtPyX.js`
- `ZaminexB/static/frontend/assets/list-CkCE-f4_.js`
- `ZaminexB/static/frontend/assets/loader-circle-CclWNES3.js`
- `ZaminexB/static/frontend/assets/mail-BI6LCyyO.js`
- `ZaminexB/static/frontend/assets/main-FGTX0qUn.js`
- `ZaminexB/static/frontend/assets/message-square-Gy3EVZ_B.js`
- `ZaminexB/static/frontend/assets/pageQuery-Bo189QFC.js`
- `ZaminexB/static/frontend/assets/pen-_43LBS7g.js`
- `ZaminexB/static/frontend/assets/phone-DI1CbVQB.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DPsdKQb1.js`
- `ZaminexB/static/frontend/assets/ruler-DUsF8309.js`
- `ZaminexB/static/frontend/assets/search-CjTLIXEu.js`
- `ZaminexB/static/frontend/assets/send-D9ks5g3b.js`
- `ZaminexB/static/frontend/assets/smartphone-B6FaBaJD.js`
- `ZaminexB/static/frontend/assets/sparkles-Cw5GHc8S.js`
- `ZaminexB/static/frontend/assets/tag-BERcl2Ng.js`
- `ZaminexB/static/frontend/assets/target-DS4_FWOb.js`
- `ZaminexB/static/frontend/assets/trash-2-Bj3cJQWg.js`
- `ZaminexB/static/frontend/assets/upload-B9scLS0w.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-JbRSkRJ6.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-pXIS_bF3.js`
- `ZaminexB/static/frontend/assets/useRoles-D4fM0xhJ.js`
- `ZaminexB/static/frontend/assets/user-round-BfOGowej.js`
- `ZaminexB/static/frontend/assets/x-kzQhFDrw.js`

ویرایش‌شده (دارایی‌های build و manifest هم‌نسخه؛ خروجی دارای hash قبلی با تازه جایگزین شد):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (دارایی‌های build و manifest هم‌نسخه؛ خروجی دارای hash قبلی با تازه جایگزین شد):

- `ZaminexB/static/frontend/assets/AIDescription-DIFhEsjq.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CQS3rQa2.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-FztBG26X.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CQ-qKWEo.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-BbJBJmLf.js`
- `ZaminexB/static/frontend/assets/App-ASZd9JyY.js`
- `ZaminexB/static/frontend/assets/AreaChart-DnxcBT40.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DjGQYXVZ.js`
- `ZaminexB/static/frontend/assets/Badge-CTeXOiv4.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CSDdH3xa.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DcfeHEaa.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-C0pYzOiv.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-C-zQj0N7.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CzvI1O7g.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-S1y7fdhJ.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CXRwkeKj.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BtZzylmF.js`
- `ZaminexB/static/frontend/assets/CrmPages-BmXnfQmI.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-aQ5W0pA_.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-D389h2jk.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CCo-5uU3.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BvdBqEul.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C_Ii9oFw.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BGedZs3W.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-NLM1U1cD.js`
- `ZaminexB/static/frontend/assets/Input-CHJAhoCu.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BakY-P48.js`
- `ZaminexB/static/frontend/assets/KpiCard-Rt4PAl5d.js`
- `ZaminexB/static/frontend/assets/LocationSelect-Cy2g7Ak3.js`
- `ZaminexB/static/frontend/assets/LoginPage-CuyzyVxe.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-C1l3xh45.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Cxp56qEP.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-hhYDM95l.js`
- `ZaminexB/static/frontend/assets/PageHeader-TSOfYSIy.js`
- `ZaminexB/static/frontend/assets/Pagination-CVraL8Qs.js`
- `ZaminexB/static/frontend/assets/PieChart-BycpxeEc.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-_nN-KRbK.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-MSZVS3ui.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-C4XBtHKa.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-PUqmqKuO.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-D77M-PhD.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CLyS_oiv.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-4qMnWbwA.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-B4h1BABA.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-D2x6DGhu.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-B1uENJp0.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CF1owbCP.js`
- `ZaminexB/static/frontend/assets/RadarChart-BGARkc9r.js`
- `ZaminexB/static/frontend/assets/SelectField-BYigfHYF.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Boa71Y7L.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BGWEZfut.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-D32DwUk4.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Qh9W3kst.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CMIvWAp0.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-D6Xpcn4m.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-C4T42nK5.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DeQCsoBv.js`
- `ZaminexB/static/frontend/assets/YAxis-CIZfAUJa.js`
- `ZaminexB/static/frontend/assets/archive-DKkaVXdk.js`
- `ZaminexB/static/frontend/assets/arrow-left-DORx3ZMO.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dom6WJRb.js`
- `ZaminexB/static/frontend/assets/building-9YfuBJni.js`
- `ZaminexB/static/frontend/assets/chevron-up-Dx1snT6n.js`
- `ZaminexB/static/frontend/assets/circle-alert-CdPo6EM6.js`
- `ZaminexB/static/frontend/assets/clock-3-D_u4Pq0v.js`
- `ZaminexB/static/frontend/assets/clock-DwitNucU.js`
- `ZaminexB/static/frontend/assets/download-D78ncWqV.js`
- `ZaminexB/static/frontend/assets/eye-DaS-2DXO.js`
- `ZaminexB/static/frontend/assets/funnel-BudGwkqa.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DeLB9lhh.js`
- `ZaminexB/static/frontend/assets/history-B52ep_U6.js`
- `ZaminexB/static/frontend/assets/image-C_xe947i.js`
- `ZaminexB/static/frontend/assets/index-BbwJvtcm.js`
- `ZaminexB/static/frontend/assets/layers-D2pjOBXW.js`
- `ZaminexB/static/frontend/assets/leaflet-DGDTRerU.js`
- `ZaminexB/static/frontend/assets/list-zGHchJRp.js`
- `ZaminexB/static/frontend/assets/loader-circle-BpEj30uV.js`
- `ZaminexB/static/frontend/assets/mail-I5nY23by.js`
- `ZaminexB/static/frontend/assets/main-Vvc-IJ9g.js`
- `ZaminexB/static/frontend/assets/message-square-C9UWJh1-.js`
- `ZaminexB/static/frontend/assets/pageQuery-Ck7o-l9N.js`
- `ZaminexB/static/frontend/assets/pen-NPZVkxkF.js`
- `ZaminexB/static/frontend/assets/phone-DMX9DsWu.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DWX3NXM-.js`
- `ZaminexB/static/frontend/assets/ruler-C51TRAu8.js`
- `ZaminexB/static/frontend/assets/search-Ds-CL3Ar.js`
- `ZaminexB/static/frontend/assets/send-BFWfj7Q1.js`
- `ZaminexB/static/frontend/assets/smartphone-BCQqR1b3.js`
- `ZaminexB/static/frontend/assets/sparkles-CYX778Y8.js`
- `ZaminexB/static/frontend/assets/tag-DZW0-96S.js`
- `ZaminexB/static/frontend/assets/target-BWGeAttw.js`
- `ZaminexB/static/frontend/assets/trash-2-Defzlbt9.js`
- `ZaminexB/static/frontend/assets/upload-BO5ESB9g.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BuM6kHua.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CUDf5V6J.js`
- `ZaminexB/static/frontend/assets/useRoles-Ctv97iHe.js`
- `ZaminexB/static/frontend/assets/user-round-B-Raj26b.js`
- `ZaminexB/static/frontend/assets/x-CmIwKU5i.js`
