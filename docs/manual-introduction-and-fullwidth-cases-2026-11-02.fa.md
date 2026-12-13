# معرفی دستی عرضه و جزئیات تمام‌عرض پرونده‌ها — ۲ نوامبر ۲۰۲۶

## خواسته و قبل/بعد

کاربر خواست علاوه بر تطبیق، یک ملک خاص از فایل‌های عرضه پیدا و معرفی شود. همچنین چیدمان فهرست/جزئیات دو ستونه متقاضی را گیج‌کننده دانست، حفظ عنوان تب‌ها و انتقال همین الگو به پرونده ملک را خواست و تأکید کرد بخش مرحله جاری خودکار باز شود، نه همیشه تب اول.

معرفی اکنون دو روش انتخاب دارد: پیشنهادهای تطبیق و جست‌وجوی فایل‌های عرضه. جست‌وجوی دستی نام ملک/عرضه، محله، کد داخلی ملک یا شناسه عددی فایل را در سرور جست‌وجو می‌کند و صفحه‌بندی ۲۰تایی دارد. فقط عرضه فعال، ملک تأییدشده، دامنه مجاز کاربر و نوع معامله موجود در نیاز درخواست قابل پیدا کردن‌اند. درخواست باید نیاز تأییدشده و پذیرش/ارجاع واقعی داشته و فعال باشد. بودجه و منطقه و شروط نیاز نتیجه دستی را حذف نمی‌کنند؛ همان ارزیابی تطبیق و تفاوت‌ها به همراه فایل نمایش داده می‌شوند. معرفی با POST موجود انجام می‌شود؛ مجوز، مسئول، فعال‌بودن، نوع معامله، تکرارپذیری و snapshot سرور حفظ می‌شود. هیچ استثنای نمایشی برای دورزدن سرور اضافه نشده است. نوع معامله ناموجود در نیاز همچنان قابل معرفی نیست.

پیش از تأیید معرفی، تفاوت‌ها در پنجره به‌وضوح نمایش داده و مرور شرایط با متقاضی خواسته می‌شود. این کار معیارهای درخواست را تغییر نمی‌دهد. با عوض‌شدن فایل یا بازشدن دوباره پنجره، تأیید قبلی پاک می‌شود. جست‌وجوی دستی مستقل از خطای دریافت تطبیق کار می‌کند؛ نتیجه قدیمیِ درخواست دیگر با لغو درخواست شبکه و کنترل توالی نمایش داده نمی‌شود. خطا/بارگذاری/نتیجه خالی جدا هستند؛ صفحه‌های بعد از عبارت جست‌وجوی ثبت‌شده استفاده می‌کنند.

فهرست درخواست‌ها و جزئیات اکنون هم‌زمان دو ستون نیستند: ابتدا فهرست، با انتخاب یک درخواست جزئیات تمام‌عرض؛ برگشت صریح به فهرست با حفظ وضعیت فیلترهای همان صفحه. شناسه درخواست در مسیر برنامه نگهداری می‌شود. عنوان تب‌های موجود حفظ شد. بخش مرحله جاری در اولین دریافت یا تغییر واقعی stage انتخاب می‌شود: نیاز برای تکمیل اطلاعات، خلاصه برای انتظار تأیید مدیر، پیشنهادها برای معرفی، بازدیدها برای بازدید، مذاکرات برای مذاکره و قراردادها برای قرارداد. این انتخاب، مجوز قرارداد ایجاد نمی‌کند و پیام محدودیت قبلی حفظ است؛ انتخاب دستی تب دیگر با به‌روزرسانی نسخه بدون تغییر stage بازنویسی نمی‌شود.

پرونده ملک از قبل فهرست جدا داشت، اما جزئیاتش دو ستون اقدامات و پیگیری بود. اکنون جزئیات تک‌ستونی است، خلاصه و راهنمای نقش بالا باقی‌اند و اقدامات، عرضه‌ها و کارها/پیگیری‌ها تب دارند. مرحله listing به‌صورت پیش‌فرض فایل‌های عرضه را باز می‌کند؛ سایر مراحل اقدام مرحله جاری را. اقدام‌های مدیر مانند بازگشایی در تب اقدام مرحله جاری باقی‌اند. مودال افزودن عرضه و فهرست پیشین حذف نشده‌اند؛ سوابق فقط هنگام انتخاب بخش مربوط دریافت می‌شوند.

## قرارداد API افزایشی

`GET /crm/api/inquiries/{id}/available-listings/?search=...&page=1&page_size=20` همان دسترسی مشاهده درخواست و دامنه عرضه‌های مجاز را کنترل می‌کند. خروجی صفحه‌بندی استاندارد count/next/previous/results و ردیف‌های ارزیابی MatchResult است؛ شمار و صفحه‌بندی روی queryset مجاز پیش از ارزیابی محاسبه می‌شوند. مسیر matches موجود سازگار می‌ماند. پارامتر داخلی listing_ids در سرویس ارزیابی صرفاً دامنه عرضه‌های فعال و مجاز را محدود می‌کند؛ عرضه نامجاز با ارسال شناسه ظاهر نمی‌شود. معرفی همان endpoint موجود introduce است.

## مسیر دقیق فایل‌های این نوبت

- `ZaminexB/apps/crm/services/inquiry_workflow.py`: queryset جست‌وجوی مجاز، پیش‌نیازهای واقعی و ارزیابی محدود به شناسه‌های صفحه بدون دورزدن دامنه.
- `ZaminexB/apps/crm/views.py`: endpoint افزایشی و صفحه‌بندی جست‌وجوی عرضه برای همان درخواست.
- `ZaminexB/apps/crm/tests/test_manual_introduction_search.py`: فایل تازه؛ ملک خارج بودجه، معرفی واقعی و snapshot و عدم تغییر نیاز، تکرارپذیری، عرضه متوقف و درخواست آماده‌نشده، دامنه تیم و صفحه‌بندی مدیرکل.
- `ZaminexF/src/features/crm/components/IntroductionFilePicker.tsx`: فایل تازه؛ دو روش انتخاب، جست‌وجوی سرور، صفحه‌بندی، کنترل نتیجه قدیمی و خطای مستقل.
- `ZaminexF/src/features/crm/components/IntroductionModal.tsx`: نمایش تفاوت‌های نیاز پیش از تأیید و پاک‌کردن رضایت قبلی هنگام تغییر فایل/بازشدن.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: انتخابگر مشترک معرفی دستی و تطبیق، با استقلال خطای دریافت تطبیق.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: انتخابگر مشترک، جزئیات تمام‌عرض، برگشت به فهرست و انتخاب تب مرحله واقعی.
- `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: جزئیات تک‌ستونی و تب‌های مرحله/عرضه/پیگیری با انتخاب خودکار بخش جاری.
- `ZaminexF/src/features/crm/manualIntroduction.runtime.test.tsx`: فایل تازه؛ جست‌وجوی ملک خاص هنگام خطای تطبیق، انتخاب، هشدار و تأیید مستقل، تفکیک خطا از نتیجه خالی.
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx`: آزمون بازشدن مستقیم مرحله بازدید، برگشت به فهرست و امکان انتخاب تب دستی.
- `ZaminexF/src/features/crm/PropertyRegisterAssignment.runtime.test.tsx`: انتظار پیش‌فرض تب عرضه و دسترسی بازگشایی از تب اقدام مرحله جاری.
- `DESIGN.md`: تصمیم رابط و رفتار نهایی.
- `docs/manual-introduction-and-fullwidth-cases-2026-11-02.fa.md`: همین گزارش، بررسی‌ها و دارایی‌های build.
- `docs/DEVELOPER-HANDOFF.fa.md`: ثبت تحویل و تصمیم نهایی.

سورس حذف نشده؛ سایر کارهای قبلی مخزن به این نوبت نسبت داده نمی‌شوند. داده اصلی، migration، ساختار دیتابیس، تنظیمات و وابستگی جدید تغییر نکردند. بک‌اند و فرانت هم‌نسخه منتقل و سرویس بک‌اند مطابق روش تیم reload شود؛ خروجی build یا ساخت در مقصد لازم است. ساخت، کل وضعیت موجود سورس را نیز بسته‌بندی می‌کند. مرورگر طبق دستور کاربر اجرا نشده و تأیید دیداری ادعا نمی‌شود. commit، push یا استقرار خارجی انجام نشده‌اند. نتایج نهایی و فهرست دقیق دارایی‌ها در ادامه ثبت می‌شوند.


## بررسی نهایی

۲۱ آزمون مرتبط بک‌اند روی PostgreSQL مستقل (گردش متقاضی و جست‌وجو/معرفی دستی) موفق. مجموعه کامل فرانت **۵۵۱/۵۵۱ آزمون در ۶۲ فایل موفق**؛ lint/build نهایی و diff-check سورس موفق. check محیط اصلی بدون مسئله. کل بک‌اند خارج این دامنه و مرورگر اجرا نشده‌اند. هشدار locale در پایگاه مستقل تست باقی است و به محیط اصلی تعمیم داده نمی‌شود.

در آزمون اولیه چیدمان، انتظار قدیمی دکمه بازگشایی در تب پیش‌فرض عرضه شکست خورد؛ آزمون اکنون انتخاب پیش‌فرض تب عرضه و دسترسی دکمه در تب اقدام مرحله جاری را جدا بررسی می‌کند. assertion دسترسی یا محتوای آزمون حذف نشده و مجوزها تضعیف نشده‌اند.

## فهرست دقیق خروجی ساخت نهایی

ساخته‌شده (دارایی‌ها و manifest هم‌نسخه، جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-DH8KraUY.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CPfLDU8q.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-C0reBrZS.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-gXwv2uS7.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CZwC6hd5.js`
- `ZaminexB/static/frontend/assets/App-B7yqxLSU.js`
- `ZaminexB/static/frontend/assets/AreaChart-B3GOvIal.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BpYNfr0h.js`
- `ZaminexB/static/frontend/assets/Badge-Cfpx6OBu.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-k5DxFYI4.js`
- `ZaminexB/static/frontend/assets/CityCombobox-B4Hc3s3i.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-B7Gl5oxz.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CCs6Kis-.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-hFnASVht.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-W2NCuNOm.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-X52xjuh0.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BkMn7An9.js`
- `ZaminexB/static/frontend/assets/CrmPages-L9Q467K8.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-s87oTnTQ.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-Dx7LV6gC.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-D3Lp7swB.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DjeiJdPJ.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-dx1vW8gl.js`
- `ZaminexB/static/frontend/assets/EmptyChart-DOvWrAU2.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BzK3LeIh.js`
- `ZaminexB/static/frontend/assets/Input-DG6aEDfm.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CPZOLkOB.js`
- `ZaminexB/static/frontend/assets/KpiCard-Cg1vHa7K.js`
- `ZaminexB/static/frontend/assets/LocationSelect-Cv6UYnLs.js`
- `ZaminexB/static/frontend/assets/LoginPage-CZTIeMMM.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Zelm3iu0.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BMCjO535.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-qLBLvoWA.js`
- `ZaminexB/static/frontend/assets/PageHeader-EmFWJYCx.js`
- `ZaminexB/static/frontend/assets/Pagination-CbKuiEo5.js`
- `ZaminexB/static/frontend/assets/PieChart-BFls3J8G.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BdtKxAGX.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-BRsQIFTh.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BDLShq71.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-F__gc_do.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-S7ubymzd.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BDxXD8kc.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CPHXbsaO.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CV4y-v-I.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CAjvEq68.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-Bim4xA3-.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BjXFnUuT.js`
- `ZaminexB/static/frontend/assets/RadarChart-tTzk8Pef.js`
- `ZaminexB/static/frontend/assets/SelectField-BdAK7lYy.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Bj5SV-ws.js`
- `ZaminexB/static/frontend/assets/StatusBadge-D1wqR2H_.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Da-YQwV6.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Cgriw19o.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-Dz_NvQPX.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DCqjDKDY.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BfANL_2C.js`
- `ZaminexB/static/frontend/assets/TicketsPage-aEOAitBW.js`
- `ZaminexB/static/frontend/assets/YAxis-B-8wTvJV.js`
- `ZaminexB/static/frontend/assets/archive-t9NVgkgf.js`
- `ZaminexB/static/frontend/assets/arrow-left-C6i6bOG4.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-RmllFynp.js`
- `ZaminexB/static/frontend/assets/building-WhU-Jo5v.js`
- `ZaminexB/static/frontend/assets/chevron-up-D_tS0W7l.js`
- `ZaminexB/static/frontend/assets/circle-alert-DR97lYNz.js`
- `ZaminexB/static/frontend/assets/clock-3-D-gCpH5C.js`
- `ZaminexB/static/frontend/assets/clock-BVQBC8N4.js`
- `ZaminexB/static/frontend/assets/download-A132eYiu.js`
- `ZaminexB/static/frontend/assets/eye-BRdWhiBs.js`
- `ZaminexB/static/frontend/assets/funnel-B1UjHqY4.js`
- `ZaminexB/static/frontend/assets/grip-vertical-XzzARDby.js`
- `ZaminexB/static/frontend/assets/history-DBgRuktT.js`
- `ZaminexB/static/frontend/assets/image-CImgfaam.js`
- `ZaminexB/static/frontend/assets/index-51gzr-rb.js`
- `ZaminexB/static/frontend/assets/layers-3b0Fd2pj.js`
- `ZaminexB/static/frontend/assets/leaflet-DF0OXixm.js`
- `ZaminexB/static/frontend/assets/list-BM5SPm_P.js`
- `ZaminexB/static/frontend/assets/loader-circle-DcNrxPgP.js`
- `ZaminexB/static/frontend/assets/mail-UyUJ2o0r.js`
- `ZaminexB/static/frontend/assets/main-B-1KQ7DX.js`
- `ZaminexB/static/frontend/assets/main-DbnaFWn8.css`
- `ZaminexB/static/frontend/assets/message-square-a0Gb7wXA.js`
- `ZaminexB/static/frontend/assets/pageQuery-DQ3_-TAA.js`
- `ZaminexB/static/frontend/assets/pen-CrerOJIt.js`
- `ZaminexB/static/frontend/assets/phone-kkvaoePE.js`
- `ZaminexB/static/frontend/assets/refresh-cw-f837MjwA.js`
- `ZaminexB/static/frontend/assets/ruler-kSaUuB7M.js`
- `ZaminexB/static/frontend/assets/search-GkdyNPNy.js`
- `ZaminexB/static/frontend/assets/send-BYjTeEC9.js`
- `ZaminexB/static/frontend/assets/smartphone-qXmd3dQa.js`
- `ZaminexB/static/frontend/assets/sparkles-DE-053n0.js`
- `ZaminexB/static/frontend/assets/tag-BJSVDJf4.js`
- `ZaminexB/static/frontend/assets/target-twjWJJTl.js`
- `ZaminexB/static/frontend/assets/trash-2-Cs6EGNCx.js`
- `ZaminexB/static/frontend/assets/upload-D937oBW4.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DdCHA8Oe.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-LSHTwQDn.js`
- `ZaminexB/static/frontend/assets/useRoles-BCZFRc4r.js`
- `ZaminexB/static/frontend/assets/user-round-CK-PQmHM.js`
- `ZaminexB/static/frontend/assets/x-BMKHagtt.js`

ویرایش‌شده (دارایی‌ها و manifest هم‌نسخه، جایگزینی hash قبلی):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (دارایی‌ها و manifest هم‌نسخه، جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-nJmsqx3V.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BIgTNMyL.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-HJoX9Fa7.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BnWRpfdf.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Ci18ADS5.js`
- `ZaminexB/static/frontend/assets/App-Dkp91F7A.js`
- `ZaminexB/static/frontend/assets/AreaChart-B5mJcKD0.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CHpOO26A.js`
- `ZaminexB/static/frontend/assets/Badge-DYdJxx76.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BK8ydk63.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CJ_d4tpH.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BEUeXu4k.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-tH2WMHxX.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-BKlJo2-N.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DjPII47w.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-B1UdnrOe.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BtFKu1p6.js`
- `ZaminexB/static/frontend/assets/CrmPages-DfGEwKP3.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-Ob9GGKFe.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DhU9AJyc.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BoYhSYAU.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BUmRplJC.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CUIaBK31.js`
- `ZaminexB/static/frontend/assets/EmptyChart-Djmw-CYR.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BFMSYhyW.js`
- `ZaminexB/static/frontend/assets/Input-Z0yI7dli.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CKm01Mjf.js`
- `ZaminexB/static/frontend/assets/KpiCard-CbQwQEUU.js`
- `ZaminexB/static/frontend/assets/LocationSelect-CmmVeylP.js`
- `ZaminexB/static/frontend/assets/LoginPage-CS5eGeiA.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DKBNkW6F.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-D4sb-bD4.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CwcMVeWT.js`
- `ZaminexB/static/frontend/assets/PageHeader-DImWLRjM.js`
- `ZaminexB/static/frontend/assets/Pagination-aHAImOJn.js`
- `ZaminexB/static/frontend/assets/PieChart-C1DpuhiT.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BmqOU2Bt.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CVGooPEV.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DyFXoQCV.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-D2p4ISDn.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-D-o_dkUc.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-D-KlIhPN.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BVmpF0MN.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-BhS9XIr0.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-C9luVoCR.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BwoX0DFG.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DH6XiWEa.js`
- `ZaminexB/static/frontend/assets/RadarChart-B-PMUczv.js`
- `ZaminexB/static/frontend/assets/SelectField-xyvoHWgr.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CJWlM9ta.js`
- `ZaminexB/static/frontend/assets/StatusBadge-eHOvclg4.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-5cGE5G0r.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-eAVCwxOx.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CkHB0Cp8.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-Dkv0M8aq.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CZonRlju.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DM99ROl5.js`
- `ZaminexB/static/frontend/assets/YAxis-BJ2sks3D.js`
- `ZaminexB/static/frontend/assets/archive-DK4zCfTB.js`
- `ZaminexB/static/frontend/assets/arrow-left-DXmUnPEc.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-uTgwHM_i.js`
- `ZaminexB/static/frontend/assets/building-CbSOUhKR.js`
- `ZaminexB/static/frontend/assets/chevron-up-DeZ7-QJ5.js`
- `ZaminexB/static/frontend/assets/circle-alert-DsjUb6Et.js`
- `ZaminexB/static/frontend/assets/clock-3-BR0sSE1W.js`
- `ZaminexB/static/frontend/assets/clock-rnP2e3a7.js`
- `ZaminexB/static/frontend/assets/download-Cx_-1a3x.js`
- `ZaminexB/static/frontend/assets/eye-Dh5-Bqmg.js`
- `ZaminexB/static/frontend/assets/funnel-CYK3Egc6.js`
- `ZaminexB/static/frontend/assets/grip-vertical-dBBFwLaC.js`
- `ZaminexB/static/frontend/assets/history-Vk3zYlyh.js`
- `ZaminexB/static/frontend/assets/image-D8VGqpVy.js`
- `ZaminexB/static/frontend/assets/index-B6DmPWGF.js`
- `ZaminexB/static/frontend/assets/layers-Be_hZmWI.js`
- `ZaminexB/static/frontend/assets/leaflet-SbcbIfWh.js`
- `ZaminexB/static/frontend/assets/list-C4KaO9H0.js`
- `ZaminexB/static/frontend/assets/loader-circle-Y8L_qH-E.js`
- `ZaminexB/static/frontend/assets/mail-D7YSRDQp.js`
- `ZaminexB/static/frontend/assets/main-3UuekV2w.css`
- `ZaminexB/static/frontend/assets/main-DIwnogqB.js`
- `ZaminexB/static/frontend/assets/message-square-BV7WcRaI.js`
- `ZaminexB/static/frontend/assets/pageQuery-BarQkIQJ.js`
- `ZaminexB/static/frontend/assets/pen-IbeUrc4e.js`
- `ZaminexB/static/frontend/assets/phone-F27HYD89.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DlyCrcrV.js`
- `ZaminexB/static/frontend/assets/ruler-ApCp1lW1.js`
- `ZaminexB/static/frontend/assets/search-j2yEHmp-.js`
- `ZaminexB/static/frontend/assets/send-jEI2zlDk.js`
- `ZaminexB/static/frontend/assets/smartphone-D44guy6j.js`
- `ZaminexB/static/frontend/assets/sparkles--JhD0NOL.js`
- `ZaminexB/static/frontend/assets/tag-Bs6r_Dc6.js`
- `ZaminexB/static/frontend/assets/target-volSMflq.js`
- `ZaminexB/static/frontend/assets/trash-2-B6CLH635.js`
- `ZaminexB/static/frontend/assets/upload-CyTLF2le.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-tN3IdPLo.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-Bs4kvw21.js`
- `ZaminexB/static/frontend/assets/useRoles-rpaZ_vaW.js`
- `ZaminexB/static/frontend/assets/user-round-Dtra_r0y.js`
- `ZaminexB/static/frontend/assets/x-BpSipzAI.js`
