# مقایسه فایل‌های معرفی‌شده و خوانایی وضعیت — ۳ نوامبر ۲۰۲۶

## خواسته نهایی
کاربر برچسب کوچک «بدون علاقه» را نشان داد و بزرگ‌شدن یک‌دست نوشته‌ها و یک بخش کوچک مقایسه در فرانت خواست. در پاسخ سؤال صریح، مقایسه فایل‌های معرفی‌شده با یکدیگر را انتخاب کرد، سپس ویژگی‌ها/امکانات و استفاده از فایلی با ویژگی‌های ثبت‌شده بیشتر به‌عنوان مبنا و نمایش دارد/ندارد را خواست.

اکنون Badge اندازه اختیاری comfortable با متن ۱۶px/حداقل ارتفاع ۳۶px دارد؛ مصرف برچسب‌های معرفی در جزئیات، ویزارد و معرفی مستقل است و پیش‌فرض عمومی تغییر نکرده. عنوان کارت فعالیت ۲۰px و مشخصات اصلی ۱۶px شده است. رنگ/شرط/ترتیب اقدام‌ها همان تصمیم قبلی است.

## رفتار مقایسه
در تب معرفی‌شده‌های جزئیات و مرحله معرفی‌شده‌های ویزارد، پنل جمع‌شونده «مقایسه فایل‌ها» است. کاربر دو یا سه فایل را انتخاب می‌کند؛ فایل تکراریِ چرخه‌های معرفی دوباره، فقط با اطلاعات آخرین معرفی یک‌بار در انتخاب‌ها می‌آید. با تعویض درخواست، انتخاب پاک می‌شود؛ ذخیره/تغییر وضعیت پرونده، معرفی یا کار انجام نمی‌شود. در مرور خواندنی مرحله قبلی هم پنل مقایسه خارج از fieldset اقدام‌های غیرفعال است و قابل مشاهده/استفاده باقی می‌ماند.

عکس، نوع معامله/ملک، محدوده، متراژ، فروش، ودیعه و اجاره فعلی کنار هم‌اند؛ snapshot شروط زمان معرفی تغییر نکرده و مقایسه داده فعلی فایل است. دکمه جزئیات هر ستون، مودال موجود را با شناسه همان فایل در حالت readOnly باز می‌کند و فرم معرفی/تیکت تازه ندارد. جدول ارتفاع حداکثر ۶۵vh و سربرگ ثابت دارد؛ برای ویژگی‌های زیاد اسکرول می‌شود و پنل ابتدا بسته است.

برای فایل‌های منتخب، جزئیات واقعی endpoint موجود explore/{id}/ خوانده می‌شود؛ حداکثر سه فایل در هر انتخاب است. ویژگی ملک و شرط فایل دو namespace مستقل دارند تا نام یکسان باعث ادغام نادرست نشود. فایلی از همین انتخاب‌ها که بیشترین مقادیر ثبت‌شده را دارد، مبنای ترتیب ردیف‌هاست؛ ویژگی‌های مختص دیگر فایل‌ها نیز به انتهای اتحاد اضافه می‌شوند. این شمار صرفاً کامل‌تر بودن اطلاعات ثبت‌شده است، نه برتری ملک یا امتیاز تطبیق. ستون‌ها ترتیب انتخاب/فهرست خود را حفظ می‌کنند؛ مبنای ترتیب ردیف‌ها در متن پنل نام برده می‌شود.

مقدار Boolean صریح true/false دارد/ندارد است؛ صفر و false مقدار معتبرند. نداشتن رکورد، null/رشته خالی/آرایه خالی «ثبت نشده» است و هرگز خودکار «ندارد» تلقی نمی‌شود. اعداد/واحد/برچسب انتخابی از داده ثبت‌شده می‌آیند. بارگذاری و خطای دریافت ویژگی جدا از خالی واقعی است؛ در خطا ویژگی قدیمی/باقی‌مانده به‌عنوان نتیجه انتخاب جدید نشان داده نمی‌شود و تلاش دوباره هست. دکمه به‌روزرسانی ویژگی‌ها نیز موجود است.

## API و اصول
endpoint جزئیات کارکنان قبلاً attributeDetails فایل را داشت ولی ویژگی‌های ملک را نداشت. فیلد افزایشی read-only به نام propertyAttributeDetails با helper موجود PublicPropertyFileDetailSerializer اضافه شد؛ schema و مقادیر عمومی مجاز ملک از همان منبع قبلی‌اند، نه داده نمایشی/حدس در فرانت. دامنه/مجوز endpoint و فعال/قابل‌عرضه بودن آن تغییر نکرد؛ فایل خارج دسترسی یا دیگر قابل عرضه نبودن، خطای دریافت می‌دهد و به نبود امکانات تعبیر نمی‌شود. منطق رتبه‌بندی، تطبیق، وضعیت علاقه و هیچ داده‌ای در سرور تغییر نمی‌کند.

## فایل‌های این نوبت
- `ZaminexF/src/shared/components/ui/Badge.tsx`: اندازه comfortable اختیاری؛ پیش‌فرض قبلی محفوظ.
- `ZaminexF/src/features/crm/components/PropertyFileActivityCard.tsx`: عنوان/مشخصات خواناتر.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: برچسب/شرح خواناتر و پنل مقایسه با key درخواست.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: برچسب درشت علاقه/بازبودن و پنل مقایسه ویزارد خارج از fieldset ثبت گذشته.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: برچسب مستقل معرفی با اندازه comfortable.
- `ZaminexF/src/features/crm/components/IntroductionsComparison.tsx` (جدید): انتخاب تا سه فایل، دریافت کنترل‌شده جزئیات با useLoad موجود، جدول/حالت خطا/تلاش دوباره و جزئیات خواندنی.
- `ZaminexF/src/features/crm/lib/introductionComparison.ts` (جدید): یکتاسازی فایل‌های معرفی، تفکیک مقادیر ناشناخته/Boolean/صفر، اتحاد ویژگی‌ها و مبنای دارای بیشترین اطلاعات.
- `ZaminexF/src/features/crm/introductionComparison.test.ts` (جدید): false/صفر/نبود مقدار، اتحاد مبتنی بر کامل‌ترین داده، namespace مستقل شرط عرضه/ملک و یکتاسازی آخرین معرفی.
- `ZaminexF/src/features/crm/introductionComparison.runtime.test.tsx` (جدید): انتخاب و دریافت واقعی ویژگی از API، دارد/ندارد، سقف سه انتخاب و خطای دریافت بدون نمایش نبود امکانات.
- `ZaminexB/apps/listings/serializers.py`: propertyAttributeDetails خواندنی در StaffPropertyFileDetailSerializer با helper عمومی موجود.
- `ZaminexB/apps/listings/tests_staff_explorer.py`: آزمون API با ویژگی Boolean=false ذخیره‌شده و ویژگی تعریف‌شده ولی بی‌مقدار؛ false حفظ و بی‌مقدار جعل نمی‌شود.
- `DESIGN.md`، همین گزارش و `docs/DEVELOPER-HANDOFF.fa.md`: ثبت تصمیم و تحویل.

تغییرهای قبلی مخزن به این نوبت نسبت داده نمی‌شوند.

## بررسی و انتقال
۱۶ آزمون هدفمند ابتدا موفق و مجموعه کامل فرانت شامل ۵۸۷ آزمون در ۷۲ فایل با دو worker موفق شد؛ پس از آن فقط محدودیت ارتفاع/سربرگ ثابت جدول تکمیل شد. ۲۴ آزمون گروه apps.listings.tests_staff_explorer روی پایگاه مستقل موفق بود، شامل حفظ false واقعی و عدم تبدیل ویژگی بی‌مقدار به false. lint/build نهایی موفق (۹٫۸۴ ثانیه) و diff-check موفق است. مرورگر طبق دستور کاربر و کل بک‌اند خارج گروه نام‌برده اجرا نشد؛ تأیید دیداری ادعا نمی‌شود. هشدار locale قدیمی pg_trgm پایگاه مستقل باقی است؛ هشدار ساخت قدیمی هنگام آغاز آزمون با build نهایی رفع می‌شود.

مدل، migration، داده اصلی، تنظیم و وابستگی تغییر نکردند. فیلد API افزایشی است؛ فرانت و بک‌اند هم‌نسخه، reload سرویس و build خروجی یا ساخت در مقصد لازم است. بدون فیلد تازه، مبلغ/مشخصات پایه هست ولی امکانات ملک کامل نیست. commit، push یا استقرار خارجی انجام نشد.

check محیط اصلی پس از build بدون ایراد و diff-check نهایی موفق بود.

## مسیر دقیق دارایی‌های خروجی ساخت
خروجی Vite بازسازی شد؛ تغییر hash/importها ناشی از همین ساخت است.

ساخته‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-CLGAGkpx.js`
- `ZaminexB/static/frontend/assets/ActionMenu-DjIsbWxr.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-BBPNQJgM.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-D7vRBkwe.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B0E-h4Fm.js`
- `ZaminexB/static/frontend/assets/App-BTC0jEdQ.js`
- `ZaminexB/static/frontend/assets/AreaChart-CEbcG5tL.js`
- `ZaminexB/static/frontend/assets/AttributesPage-HNzOmlS0.js`
- `ZaminexB/static/frontend/assets/Badge-DYbJ0SpR.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-oI_HJush.js`
- `ZaminexB/static/frontend/assets/CityCombobox-D85xJLMX.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-Dlsx1SjK.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BDjFanP5.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CKWdtdzp.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-MaOG69ZF.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-D3WQf50U.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-pc8M9dTw.js`
- `ZaminexB/static/frontend/assets/CrmPages-DqNeqrI2.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-C77HgG5A.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-0StSKLon.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-mGnNgwQb.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-Bg8VSmsF.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-D1WH8Z2a.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BpPYLxF4.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CK_3LTTV.js`
- `ZaminexB/static/frontend/assets/Input-BvCR89Dv.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-Ct6DsfQr.js`
- `ZaminexB/static/frontend/assets/KpiCard-q-QfvLkI.js`
- `ZaminexB/static/frontend/assets/LocationSelect-X72LnEy7.js`
- `ZaminexB/static/frontend/assets/LoginPage-DPp202Ho.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CLa1YxnB.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-CIH-8CoK.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-Do82JrB9.js`
- `ZaminexB/static/frontend/assets/PageHeader-q575nHHY.js`
- `ZaminexB/static/frontend/assets/Pagination-CRny2PcA.js`
- `ZaminexB/static/frontend/assets/PieChart-GeHxo1Fi.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-xBQMLMRC.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DBQSjWwD.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Td-F-W7E.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CyBwqk4o.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CpYCtMMG.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-Gt5xHWSL.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CCc7cqLe.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Xgl2VeE8.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CHOtCO2g.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-CILBgEzS.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CGtww4fN.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BWwdmNL6.js`
- `ZaminexB/static/frontend/assets/RadarChart-VJRCrlVL.js`
- `ZaminexB/static/frontend/assets/SelectField-CjmVuz1z.js`
- `ZaminexB/static/frontend/assets/SettingsPage-WMfYC9c6.js`
- `ZaminexB/static/frontend/assets/StatusBadge-MO-lMYnT.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-1nSDDeUJ.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DJPi3hBf.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-D1okiY5M.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-B-idm9Q8.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CHYhu_g9.js`
- `ZaminexB/static/frontend/assets/TicketsPage-uWd9INVV.js`
- `ZaminexB/static/frontend/assets/YAxis-D4IJl9AY.js`
- `ZaminexB/static/frontend/assets/archive-CNcxU2sa.js`
- `ZaminexB/static/frontend/assets/arrow-left-CqmmuUUv.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-D3Sb1hVM.js`
- `ZaminexB/static/frontend/assets/building-D-z-6Dyn.js`
- `ZaminexB/static/frontend/assets/chevron-up-fmOkwLHT.js`
- `ZaminexB/static/frontend/assets/circle-alert-B8Jyk97_.js`
- `ZaminexB/static/frontend/assets/clock-3-zByEzkT_.js`
- `ZaminexB/static/frontend/assets/clock-DzBexNl3.js`
- `ZaminexB/static/frontend/assets/download-93Je0R88.js`
- `ZaminexB/static/frontend/assets/eye-BIWKStBZ.js`
- `ZaminexB/static/frontend/assets/funnel-Cs6rduke.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DYbBA_fp.js`
- `ZaminexB/static/frontend/assets/history-Duq4lJK2.js`
- `ZaminexB/static/frontend/assets/image-QaNZ9ywR.js`
- `ZaminexB/static/frontend/assets/layers-o9tQp7Qi.js`
- `ZaminexB/static/frontend/assets/leaflet-BTj128-R.js`
- `ZaminexB/static/frontend/assets/list-LIXSdoXB.js`
- `ZaminexB/static/frontend/assets/loader-circle-CuB0p6AB.js`
- `ZaminexB/static/frontend/assets/mail--cPY4H5y.js`
- `ZaminexB/static/frontend/assets/main-CDFPOEbR.css`
- `ZaminexB/static/frontend/assets/main-peADk39v.js`
- `ZaminexB/static/frontend/assets/message-square-osb_8MPb.js`
- `ZaminexB/static/frontend/assets/pageQuery-DrrRHtvt.js`
- `ZaminexB/static/frontend/assets/pen-DDk8-ht2.js`
- `ZaminexB/static/frontend/assets/phone-5DpqcmpA.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DE5BitOX.js`
- `ZaminexB/static/frontend/assets/ruler-BnoAxtPV.js`
- `ZaminexB/static/frontend/assets/search-B_klodIE.js`
- `ZaminexB/static/frontend/assets/send-BuOOuwzS.js`
- `ZaminexB/static/frontend/assets/smartphone-C3gtVVAC.js`
- `ZaminexB/static/frontend/assets/sparkles-T2alOiH8.js`
- `ZaminexB/static/frontend/assets/tag-BhI3XNZG.js`
- `ZaminexB/static/frontend/assets/target-BWwhaZOk.js`
- `ZaminexB/static/frontend/assets/trash-2-DZGlEWBf.js`
- `ZaminexB/static/frontend/assets/upload-DpvUVPq4.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BLIHoxkb.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DQ2BbUoW.js`
- `ZaminexB/static/frontend/assets/useRoles-DLR-eh9S.js`
- `ZaminexB/static/frontend/assets/user-round--ukmZKtv.js`
- `ZaminexB/static/frontend/assets/x-Bwopyt3q.js`

حذف‌شده:
- `ZaminexB/static/frontend/assets/AIDescription-DM6DGWYS.js`
- `ZaminexB/static/frontend/assets/ActionMenu-sMGkVObI.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-qmlqxgsy.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-ToqGy9ry.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CRzpDzoQ.js`
- `ZaminexB/static/frontend/assets/App-Kl2XlXbA.js`
- `ZaminexB/static/frontend/assets/AreaChart-BsM3H3Rz.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BOZQr2Hp.js`
- `ZaminexB/static/frontend/assets/Badge-Dfg03qgM.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BlLYYPmv.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DW_MNm8V.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DgQKs573.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DqskRi1b.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-l7kuIZOJ.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-BmZ830wU.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-CclWa5U6.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BUEFL7TG.js`
- `ZaminexB/static/frontend/assets/CrmPages-BaPj6VKP.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CLP6w_x_.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-ChvaZ8ig.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BnpE0LZS.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CCXELvB0.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DbfWk7U5.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BDXriCGz.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-D_AVFo22.js`
- `ZaminexB/static/frontend/assets/Input-CTd0aRJL.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DyszOWnv.js`
- `ZaminexB/static/frontend/assets/KpiCard-Ym_NYqSi.js`
- `ZaminexB/static/frontend/assets/LocationSelect-Cij-Dzeg.js`
- `ZaminexB/static/frontend/assets/LoginPage-Bkg4W_w7.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Dk4K88ma.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BoEhnby_.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-ChQohGSj.js`
- `ZaminexB/static/frontend/assets/PageHeader-C-srbIAp.js`
- `ZaminexB/static/frontend/assets/Pagination-Ic0ZB4_n.js`
- `ZaminexB/static/frontend/assets/PieChart-BCBeqUFA.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DZhSME2s.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CdYGvemh.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CqgE4dof.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CW-eVDdG.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DoIB4qmn.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-BWfW9SHQ.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-DzryG9j-.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CGBHDI-f.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-BkzCkKAA.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DvEWFFej.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage--RkOkV2-.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CzYuwFS8.js`
- `ZaminexB/static/frontend/assets/RadarChart-Bd7sQL6Q.js`
- `ZaminexB/static/frontend/assets/SelectField-n_oZv45V.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Do0iTfrY.js`
- `ZaminexB/static/frontend/assets/StatusBadge-C3iHNISf.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BPAxhJwy.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DV_oK9MT.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-B10e_5yA.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DZHEjjvV.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-BzIFv5cM.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CmGbuEzK.js`
- `ZaminexB/static/frontend/assets/YAxis-DU1DwNpv.js`
- `ZaminexB/static/frontend/assets/archive-Bf1A-zYu.js`
- `ZaminexB/static/frontend/assets/arrow-left-u1t-6SDy.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-DZaBXsqc.js`
- `ZaminexB/static/frontend/assets/building-ChSwEmmZ.js`
- `ZaminexB/static/frontend/assets/chevron-up-DDcvyZbX.js`
- `ZaminexB/static/frontend/assets/circle-alert-B5D5L09I.js`
- `ZaminexB/static/frontend/assets/clock-3-Dx0FAIvy.js`
- `ZaminexB/static/frontend/assets/clock-CUL94h6P.js`
- `ZaminexB/static/frontend/assets/download-x73kLeVH.js`
- `ZaminexB/static/frontend/assets/eye-Bk1KWSl3.js`
- `ZaminexB/static/frontend/assets/funnel-F3lbLV8F.js`
- `ZaminexB/static/frontend/assets/grip-vertical-BFQw4xfe.js`
- `ZaminexB/static/frontend/assets/history-Cilc-D8I.js`
- `ZaminexB/static/frontend/assets/image-C0AMsHnv.js`
- `ZaminexB/static/frontend/assets/layers--m1YxiAj.js`
- `ZaminexB/static/frontend/assets/leaflet-CGh8ErTA.js`
- `ZaminexB/static/frontend/assets/list-CKXfa5Hv.js`
- `ZaminexB/static/frontend/assets/loader-circle-hc2ytbHi.js`
- `ZaminexB/static/frontend/assets/mail-C-GUoNUg.js`
- `ZaminexB/static/frontend/assets/main-Aphkvp_F.css`
- `ZaminexB/static/frontend/assets/main-Cdp50Ak_.js`
- `ZaminexB/static/frontend/assets/message-square-QpopUAIW.js`
- `ZaminexB/static/frontend/assets/pageQuery-DvsyCA1d.js`
- `ZaminexB/static/frontend/assets/pen-DQvcmJp7.js`
- `ZaminexB/static/frontend/assets/phone-BsZCTyIu.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DVlMKp1c.js`
- `ZaminexB/static/frontend/assets/ruler-Cp8Rz1Wa.js`
- `ZaminexB/static/frontend/assets/search-TQRL2GLD.js`
- `ZaminexB/static/frontend/assets/send-CSDgSfDd.js`
- `ZaminexB/static/frontend/assets/smartphone-kICWLYlg.js`
- `ZaminexB/static/frontend/assets/sparkles-DC4J2SxP.js`
- `ZaminexB/static/frontend/assets/tag-CroWsR-5.js`
- `ZaminexB/static/frontend/assets/target-D3e4IZMs.js`
- `ZaminexB/static/frontend/assets/trash-2-CnkHcfRl.js`
- `ZaminexB/static/frontend/assets/upload-B0sJ2G03.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DNMDB3mE.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DWj66alj.js`
- `ZaminexB/static/frontend/assets/useRoles-B6HuRRmX.js`
- `ZaminexB/static/frontend/assets/user-round-CVYy2g-e.js`
- `ZaminexB/static/frontend/assets/x-CV1YyXsA.js`

ویرایش‌شده:
- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
