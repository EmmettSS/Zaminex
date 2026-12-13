# ساعت مودالی قابل تایپ، جزئیات دو ستونی و وضعیت بازدید — ۳ نوامبر ۲۰۲۶

## تصمیم‌های نهایی کاربر و قبل/بعد

کاربر انتخابگر دو select ساعت را نپذیرفت و ساعت قابل تایپ/کم‌وزیاد هم‌ردیف تاریخ خواست؛ در پیام بعدی تأکید کرد حتماً با پنجره مثل تاریخ باز شود. نسخه نهایی روی فرم فقط دکمه ساعت هم‌ارتفاع ۴۴px و در ورودی مرکب عرض ۱۱rem دارد. کلیک مودال انتخاب ساعت تهران را باز می‌کند؛ فقط ساعت ۰۰..۲۳ و دقیقه ۰۰..۵۹، بدون AM/PM/ثانیه. دو بخش تایپی با صفحه‌کلید عددی، پشتیبانی ارقام فارسی/عربی و دکمه/کلید بالا/پایین دارند. مقدار یک‌رقمی هنگام خروج دو‌رقمی و مرز ساعت/دقیقه wrap می‌شود. مقدار خارج بازه با پیام فارسی و aria-invalid نگه داشته می‌شود تا اصلاح شود؛ تأیید غیرفعال و زمان قبلی فرم دست‌نخورده می‌ماند. عدد نامعتبر silently clamp نمی‌شود. پیش‌فرض داخل پنجره خالی ۰۹:۰۰ است ولی تا تأیید به فرم نوشته نمی‌شود. انصراف/Escape/بستن، تغییر موقت را کنار می‌گذارد؛ کلیک بیرون ساعت را نمی‌بندد. ساعت اختیاری گزینه پاک‌کردن دارد. قرارداد HH:mm و تبدیل موجود تهران به ISO UTC و پیش‌نمایش نهایی حفظ شده‌اند.

برای حفظ رفتار پنجره‌های تودرتو، AccessibleModal موجود بدون تغییر منطق به shared/ui منتقل شد و مسیر قبلی CRM آن را re-export می‌کند. در نتیجه فقط یک stack فوکوس/Escape وجود دارد؛ Escape پنجره ساعت را می‌بندد و فرم مادر باز می‌ماند. shared دیگر به feature CRM وابسته نیست. همه مصرف‌کنندگان Time24Input، از جمله تاریخ‌وساعت مشترک، پیگیری و تیکت، این رفتار تازه را دارند.

کاربر جزئیات درخواست را دو ستونی مانند پرونده ملک خواست: رکورد منتخب همچنان جزئیات خود را باز می‌کند، نه فهرست درخواست‌ها کنار آن. در دسکتاپ ستون اصلی ۸/۱۲ و کارها/پیگیری‌ها ۴/۱۲ است؛ عرض کمتر روی هم می‌آیند. CaseActivityPanel موجود با همان API timeline درخواست در ستون کنار و sticky نمایش داده می‌شود. محتوای تکراری آن از تب تاریخچه برداشته و راهنمای محل رویدادها گذاشته شد. دکمه‌های ستون کنار در درخواست «ثبت کار پرونده/ثبت پیگیری پرونده» نام دارند تا با پیگیری فایل معرفی‌شده اشتباه نشوند؛ پرونده ملک نام قبلی را حفظ کرده است. مجوز و داده سرور یا فرم نمایشی تازه ایجاد نشده‌اند.

مشاور متقاضی و مشاور ملک در معرفی جزئیات/ویزارد/معرفی مستقل، هرکدام سطر و آیکون مستقل دارند (شخص و خانه). نام غایب تعیین نشده است؛ در فضای کم هر سطر truncate و متن کامل در title و DOM دسترس‌پذیر می‌ماند. تغییر صرفاً title/کلاس نهایی بعد از آزمون کامل انجام شد.

کاربر سپس وضعیت بازدیدها را مانند معرفی خواست. helper فیلتر قبلی برای kind=viewing توسعه یافت: همه، مورد پسند، در انتظار بازدید، بدون تمایل و لغوشده با شمارش واقعی؛ دسته خالی پنهان و اولویت پیش‌فرض مانند معرفی مورد پسند، سپس انتظار، سپس بدون تمایل و سپس لغوشده است. لغوشده از عدم تمایل جداست؛ بازدید بی‌نتیجه حتی با result غیرمعمول در انتظار می‌ماند. انتخاب دستی/شمارش/refresh مانند معرفی حفظ و در تقویم، دامنه فیلتر روز منتخب است. همه، ترتیب انتظار اولِ helper قبلی را نگه می‌دارد. بازدیدهای جزئیات/ویزارد و کارت‌های روز تقویم فیلتر می‌شوند؛ خود تقویم و برگه چاپ که انتخاب مستقل دارد با این فیلتر داده‌ای حذف نمی‌کنند. فیلتر ویزارد بیرون قفل اقدام مرحله گذشته است.

آخرین تصمیم کاربر درباره کارت‌ها: معرفی و بازدید درخواست/ویزارد **حداکثر دو کارت هر ردیف** باشند. این تصمیم سقف سه‌تایی قبلی در همین دو مسیر را جایگزین می‌کند؛ فهرست مستقل اکسپلور/املاک با این درخواست بی‌دلیل دو ستونی نشده است. قاب عکس کامل کوتاه و اقدام‌های دو ستونی کارت حفظ‌اند.

## مسیر دقیق فایل‌ها و دلیل

- `ZaminexF/src/shared/components/ui/Time24Input.tsx`: انتخابگر تایپی/فلش‌دار داخل مودال، draft/confirm/cancel، محدودیت و کنترل صفحه‌کلید و دکمه هم‌ارتفاع تاریخ.
- `ZaminexF/src/shared/components/ui/JalaliDateTimeInput.tsx`: عرض جمع‌وجور کادر ساعت و حفظ تبدیل موجود.
- `ZaminexF/src/shared/components/ui/AccessibleModal.tsx` (جدید): پیاده‌سازی موجود مودال مشترک با همان stack، فوکوس و Escape.
- `ZaminexF/src/features/crm/components/AccessibleModal.tsx`: re-export سازگار مسیر قبلی CRM؛ منطق دومی ایجاد نشده.
- `ZaminexF/src/shared/components/ui/Time24Input.runtime.test.tsx`: تایپ فارسی، تأیید/انصراف، مرزها، invalid و بسته‌شدن فقط ساعت در مودال تودرتو.
- `ZaminexF/src/shared/components/ui/JalaliDateTimeInput.runtime.test.tsx`: تعامل مودال ساعت در همان regressionهای تاریخ/UTC/نیمه‌شب.
- `ZaminexF/src/features/crm/dateConsistency.runtime.test.tsx`: بازکردن/تأیید ساعت جدید در پیگیری و حفظ تبدیل صحیح تهران.
- `ZaminexF/src/features/crm/components/IntroductionAdvisors.tsx` (جدید): دو سطر مستقل مشاورها با آیکون و متن کامل قابل مشاهده در title.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: ستون اصلی/کارها، مشاورهای مجزا، فیلتر بازدید و سقف دو کارت.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: مشاورهای مجزا، فیلتر بازدید و سقف دو کارت در ویزارد.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: مشاورها در سطرهای مجزا در صفحه مستقل.
- `ZaminexF/src/features/crm/components/CasePanels.tsx`: نام روشن اقدام‌های پرونده درخواست در ستون کارها؛ رفتار/API قبلی حفظ است.
- `ZaminexF/src/features/crm/components/IntroductionStatusFilter.tsx`: پشتیبانی گروه و برچسب/شمارش لغوشده و نتیجه بازدید، بدون تغییر گروه‌بندی معرفی.
- `ZaminexF/src/features/crm/introductionStatusFilter.runtime.test.tsx`: فیلتر و شمارش نتیجه مثبت/انتظار/لغو/منفی بازدید.
- `ZaminexF/src/features/crm/pages/ViewingsPage.tsx`: فیلتر وضعیت کارت‌های روز منتخب با دامنه همان روز.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: اثبات ستون مستقل کارها؛ آزمون بازدید دوم در مذاکره اول اکنون ابتدا گروه انتظار را انتخاب می‌کند، چون پیش‌فرض طبق خواست کاربر مورد پسند است.
- `DESIGN.md`: تصمیم ساعت مودالی، ستون کارها، فیلتر بازدید و حداکثر دو کارت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/time-modal-inquiry-layout-status-2026-11-03.fa.md`: همین گزارش.

## بررسی و انتقال

نسخه inline اولیه ۲۱ آزمون هدفمند موفق داشت. پس از مودال و دو ستون، اجرای کامل ۶۱۳ آزمون در ۷۸ فایل موفق. سپس فیلتر بازدید اضافه شد؛ یک انتظار قدیمی آزمون که بدون انتخاب گروه منتظر کارت انتظار می‌ماند، با انتخاب واقعی گروه انتظار هماهنگ شد؛ action/version/اجرا همچنان آزموده است. اجرای کامل نهایی **۶۱۴ آزمون/۷۸ فایل موفق**. بعد از آن فقط تک‌خطی/title نام مشاور تکمیل شد. lint/build نهایی و check و دارایی‌های دقیق پایین ثبت می‌شود. مرورگر/چاپ واقعی طبق دستور کاربر و تست backend این نوبت اجرا نشدند؛ DOM test تأیید تصویری مرورگر نیست. backend، مدل/migration، داده اصلی و سابقه، تنظیمات و وابستگی تغییر نکردند. سورس فرانت و build هم‌نسخه منتقل یا در مقصد ساخته شود؛ فایل مشترک جدید مودال هم لازم است. commit/push/استقرار خارجی انجام نشده؛ تغییرهای قبلی مخزن به این نوبت نسبت داده نشده‌اند.

نتیجه پایانی: lint/build نهایی ۹٫۵۱ ثانیه، check پس از ساخت بدون ایراد و diff-check موفق.

## دارایی‌های ساخت نسبت به ابتدای این بخش

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-CCsiT-nV.js`
- `ZaminexB/static/frontend/assets/ActionMenu-1ChnE6rX.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-YRToDmaN.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BzMOwiZE.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-b1hwBjiM.js`
- `ZaminexB/static/frontend/assets/App-DC-JVJCq.js`
- `ZaminexB/static/frontend/assets/AreaChart-bBKZvqdz.js`
- `ZaminexB/static/frontend/assets/AttributesPage-D3OrHVmW.js`
- `ZaminexB/static/frontend/assets/Badge-_jD9FGb6.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-vMzYwD6H.js`
- `ZaminexB/static/frontend/assets/CityCombobox-ByaN-gAa.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BYnpWvMA.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-C1b1VzMK.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-D_hN7pkc.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Cbe4p8P5.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-Cq25SF-k.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Dkf44LbY.js`
- `ZaminexB/static/frontend/assets/CrmPages-DXr4dY-1.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-DlHAqGVo.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-rlxPqfZP.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-CHbW30Xh.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-D5EC4bnP.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-B2gzwtoh.js`
- `ZaminexB/static/frontend/assets/EmptyChart-CS_WMlVM.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BlE5pv_o.js`
- `ZaminexB/static/frontend/assets/Input-CToIdMwj.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-DL-Jmubf.js`
- `ZaminexB/static/frontend/assets/KpiCard-Bz7nHj84.js`
- `ZaminexB/static/frontend/assets/LocationSelect-B_F4_GLZ.js`
- `ZaminexB/static/frontend/assets/LoginPage-BorzPtBg.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Bry0cXRI.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Cm9dvigh.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-4QPMmvx6.js`
- `ZaminexB/static/frontend/assets/PageHeader-DU2epyjA.js`
- `ZaminexB/static/frontend/assets/Pagination-lek4jZK9.js`
- `ZaminexB/static/frontend/assets/PieChart-CpJQi1iE.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-D9-Z6ggv.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-hphr4_Gx.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CO5qezAG.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BF8Vj1pS.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-G9OccFW5.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DvxRngC7.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-gNwM4mqE.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-Uy7sXxr_.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-BWiqAA0J.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BDqkaRNi.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DLiTrx0l.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-l_XisTSn.js`
- `ZaminexB/static/frontend/assets/RadarChart-Ck68hE8t.js`
- `ZaminexB/static/frontend/assets/SelectField-C3gXT5T_.js`
- `ZaminexB/static/frontend/assets/SettingsPage-C7OekYx-.js`
- `ZaminexB/static/frontend/assets/StatusBadge-C8OPljBY.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BeHKmTnM.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-CZGtfmJq.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-9acXuECx.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-CaOxtVwp.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-x94AjkDY.js`
- `ZaminexB/static/frontend/assets/TicketsPage-jBQzQJtl.js`
- `ZaminexB/static/frontend/assets/Time24Input-CKT5Oqp6.js`
- `ZaminexB/static/frontend/assets/YAxis-DThTdlyG.js`
- `ZaminexB/static/frontend/assets/archive-DOgUIpI0.js`
- `ZaminexB/static/frontend/assets/arrow-left-CYWenVRQ.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BfWx4gQV.js`
- `ZaminexB/static/frontend/assets/building-CqP4eK47.js`
- `ZaminexB/static/frontend/assets/chevron-up-P2sLgF7U.js`
- `ZaminexB/static/frontend/assets/circle-alert-BGLzl8CA.js`
- `ZaminexB/static/frontend/assets/clock-3-Db00pc-7.js`
- `ZaminexB/static/frontend/assets/clock-gdqdDVF6.js`
- `ZaminexB/static/frontend/assets/download-C8sk0bon.js`
- `ZaminexB/static/frontend/assets/eye-DTU9qamf.js`
- `ZaminexB/static/frontend/assets/funnel-DHvTffEM.js`
- `ZaminexB/static/frontend/assets/grip-vertical-EyhftL7w.js`
- `ZaminexB/static/frontend/assets/history-COfE5PSZ.js`
- `ZaminexB/static/frontend/assets/image-YpBzcORX.js`
- `ZaminexB/static/frontend/assets/layers-C21XpN-f.js`
- `ZaminexB/static/frontend/assets/leaflet-Mg_qWxZu.js`
- `ZaminexB/static/frontend/assets/list-Bd1GHSOU.js`
- `ZaminexB/static/frontend/assets/loader-circle-q62ntUq0.js`
- `ZaminexB/static/frontend/assets/mail-V175duSW.js`
- `ZaminexB/static/frontend/assets/main-9gfcC-0o.css`
- `ZaminexB/static/frontend/assets/main-yp5D7ss7.js`
- `ZaminexB/static/frontend/assets/message-square-Cp62TIbW.js`
- `ZaminexB/static/frontend/assets/pageQuery-CTRGUU7U.js`
- `ZaminexB/static/frontend/assets/pen-BjbXZJ81.js`
- `ZaminexB/static/frontend/assets/phone-DypRF9gD.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DA2Sm5Ve.js`
- `ZaminexB/static/frontend/assets/ruler-BtqPao2S.js`
- `ZaminexB/static/frontend/assets/search-B9yu5tIL.js`
- `ZaminexB/static/frontend/assets/send-CpZSMS4D.js`
- `ZaminexB/static/frontend/assets/smartphone-B7__4QO6.js`
- `ZaminexB/static/frontend/assets/sparkles-wo7UScqr.js`
- `ZaminexB/static/frontend/assets/tag-qURPhh4s.js`
- `ZaminexB/static/frontend/assets/target-CUkDibBS.js`
- `ZaminexB/static/frontend/assets/trash-2-BoE_Z59U.js`
- `ZaminexB/static/frontend/assets/upload-BrrERFVu.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-B_uhLhoB.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DEs4eDmp.js`
- `ZaminexB/static/frontend/assets/useRoles-DPvvHKTx.js`
- `ZaminexB/static/frontend/assets/user-round-w1XEki6v.js`
- `ZaminexB/static/frontend/assets/x-Bli6KDND.js`

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-B-EOnpqX.js`
- `ZaminexB/static/frontend/assets/ActionMenu-rEghk8PO.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-ZrFxWcYW.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Ct9BdAGb.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B8NojFHX.js`
- `ZaminexB/static/frontend/assets/App--hIjDR58.js`
- `ZaminexB/static/frontend/assets/AreaChart-DBeJCHR3.js`
- `ZaminexB/static/frontend/assets/AttributesPage-B_ii9Cid.js`
- `ZaminexB/static/frontend/assets/Badge-CHinqnqN.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-dAv0Kt46.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DBCsWs-c.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-djIONjf6.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Cf7PwI43.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DIya4PzY.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Dalb9kVY.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BqVHFXxY.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DZdc7AhC.js`
- `ZaminexB/static/frontend/assets/CrmPages-BO1LzbXa.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-8uvaD80M.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CODbsFNx.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-C1fQEgtU.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DNQp79H4.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BxybmPiP.js`
- `ZaminexB/static/frontend/assets/EmptyChart-3PV9-Ng1.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BFTnE9Tl.js`
- `ZaminexB/static/frontend/assets/Input-CgnBfekH.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-C07_UCxJ.js`
- `ZaminexB/static/frontend/assets/KpiCard-BsQTC41a.js`
- `ZaminexB/static/frontend/assets/LocationSelect-BkwDOrAO.js`
- `ZaminexB/static/frontend/assets/LoginPage-SXd8-Qac.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-B_GedhFa.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-C0CPiAsm.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-BaNcmv5U.js`
- `ZaminexB/static/frontend/assets/PageHeader-CMJnrhj0.js`
- `ZaminexB/static/frontend/assets/Pagination-dAmcHY6y.js`
- `ZaminexB/static/frontend/assets/PieChart-CYA1Tat0.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-C3T74Lk3.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CEvCvrJ5.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CSrMI1e-.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BNx1qkXx.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-BMfNR5x2.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-jGSNm94b.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CCH4zSwG.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-dxJKV2U0.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CkyvMixC.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BWvTEoWr.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BsG2rjDu.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BTm0m9lU.js`
- `ZaminexB/static/frontend/assets/RadarChart-Ci-UwURi.js`
- `ZaminexB/static/frontend/assets/SelectField-4YeZ-ydw.js`
- `ZaminexB/static/frontend/assets/SettingsPage-RQA0y5th.js`
- `ZaminexB/static/frontend/assets/StatusBadge-x5sLXK7E.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-ChEslcG_.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-Dri7KsdU.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-D6kQyYqd.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DxwZ3BRe.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-DxRLcXlL.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CQSZn5ca.js`
- `ZaminexB/static/frontend/assets/Time24Input-5qjo9m2u.js`
- `ZaminexB/static/frontend/assets/YAxis-bJoYHqWO.js`
- `ZaminexB/static/frontend/assets/archive-y6U3joso.js`
- `ZaminexB/static/frontend/assets/arrow-left-CYmYNTgW.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-Dqf1Htca.js`
- `ZaminexB/static/frontend/assets/building-DCmqoqq7.js`
- `ZaminexB/static/frontend/assets/chevron-up-DUjNbNPO.js`
- `ZaminexB/static/frontend/assets/circle-alert-Q00EAxW0.js`
- `ZaminexB/static/frontend/assets/clock-3-BGwsCvis.js`
- `ZaminexB/static/frontend/assets/clock-BPt_0ijO.js`
- `ZaminexB/static/frontend/assets/download-DeQWbdvh.js`
- `ZaminexB/static/frontend/assets/eye-rUMbJMau.js`
- `ZaminexB/static/frontend/assets/funnel-CBxwMWaM.js`
- `ZaminexB/static/frontend/assets/grip-vertical-D6yQWHfm.js`
- `ZaminexB/static/frontend/assets/history-Dp7qXyzn.js`
- `ZaminexB/static/frontend/assets/image-O-uGPZb3.js`
- `ZaminexB/static/frontend/assets/layers-CL8pmm_h.js`
- `ZaminexB/static/frontend/assets/leaflet-D3aMWs3W.js`
- `ZaminexB/static/frontend/assets/list-BiFn98eo.js`
- `ZaminexB/static/frontend/assets/loader-circle-Cceuq5__.js`
- `ZaminexB/static/frontend/assets/mail-Bs-qTQha.js`
- `ZaminexB/static/frontend/assets/main-DfR79-s1.css`
- `ZaminexB/static/frontend/assets/main-JS-REQ0h.js`
- `ZaminexB/static/frontend/assets/message-square-i0lkqjcv.js`
- `ZaminexB/static/frontend/assets/pageQuery-DVic1YSA.js`
- `ZaminexB/static/frontend/assets/pen-N5iwEayN.js`
- `ZaminexB/static/frontend/assets/phone-wVAl10Hu.js`
- `ZaminexB/static/frontend/assets/refresh-cw-B8JqiFgt.js`
- `ZaminexB/static/frontend/assets/ruler-Bgiz-r-I.js`
- `ZaminexB/static/frontend/assets/search-DMeWe7u5.js`
- `ZaminexB/static/frontend/assets/send-cNgK6gO5.js`
- `ZaminexB/static/frontend/assets/smartphone-BDPIZIkH.js`
- `ZaminexB/static/frontend/assets/sparkles-BqtcUOz4.js`
- `ZaminexB/static/frontend/assets/tag-B1HkD2Ud.js`
- `ZaminexB/static/frontend/assets/target-CNXBzPjQ.js`
- `ZaminexB/static/frontend/assets/trash-2-BywqspND.js`
- `ZaminexB/static/frontend/assets/upload-DUt5GoV_.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-CK1FaE4D.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BK21IrhY.js`
- `ZaminexB/static/frontend/assets/useRoles-C5CFYoFg.js`
- `ZaminexB/static/frontend/assets/user-round-l3zCWGlN.js`
- `ZaminexB/static/frontend/assets/x-omgi2EQu.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
