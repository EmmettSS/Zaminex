# عنوان و تأیید خودکار ملک و جزئیات کامل کارشناسی

تاریخ: ۲ نوامبر ۲۰۲۶. این گزارش فقط اصلاحات همین درخواست را پوشش می‌دهد؛ تغییرات قبلی و هم‌زمان مخزن متعلق به این درخواست نیستند.

## رفتار نهایی

- ذخیره کارشناسی، عنوان پیش‌فرض را از نوع مرجع ملک، متراژ و محله می‌سازد؛ نمونه «آپارتمان 127 متری در مهدی آباد». برای نوع قدیمی از برچسب فارسی همان نوع استفاده می‌شود. محله با منطقه انتخاب‌شده و رفتار موجود مدل ملک هماهنگ است.
- عنوان خودکار با اصلاح مشخصات کارشناسی به‌روز می‌شود؛ عنوان متفاوتی که مدیر تعیین کرده حفظ می‌شود.
- پیش‌نویس به معنی تأیید نیست. اقدام «تکمیل کارشناسی و تأیید خودکار» همان اعتبارسنجی نشانی، منطقه معتبر، متراژ مثبت، نوع ملک، ویژگی‌های اجباری، کامل‌بودن گزارش و متن گزارش را اجرا می‌کند؛ سپس در یک تراکنش ملک تأیید و پرونده آماده فایل عرضه می‌شود.
- مرحله چهارم «تأیید ملک» حذف نشده است. هم رکورد بررسی با تصویر اطلاعات و هم دو انتقال کارشناسی ← تأیید و تأیید ← فایل عرضه ثبت می‌شوند. دلیل تصمیم صریحاً خودکار است؛ `reviewed_by` خالی می‌ماند و زمان تأیید ذخیره می‌شود. تصمیم به نام مدیر ثبت نمی‌شود و اعلان انتظار بررسی مدیر برای این مسیر تولید نمی‌شود.
- مدیر در گام چهارم تنها عنوان را به‌صورت اختیاری تغییر می‌دهد. مشاور امکان تغییر عنوان ندارد. تأیید دستی از فرم‌های ثبت و مشاهده پرونده کنار گذاشته شده است؛ API قبلی برای سازگاری سوابق حفظ شده است.
- پرونده‌های تاریخیِ صف بررسی در زمان استقرار بازنویسی نمی‌شوند. کارشناس تعیین‌شدهٔ پرونده می‌تواند «تکمیل تأیید خودکار پرونده قبلی» را اجرا کند؛ کارشناسی دوباره اعتبارسنجی می‌شود و همان رکورد بررسی قبلی خودکار تکمیل می‌شود. تصمیم دستی مدیر پیش‌نیاز نیست.
- عنوان پیش‌فرض فایل عرضه تازه با نام نوع معامله شروع می‌شود: «فروش …» یا «رهن و اجاره …». عنوان سفارشیِ صریح و فایل موجود بدون درخواست ویرایش حفظ می‌شوند؛ داده قبلی دسته‌جمعی بازنویسی نمی‌شود.
- پس از ثبت نهایی کارشناسی، مرحله سوم برای مدیر رنج و کارشناس جزئیات کامل متنی دارد: نوع، کاربری، متراژ، کارشناس، وضعیت گزارش، ویژگی‌ها و امکانات پویا، استان/شهر/محله، نشانی، مختصات، تصاویر، مالکان و نمایندگان و سهم/شماره/شخص اصلی، گزارش، وضعیت سند و یادداشت داخلی بازدید. این نما ورودی یا انتخابگر غیرفعال ندارد و از پاسخ ذخیره‌شده سرور می‌خواند. در مرحله جاری کارشناسی، فرم ثبت همچنان فعال است.
- بازگشایی کارشناسی همچنان فایل فعال را متوقف می‌کند؛ تأیید خودکار مجدد آن را خودبه‌خود فعال نمی‌کند. نسخه پرونده و دسترسی نقش‌ها حفظ شده‌اند.

## فایل‌های سورس و مستندات همین درخواست

- ویرایش `ZaminexB/apps/crm/services/supply_workflow.py`: تولید عنوان مطابق موقعیت نهایی مدل، تأیید تراکنشی و ثبت تاریخچه/اعلان، تکمیل صف قدیمی، پیشوند نوع معامله در عنوان پیش‌فرض فایل.
- ویرایش `ZaminexB/apps/crm/tests/test_supply_pipeline.py`: آزمون عنوان و اصلاح متراژ، تاریخچه و تصمیم خودکار، عدم نیاز به مدیر، پیشوند فروش/اجاره، مجوز ویرایش عنوان، حفظ عنوان دستی، تکمیل صف قدیمی و توقف فایل در کارشناسی مجدد؛ نگهداری آزمون‌های سازگاری بررسی دستی قدیمی با داده تاریخی صریح.
- ویرایش `ZaminexB/apps/crm/tests/phase4_support.py`: ساخت پرونده آزمایشی با تأیید خودکار و تغییر اختیاری عنوان، برای حفظ آزمون گردش مالی و بینش‌ها.
- ویرایش `ZaminexB/apps/crm/tests/test_workflow.py`: هماهنگ‌سازی آزمون چرخه قرارداد با تأیید خودکار؛ تغییر عنوان مدیر دیگر تصمیم تأیید نیست.
- ساخت `ZaminexF/src/features/crm/components/AppraisalDetails.tsx`: جزئیات متنی همه بخش‌های کارشناسی، نمایش مقدارهای پویا و تصاویر، بدون ورودی غیرفعال.
- ویرایش `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`: حفظ گام چهارم و ویرایش اختیاری عنوان، تأیید خودکار در اقدام تکمیل کارشناسی، هماهنگی پیام‌ها، نمایش کامل گام سوم از داده سرور و عدم ترجیح پیش‌نویس محلی در مراحل تکمیل‌شده.
- ویرایش `ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx`: کنارگذاشتن تصمیم تأیید/اصلاح در فرم مشاهده پرونده و امکان تکمیل خودکار صف قدیمی؛ ویرایش عنوان مدیر حفظ شد.
- ویرایش `ZaminexF/src/features/crm/lib/supplyDomain.ts`: راهنمای مراحل و توضیح تأیید خودکار، با حفظ پنج مرحله.
- ویرایش `ZaminexF/src/features/crm/PropertyRegisterListing.runtime.test.tsx`: نمایش گام تأیید و ویرایش عنوان مدیر، عدم امکان ویرایش مشاور، جزئیات کامل متنی مرحله سوم برای مدیر رنج/کارشناس و نبود input/select/textarea.
- ویرایش `ZaminexF/src/features/crm/PropertyRegisterPage.runtime.test.tsx`: به‌روزرسانی نام اقدام تکمیل کارشناسی؛ آزمون ترتیب ذخیره، بارگذاری تصاویر و سپس تأیید حفظ شد.
- ویرایش `DESIGN.md`: قرارداد رفتار تأیید و جزئیات متنی مرحله سوم.
- ساخت `docs/superpowers/plans/2026-11-02-automatic-property-approval.md`: برنامه اجرا و تصمیم نهایی نمایش جزئیات.
- ساخت `docs/automatic-property-approval-2026-11-02.fa.md`: همین گزارش و فهرست دقیق خروجی ساخت.
- ویرایش `docs/DEVELOPER-HANDOFF.fa.md`: ثبت افزایشی این درخواست به‌عنوان نقطه ورود تحویل.
- ویرایش `docs/audit-2026-10-30/STATUS.fa.md`: ثبت درخواست مستقل توسعه، بدون جلو بردن پوشش مرورگری.

## انتقال

مهاجرت دیتابیس، تنظیمات تازه یا وابستگی جدید ندارد. اطلاعات قبلی کاربران و فایل‌های قبلی بازنویسی نشده‌اند. سورس بک‌اند و فرانت با خروجی ساخت هماهنگ منتقل شود یا برنامه‌نویس دوباره ساخت بگیرد؛ سرویس بک‌اند مطابق روش استقرار تیم بارگذاری مجدد شود. این درخواست commit یا استقرار تولید انجام نمی‌دهد. مرورگر طبق دستور کاربر اجرا نشده و بررسی دستی با کاربر است.

## مسیر دقیق خروجی ساخت

خروجی ساخت همه سورس موجود در لحظه ساخت را بسته‌بندی می‌کند؛ تغییر سورس بخش‌های دیگر به این درخواست نسبت داده نمی‌شود. فهرست زیر با وضعیت پیش از اولین ساخت این نوبت مقایسه شده است.

### ساخته‌شده یا دارای محتوای تازه

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
- `ZaminexB/static/frontend/assets/AIDescription-Di0yK010.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CbZOzAHE.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-CJCRgZEG.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CRdbWTml.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-DIJNmGgD.js`
- `ZaminexB/static/frontend/assets/App-Bar5t9qO.js`
- `ZaminexB/static/frontend/assets/AreaChart-DRjiaKI_.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BTPt2K3K.js`
- `ZaminexB/static/frontend/assets/Badge-B_NP6krC.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-tl2mYzkj.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BitwylzZ.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DfS_FKlk.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Bv3wnsWc.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DJP0htbo.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-60cf2oDP.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-o-dm5-9R.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-zMHFXVCT.js`
- `ZaminexB/static/frontend/assets/CrmPages-BeLdHvTZ.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-ak-7aqEa.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CBQpGHFx.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BG4dQLfu.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BSEWkLvQ.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DNrwBC9L.js`
- `ZaminexB/static/frontend/assets/EmptyChart-C9UsRt3Y.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DErczMmo.js`
- `ZaminexB/static/frontend/assets/Input-OJfBYmcI.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DmoSd4_X.js`
- `ZaminexB/static/frontend/assets/KpiCard-kplZuNlR.js`
- `ZaminexB/static/frontend/assets/LocationSelect-D6CRS3mD.js`
- `ZaminexB/static/frontend/assets/LoginPage-2HKjcw48.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B-zF1m9D.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-DAdarlrf.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DIBimeq7.js`
- `ZaminexB/static/frontend/assets/PageHeader-DSzZax4J.js`
- `ZaminexB/static/frontend/assets/Pagination-CQ0vmSGD.js`
- `ZaminexB/static/frontend/assets/PieChart-DV4CEby3.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CFsr4oxP.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-C78OO4gn.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-D4ZbvcMG.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BHw6PuGi.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DMS4VxQD.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CnT72xkm.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-iIvWlmim.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-0niwUndB.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-Dvke0UQh.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CbMJ8AE5.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BjliFzc8.js`
- `ZaminexB/static/frontend/assets/RadarChart-Dn-yiHy6.js`
- `ZaminexB/static/frontend/assets/SelectField-DhayYQqT.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BDleFi-J.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BMty9a4k.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BOFJohu_.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BFeJUnRZ.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-DXsfh8Wd.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CPldOazR.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-PoLCSKlJ.js`
- `ZaminexB/static/frontend/assets/TicketsPage-UE0sTUcf.js`
- `ZaminexB/static/frontend/assets/YAxis-De80hU93.js`
- `ZaminexB/static/frontend/assets/archive-BXpuhcBV.js`
- `ZaminexB/static/frontend/assets/arrow-left-YMSS0e83.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dabaz7gQ.js`
- `ZaminexB/static/frontend/assets/building-DQCQ1OG7.js`
- `ZaminexB/static/frontend/assets/chevron-up-BdJRBeBV.js`
- `ZaminexB/static/frontend/assets/circle-alert-B1-Etf2x.js`
- `ZaminexB/static/frontend/assets/clock-3-CjXad36b.js`
- `ZaminexB/static/frontend/assets/clock-9U7iFREt.js`
- `ZaminexB/static/frontend/assets/download-qUTuENBa.js`
- `ZaminexB/static/frontend/assets/eye-VJRcsRNY.js`
- `ZaminexB/static/frontend/assets/funnel-DudLFABt.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Di2eMrgX.js`
- `ZaminexB/static/frontend/assets/history-BPQiSMJv.js`
- `ZaminexB/static/frontend/assets/image-0OluBLaX.js`
- `ZaminexB/static/frontend/assets/index-Bb1EW-yL.js`
- `ZaminexB/static/frontend/assets/jdate-fJPPaTJa.js`
- `ZaminexB/static/frontend/assets/layers-CKR8qdg8.js`
- `ZaminexB/static/frontend/assets/leaflet-DfCYht2g.js`
- `ZaminexB/static/frontend/assets/list-D9oNsUk0.js`
- `ZaminexB/static/frontend/assets/loader-circle-CA4y05t3.js`
- `ZaminexB/static/frontend/assets/mail-C7h_7CvD.js`
- `ZaminexB/static/frontend/assets/main-Cc8971dq.js`
- `ZaminexB/static/frontend/assets/main-CujTj81T.css`
- `ZaminexB/static/frontend/assets/message-square-jn13GLlX.js`
- `ZaminexB/static/frontend/assets/pageQuery-CcdMA5-r.js`
- `ZaminexB/static/frontend/assets/pen-DiSa8uXh.js`
- `ZaminexB/static/frontend/assets/phone-DP8dIqff.js`
- `ZaminexB/static/frontend/assets/refresh-cw-D2POI5Xp.js`
- `ZaminexB/static/frontend/assets/ruler-DJjkPSyk.js`
- `ZaminexB/static/frontend/assets/search-lw5sgKkq.js`
- `ZaminexB/static/frontend/assets/send-CSXb4Hch.js`
- `ZaminexB/static/frontend/assets/smartphone-BdfUGE52.js`
- `ZaminexB/static/frontend/assets/sparkles-DDAwcUDW.js`
- `ZaminexB/static/frontend/assets/tag-yQLEIir2.js`
- `ZaminexB/static/frontend/assets/target-m8WGtefo.js`
- `ZaminexB/static/frontend/assets/trash-2-N-8va0Rl.js`
- `ZaminexB/static/frontend/assets/upload-7Mlxh9ib.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-B76WmOMM.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-CMzNqR7N.js`
- `ZaminexB/static/frontend/assets/useRoles-4n-2XmCH.js`
- `ZaminexB/static/frontend/assets/user-round-DuJ-LAdr.js`
- `ZaminexB/static/frontend/assets/x-CH8Qn2z4.js`

### بازسازی‌شده با محتوای یکسان

- `ZaminexB/static/frontend/assets/IRAN-Rounded-D2Kyv3j2.ttf`
- `ZaminexB/static/frontend/assets/IRAN-Rounded-ZboYwLJ5.woff`
- `ZaminexB/static/frontend/assets/IRAN-Rounded-riRwvuG0.eot`
- `ZaminexB/static/frontend/assets/constants-DzYkPT1g.js`
- `ZaminexB/static/frontend/assets/consultantColors-DGyzCnBA.js`
- `ZaminexB/static/frontend/assets/leaflet-CIGW-MKW.css`

### خروجی قدیمی حذف‌شده توسط ساخت

- `ZaminexB/static/frontend/assets/AIDescription-DfHcjJoy.js`
- `ZaminexB/static/frontend/assets/ActionMenu-1jXdFuA1.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Duk7U61V.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Dt6okzl0.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CUKprGRS.js`
- `ZaminexB/static/frontend/assets/App-BaU3AuqR.js`
- `ZaminexB/static/frontend/assets/AreaChart-CQe2doro.js`
- `ZaminexB/static/frontend/assets/AttributesPage-bl1wnhwW.js`
- `ZaminexB/static/frontend/assets/Badge-BrIVqG1k.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-Du50pZul.js`
- `ZaminexB/static/frontend/assets/CityCombobox-D5uBaG7H.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Cem-xLIR.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DtObWwIQ.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DyJU9LJS.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DjOtppWo.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BgfObY7j.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DujYWu4C.js`
- `ZaminexB/static/frontend/assets/CrmPages-CtiM6_al.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DAoityuL.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-BTiohYaQ.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-zN3A3eLy.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CX6bcH5L.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-kZkCxD-i.js`
- `ZaminexB/static/frontend/assets/EmptyChart-Bpewb8Ph.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-KulD0bbU.js`
- `ZaminexB/static/frontend/assets/Input-C0wRehWH.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-Bj5BTiBK.js`
- `ZaminexB/static/frontend/assets/KpiCard-pFLLJNH6.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DJaIEvpB.js`
- `ZaminexB/static/frontend/assets/LoginPage-BqYHWW-i.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Cyu45pZs.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BSR0uOer.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DjCw4Qb2.js`
- `ZaminexB/static/frontend/assets/PageHeader-B7j6Khct.js`
- `ZaminexB/static/frontend/assets/Pagination-Di329jGo.js`
- `ZaminexB/static/frontend/assets/PieChart-C9kvYJhr.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BZbCqcJ_.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-x22TFDSF.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-BnzMZLMB.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BftD6ewq.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BSEfNuqI.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BcacZYB7.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DgAU42Wq.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-COp09hsx.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-1qk7fRpH.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DjobqycC.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-C_FDp_f6.js`
- `ZaminexB/static/frontend/assets/RadarChart-DD2D8sFG.js`
- `ZaminexB/static/frontend/assets/SelectField-BYxYKLh1.js`
- `ZaminexB/static/frontend/assets/SettingsPage-D64E8OsQ.js`
- `ZaminexB/static/frontend/assets/StatusBadge-t-WFP4sy.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DmrvfcRb.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BK4naKOc.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-EJ5jFUIU.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CTbXeklb.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CZgc6YUr.js`
- `ZaminexB/static/frontend/assets/TicketsPage-BEzgi3cP.js`
- `ZaminexB/static/frontend/assets/YAxis-DQUBj7DK.js`
- `ZaminexB/static/frontend/assets/archive-BNhpSUAq.js`
- `ZaminexB/static/frontend/assets/arrow-left-Cs8di_CB.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BSti4nBs.js`
- `ZaminexB/static/frontend/assets/building-C6xxz3fM.js`
- `ZaminexB/static/frontend/assets/chevron-up-DspKS6zZ.js`
- `ZaminexB/static/frontend/assets/circle-alert-Bo0K7fLT.js`
- `ZaminexB/static/frontend/assets/clock-3-DIPHbcSL.js`
- `ZaminexB/static/frontend/assets/clock-DiDDt64D.js`
- `ZaminexB/static/frontend/assets/download-CE-tq_Q0.js`
- `ZaminexB/static/frontend/assets/eye-BGzwEnwf.js`
- `ZaminexB/static/frontend/assets/funnel-CrCpna70.js`
- `ZaminexB/static/frontend/assets/grip-vertical-Q3EwGLsh.js`
- `ZaminexB/static/frontend/assets/history-BKQ7ayUn.js`
- `ZaminexB/static/frontend/assets/image-Dj3x_Vyt.js`
- `ZaminexB/static/frontend/assets/index-j0S2I5b8.js`
- `ZaminexB/static/frontend/assets/jdate-D-4H8Arp.js`
- `ZaminexB/static/frontend/assets/layers-gmTEjALP.js`
- `ZaminexB/static/frontend/assets/leaflet-DrevYUaj.js`
- `ZaminexB/static/frontend/assets/list-8V6YKlqQ.js`
- `ZaminexB/static/frontend/assets/loader-circle-CL7GzwMu.js`
- `ZaminexB/static/frontend/assets/mail-7m8lo4Kt.js`
- `ZaminexB/static/frontend/assets/main-DmZzYkEC.css`
- `ZaminexB/static/frontend/assets/main-_drm5aYP.js`
- `ZaminexB/static/frontend/assets/message-square-CZexrEdf.js`
- `ZaminexB/static/frontend/assets/pageQuery-Dd78dmjA.js`
- `ZaminexB/static/frontend/assets/pen-DxRcdnO2.js`
- `ZaminexB/static/frontend/assets/phone-Ckyiu020.js`
- `ZaminexB/static/frontend/assets/refresh-cw-EheqNOsE.js`
- `ZaminexB/static/frontend/assets/ruler-DL8TqMCG.js`
- `ZaminexB/static/frontend/assets/search-CzcdyDSd.js`
- `ZaminexB/static/frontend/assets/send-CMyEUB6M.js`
- `ZaminexB/static/frontend/assets/smartphone-DFnCvU4D.js`
- `ZaminexB/static/frontend/assets/sparkles-qA0eIbDD.js`
- `ZaminexB/static/frontend/assets/tag-BJxqPP8K.js`
- `ZaminexB/static/frontend/assets/target-BDixEt1j.js`
- `ZaminexB/static/frontend/assets/trash-2-gGa787LU.js`
- `ZaminexB/static/frontend/assets/upload-D6PqbhR9.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-ChpomZlS.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B1RjG6B1.js`
- `ZaminexB/static/frontend/assets/useRoles-rlBQED6q.js`
- `ZaminexB/static/frontend/assets/user-round-DdYMszgJ.js`
- `ZaminexB/static/frontend/assets/x-BhCyIuD_.js`

## نتیجه بررسی‌های اجراشده

- آزمون عنوان/تأیید پیش از پیاده‌سازی با عنوان خالی شکست خورد؛ آزمون جزئیات متنی نیز پیش از پیاده‌سازی برای هر دو نقش شکست خورد.
- اجرای گسترده CRM: ۱۴۹ آزمون موفق. پس از تغییرات هم‌زمان قواعد کارشناس در مخزن، اجرای تازه و مستقل `test_supply_pipeline` و `test_workflow`: ۲۶ آزمون موفق. در آزمون قفل ردیف، مدیر صریحاً کارشناس همان پرونده تعیین شد تا هدف آزمون قفل پایگاه داده با قاعده تازه دسترسی تداخل نداشته باشد. محدودسازی مجوز کارشناسی، تغییر جداگانه هم‌زمان پروژه است و به این درخواست نسبت داده نمی‌شود.
- اجرای یکجای فرانت با دو worker: ۴۸۲ آزمون در ۵۴ فایل موفق. پس از آخرین هماهنگی نمای فعلی، ۲۶ آزمون متمرکز در ۳ فایل ثبت ملک نیز موفق شدند. آزمون‌های جدید مرحله سوم برای مدیر رنج و کارشناس، وجود بخش‌ها و داده‌ها و نبود input/select/textarea را بررسی می‌کنند؛ آزمون مرحله چهارم مسیر ذخیره عنوان و عدم ارسال تصمیم بررسی را بررسی می‌کند.
- اجرای گسترده اولیه CRM، وابستگی آزمون‌های قدیمی به تأیید دستی را نشان داد؛ داده‌ساز آزمون‌ها با روند خودکار هماهنگ شد و اجرای گسترده بعدی موفق بود. در اجرای زودتر فرانت، سه آزمون تاریخ و یک آزمون کاریز شکست خوردند؛ پس از تغییرات مستقل هم‌زمان بخش تاریخ و اجرای بعدی کامل، هر ۴۸۲ آزمون موفق شدند. اصلاح تاریخ متعلق به این درخواست نیست. هیچ آزمونی حذف یا غیرفعال نشده و حد انتظار آن‌ها پایین نیامده است.
- lint و build نهایی موفق؛ بررسی اصلی Django بدون مسئله؛ بررسی فاصله/نشانه‌های تعارض diff موفق.
- PostgreSQL آزمون مستقل از داده اصلی بود؛ اجرای آخر از دیتابیس آزمون با نام اختصاصی این درخواست استفاده کرد. هشدار شناخته‌شده LC_CTYPE و جستجوی فارسی در محیط موقت وجود داشت. پس از ساخت نهایی، بررسی محیط اصلی هشدار کهنگی بسته نداشت.
- اسکن عمومی ساختار UI به دلیل پیمایش طولانی کل مخزن متوقف شد و خروجی معتبر نداد؛ نتیجه آن موفق گزارش نمی‌شود. مرورگر، بررسی دیداری سه نشست و کل بک‌اندِ خارج از CRM در این نوبت اجرا نشدند. این بررسی‌ها ادعای پوشش کامل ارزیابی تاریخی نیستند.
