# معرفی متقاضی، اقدام همان‌جا و پیمایش مراحل — ۳ نوامبر ۲۰۲۶

## خواسته و رفتار قبل/بعد

کاربر سه اصلاح معرفی خواست: فایل دارای معرفی باز، قبلاً معرفی‌شده مشخص شود؛ فایل دارای سابقه معرفی بسته، معرفی مجدد داشته باشد؛ پس از معرفی، بخش معرفی‌شده پیش‌فرض شود؛ بازخورد علاقه/دلیل فوراً دیده شود و ثبت بازدید و پیگیری کنار همان معرفی ممکن باشد. در ادامه امکان پیمایش مراحل قبلی و دیدن اطلاعاتشان را نیز خواست.

پاسخ matches قبلاً فقط وجود معرفی باز را مشخص می‌کرد؛ اکنون previously_introduced نیز افزایشی است. already_introduced همچنان یعنی معرفی OPEN برای همین درخواست/فایل؛ قبلاً معرفی‌شده نمایش داده و دکمه معرفی دوباره نشان داده نمی‌شود. در نبود معرفی باز و وجود سابقه، دکمه معرفی مجدد است. تاریخچه وضعیت معرفی‌ها در یک query برای همان درخواست جمع می‌شود؛ query وجود معرفی به‌ازای هر فایل حذف شد. introduce قدیمی همچنان برای معرفی باز idempotent است؛ معرفی مجدد بعد از بسته‌شدن، رکورد مستقل و snapshot مستقل می‌سازد و سابقه قبلی را پاک نمی‌کند. «بسته» در این تصمیم، معرفی بسته است؛ بستن کل درخواست همچنان تابع قواعد سرور است و در این نوبت اجازه دورزدن آن داده نشده است.

علت اصلی ندیدن بازخورد جدید این بود که InquiriesPage پس از mutation فقط اطلاعات Inquiry را دوباره می‌گرفت؛ معرفی version مستقل دارد و نسخه درخواست لزوماً تغییر نمی‌کرد. اکنون mutation و اقدام‌های معرفی خود داده مرتبط را نیز تازه می‌کنند؛ نتیجه بر پایه پاسخ واقعی سرور است. پس از موفقیت معرفی، مودال بسته و تب معرفی‌شده فعال است؛ شکست ثبت مودال را به‌عنوان موفقیت نمی‌بندد. ورود دوباره به درخواست دارای معرفی، در مرحله معرفی/بازدید، معرفی‌شده‌ها را پیش‌فرض می‌کند. تغییر علاقه و دلیل، بدون تغییر نسخه Inquiry نیز با GET مجدد دیده می‌شوند. انتخاب دستی همان اکسپلور نیز وجود معرفی باز را پیش از ساخت بررسی می‌کند.

IntroductionActions روی هر معرفی، علاقه‌مندی، فرم دلیل الزامی عدم علاقه، زمان بازدید و فرم پیگیری دارد. وضعیت/بازخورد/دلیل از معرفی سرور نمایش داده می‌شوند؛ بازدیدهای همان introduction در کارت نمایش داده می‌شوند. ثبت بازدید همان API واقعی /crm/api/viewings/ را با introduction دقیق و زمان می‌زند؛ پیگیری همان /followups/api/followups/ را با inquiryId واقعی و مسئول درخواست ثبت می‌کند و در تب پیگیری‌ها دیده می‌شود. ارجاع به شماره معرفی/عنوان فایل در notes پیگیری نگه داشته می‌شود؛ مدل فعلی پیگیری FK معرفی ندارد و رابطه تازه نمایشی اختراع نشده است. مسئول پیگیری، کارشناس مسئول درخواست است تا مدیرکل اشتباهاً به‌عنوان کارشناس نامعتبر به serializer معرفی نشود. کنترل مجوزهای introduction.manage/viewing.manage/followup.manage در UI و کنترل‌های فعلی API حفظ‌اند. معرفی بسته، دکمه بازدید/علاقه‌مندی تازه ندارد؛ کاربر برای معرفی تازه از معرفی مجدد استفاده می‌کند.

گردش مرحله‌ای پیش‌تر کارت‌های غیرقابل کلیک داشت. اکنون مراحل طی‌شده و مرحله جاری دکمه‌اند؛ مرحله نرسیده قفل است. currentStep از سرور و viewedStep محلی برای نمایش جدا هستند؛ جابه‌جایی نمایش POST یا عقب‌بردن پرونده ندارد. مرحله واقعی با نقطه و مرحله انتخابی با حلقه مشخص است؛ دکمه بازگشت به مرحله جاری وجود دارد. اطلاعات درخواست و نیاز مراحل قبل به‌صورت خلاصه خواندنی، تعیین مسئول به‌صورت مشاهده و مراحل عملیاتی قبلی در fieldset غیرفعال‌اند؛ معرفی‌های ثبت‌شده نیز در مرور مرحله معرفی نمایش داده می‌شوند. تأیید معلق هنگام عوض‌کردن مرحله پاک می‌شود. این مرور، نمایش داده‌های ثبت‌شده فعلی است؛ snapshot تاریخی از همه فیلدهای هر مرحله اختراع نشده است. snapshot مستقل معرفی در بک‌اند حفظ است.

پس از معرفی در ویزارد، به جزئیات همان درخواست هدایت می‌شود تا معرفی‌شده‌ها و اقدام‌های همان‌جا دیده شوند. ذخیره‌های ویزارد داده اختیاری مرتبط را نیز تازه می‌کنند؛ پیمایش فرم اولیه تازه‌ثبت‌شده را دوباره قابل ارسال نمی‌کند.

## مسیر دقیق فایل‌های همین نوبت

- `ZaminexB/apps/crm/services/inquiry_workflow.py`: جمع‌کردن وضعیت معرفی‌ها در یک query و افزودن previously_introduced به matches و available-listings مشترک؛ سایر منطق قبلی این فایل متعلق به این نوبت نیست.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: آزمون معرفی باز، بستن با دلیل، نشان سابقه و معرفی مجدد مستقل با حفظ دو رکورد.
- `ZaminexF/src/features/crm/lib/commercialDomain.ts`: نوع اختیاری افزایشی previously_introduced.
- `ZaminexF/src/features/crm/components/MatchPanel.tsx`: عنوان معرفی مجدد در سابقه بسته و حفظ نشان معرفی باز.
- `ZaminexF/src/features/crm/components/IntroductionFilePicker.tsx`: جلوگیری از معرفی دوباره فایل دارای معرفی باز از مسیر دستی نیز.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: فایل تازه؛ بازخورد/دلیل/زمان بازدید/پیگیری واقعی کنار هر معرفی با مجوز و خطای فارسی.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: تازه‌سازی مستقل معرفی‌ها، پیش‌فرض معرفی‌شده، ثبت همان‌جا، نمایش بازدید مرتبط، باقی‌ماندن در معرفی پس از اقدام و بستن مودال فقط بعد از موفقیت.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: مرور مراحل گذشته بدون mutation، نمایش انتخاب، اطلاعات خواندنی و ارجاع پس از معرفی موفق به جزئیات همان درخواست.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: فایل تازه؛ پیش‌فرض معرفی‌شده، علاقه/دلیل با نسخه درخواست ثابت، معرفی مجدد، مقصد موفق معرفی، POST واقعی بازدید/پیگیری با ID درست و نمایش نتیجه، مرور مرحله قبلی بدون فرم قابل ثبت.
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx`: انتظار محتوای تب به‌صورت async و حفظ بررسی بسته‌بودن جزئیات اختیاری. شکست در اجرای کامل نشان داد default دیرهنگام مرحله، تب دستی کاربر را بازنویسی می‌کرد؛ InquiriesPage اکنون انتخاب دستی هر درخواست را نگه می‌دارد و default آن را عوض نمی‌کند. skip/افزایش timeout انجام نشد.
- `DESIGN.md`: ثبت قرارداد معرفی و مرور مراحل.
- `docs/inquiry-introduction-actions-navigation-2026-11-03.fa.md`: همین گزارش و فهرست خروجی ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود واحد تحویل.

تغییرات از قبل موجود مخزن به این نوبت نسبت داده نمی‌شوند. ساختار دیتابیس، migration، داده اصلی، تنظیمات و وابستگی تازه تغییر نکرده‌اند؛ API فقط فیلد اختیاری افزایشی دارد. بک‌اند و فرانت هم‌نسخه و خروجی build یا ساخت در مقصد و reload سرویس بک‌اند لازم است. مرورگر طبق دستور کاربر اجرا نشده و تأیید دیداری ادعا نمی‌شود. commit، push یا استقرار خارجی انجام نشده است. نتیجه بررسی نهایی و تمام دارایی‌های ساخته/ویرایش/حذف‌شده در ادامه ثبت می‌شوند.


## علت دوم جابه‌جایی ناخواسته تب

اجرای کامل آزمون نشان داد انتخاب خودکار مرحله در یک effect، گاهی بعد از انتخاب دستی نیاز و بودجه اجرا می‌شد و تب را به پیشنهادها برمی‌گرداند. این صرفاً افزایش زمان آزمون نبود؛ InquiriesPage اکنون manualTabInquiry را برای همان درخواست نگه می‌دارد. پیش‌فرض مرحله و معرفی‌های دیررس انتخاب دستی کاربر را عوض نمی‌کنند؛ ورود به پرونده دیگر انتخاب اولیه خودش را دارد و معرفی موفق صریحاً معرفی‌شده را باز می‌کند. آزمون تأخیر دریافت معرفی‌ها و حفظ تب دستی نیز در inquiryIntroductionFlow.runtime.test.tsx اضافه شد.


## بررسی نهایی

۲۹ آزمون بک‌اند مرتبط در test_inquiry_workflow، test_inquiry_direct_assignment و test_inquiry_person_and_label روی پایگاه مستقل PostgreSQL موفق شدند. مجموعه کامل فرانت ۵۶۷ آزمون در ۶۷ فایل موفق شد؛ پنج آزمون تازه جریان معرفی/تب دستی/پیمایش و آزمون معرفی مجدد سرور در این مجموعه هستند. lint/build نهایی و diff-check فایل‌های مرتبط موفق بودند. manage.py check محیط اصلی پس از build بدون ایراد موفق شد.

اجرای کامل ابتدا ایراد واقعی بازنویسی تب دستی را آشکار کرد؛ پس از اصلاح علت و افزودن آزمون تأخیر، مجموعه کامل موفق شد. هشدار locale/pg_trgm فقط در پایگاه مستقل تست باقی بود؛ هشدار build قدیمی در زمان شروع تست با ساخت نهایی برطرف شد. مرورگر و کل بک‌اند خارج سه گروه نام‌برده اجرا نشدند؛ ارزیابی دیداری قطعی ادعا نمی‌شود.

## فایل‌های خروجی ساخت همین نوبت

این فایل‌ها خروجی Vite هستند؛ manifest، هش نام‌ها و importهای وابسته با سورس فعلی هماهنگ شدند. build تغییرات از قبل موجود سورس را نیز بسته‌بندی می‌کند؛ آن‌ها به این نوبت نسبت داده نمی‌شوند.

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-Br0VH6iR.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BU5uTvGV.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-BsVj3G5L.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-C1CTOr7R.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B-fuxcgK.js`
- `ZaminexB/static/frontend/assets/App-CfYwhYcS.js`
- `ZaminexB/static/frontend/assets/AreaChart--q0UeSaB.js`
- `ZaminexB/static/frontend/assets/AttributesPage-C1VxQJmx.js`
- `ZaminexB/static/frontend/assets/Badge-DdLmdYS2.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CF2vFcKY.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DqlBOU-f.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DyEScIwo.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-Cw-ah0Za.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Dj1JkBpf.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-OnAxrRIX.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BzExDGTZ.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-CpA3Rb3L.js`
- `ZaminexB/static/frontend/assets/CrmPages-Bqp1qnad.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-C_dDz8KX.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CAvVhRbl.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-8VorVRLE.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-Ceq839mG.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CrBlr6Pw.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BNYU2Ql3.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-D0JLacSj.js`
- `ZaminexB/static/frontend/assets/Input-DR8EkXjl.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-BByoVjVM.js`
- `ZaminexB/static/frontend/assets/KpiCard-BFQFc944.js`
- `ZaminexB/static/frontend/assets/LocationSelect-U7KUFXvs.js`
- `ZaminexB/static/frontend/assets/LoginPage-BtS2S1-p.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Bx49aguv.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-KSnKnyy9.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DztqMWm8.js`
- `ZaminexB/static/frontend/assets/PageHeader-BhJrdOaq.js`
- `ZaminexB/static/frontend/assets/Pagination-U53yfVFt.js`
- `ZaminexB/static/frontend/assets/PieChart-Dq7-GWvD.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DG6GC9Fw.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CkXA4-oX.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-B7Oy3bGD.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CJDCfeT0.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-TVXwwe5n.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-DiNG0_Fz.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-Wdw9Ba3Q.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-hLhW6WIN.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-_HhVr9Ei.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DWttRz1z.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-CzXADI7R.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DxDZNiyy.js`
- `ZaminexB/static/frontend/assets/RadarChart-BHPL-rRx.js`
- `ZaminexB/static/frontend/assets/SelectField-C7VwydUO.js`
- `ZaminexB/static/frontend/assets/SettingsPage-DQiRQyz-.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CO_R0CVB.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-LuPr7kDE.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DYQhRQRs.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CeFw5tGf.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-P_4q35Cd.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-I1Zo8ow-.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CFa6bl0r.js`
- `ZaminexB/static/frontend/assets/YAxis-BZKa-auA.js`
- `ZaminexB/static/frontend/assets/archive-DKGqxjYV.js`
- `ZaminexB/static/frontend/assets/arrow-left-BdBHpy9A.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-II6SD_xj.js`
- `ZaminexB/static/frontend/assets/building-78YLU8eZ.js`
- `ZaminexB/static/frontend/assets/chevron-up-UuzMBPbx.js`
- `ZaminexB/static/frontend/assets/circle-alert-BYBTRcTb.js`
- `ZaminexB/static/frontend/assets/clock-3-CP0T0imz.js`
- `ZaminexB/static/frontend/assets/clock-C5Hqsujb.js`
- `ZaminexB/static/frontend/assets/download-BvaVP5cD.js`
- `ZaminexB/static/frontend/assets/eye-CaHaaD5B.js`
- `ZaminexB/static/frontend/assets/funnel-bYVFr45q.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CrHgn7we.js`
- `ZaminexB/static/frontend/assets/history-BULwO3OD.js`
- `ZaminexB/static/frontend/assets/image-BzDzU_kB.js`
- `ZaminexB/static/frontend/assets/layers-CHL2hWiE.js`
- `ZaminexB/static/frontend/assets/leaflet-DE7UOxCt.js`
- `ZaminexB/static/frontend/assets/list-BEYhsI07.js`
- `ZaminexB/static/frontend/assets/loader-circle-bQJwLhhf.js`
- `ZaminexB/static/frontend/assets/mail-8fEyeTuD.js`
- `ZaminexB/static/frontend/assets/main-DLw7uL9V.js`
- `ZaminexB/static/frontend/assets/main-IvRJIuwB.css`
- `ZaminexB/static/frontend/assets/message-square-BdXoql0w.js`
- `ZaminexB/static/frontend/assets/pageQuery-7FEa2DsB.js`
- `ZaminexB/static/frontend/assets/pen-CjtJshnA.js`
- `ZaminexB/static/frontend/assets/phone-CuDbNeLY.js`
- `ZaminexB/static/frontend/assets/refresh-cw-BZ7_1A1Y.js`
- `ZaminexB/static/frontend/assets/ruler-Njvnw_Oa.js`
- `ZaminexB/static/frontend/assets/search-Cn76b0RP.js`
- `ZaminexB/static/frontend/assets/send-D3vLXMLF.js`
- `ZaminexB/static/frontend/assets/smartphone-BeRuMltw.js`
- `ZaminexB/static/frontend/assets/sparkles-BHiXU4FG.js`
- `ZaminexB/static/frontend/assets/tag-C6SJw974.js`
- `ZaminexB/static/frontend/assets/target-MpRonhrG.js`
- `ZaminexB/static/frontend/assets/trash-2-BnPo4dOS.js`
- `ZaminexB/static/frontend/assets/upload-YtEU-4FE.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-D-s35UZj.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-B4s9K0nP.js`
- `ZaminexB/static/frontend/assets/useRoles-B1xboyKp.js`
- `ZaminexB/static/frontend/assets/user-round-DZHJ5MvY.js`
- `ZaminexB/static/frontend/assets/x-D6B8RzUY.js`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-C_hMlCTN.js`
- `ZaminexB/static/frontend/assets/ActionMenu-7bKnVNhB.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-EC0Bujqk.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-DahoQ3qL.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-0aE_ZU1J.js`
- `ZaminexB/static/frontend/assets/App-BpSkwA9P.js`
- `ZaminexB/static/frontend/assets/AreaChart-CmHQ6WnA.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BwlCWXlP.js`
- `ZaminexB/static/frontend/assets/Badge-DprHl2pu.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CUFUKWfX.js`
- `ZaminexB/static/frontend/assets/CityCombobox-BdVpC6SS.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-DU4GMj7m.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-DjpWW7wQ.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DRtzQagE.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-6EnqEG_w.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-_tXbidM_.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Byz9g4C_.js`
- `ZaminexB/static/frontend/assets/CrmPages-lr3TiAKC.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-TIwPTRDI.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-B27VMrmI.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-jRo89L_S.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BB5_NY_n.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-DPMMtuyT.js`
- `ZaminexB/static/frontend/assets/EmptyChart-CThaFSlS.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CfVgxMAT.js`
- `ZaminexB/static/frontend/assets/Input-HUoS70Ac.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-ZXWkYD19.js`
- `ZaminexB/static/frontend/assets/KpiCard-CidQNVn6.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DrpbjUQF.js`
- `ZaminexB/static/frontend/assets/LoginPage-CF5xuyPX.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DD4_flIX.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-OSn2Tar0.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-sVtVSwFr.js`
- `ZaminexB/static/frontend/assets/PageHeader-CbySQmca.js`
- `ZaminexB/static/frontend/assets/Pagination-x0s3cIkX.js`
- `ZaminexB/static/frontend/assets/PieChart-DB0H9nkn.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DjdFGiou.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-Ch1hqxEY.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-qw5dnDwh.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-EEYSDF3J.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DG_x-4WY.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-D38LFQqF.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-Cf2td-ib.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BCnSlNNF.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-Hwl6Nz5j.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BaeBMVJp.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DI3fB6e4.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-CvI_8T0X.js`
- `ZaminexB/static/frontend/assets/RadarChart-xYR882V-.js`
- `ZaminexB/static/frontend/assets/SelectField-he_FOkwv.js`
- `ZaminexB/static/frontend/assets/SettingsPage-LQLc-uyF.js`
- `ZaminexB/static/frontend/assets/StatusBadge-BWu_V8BH.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BVx5R3Nn.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BLHUD_Qf.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-V7uT6IPU.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-DeSB4RfT.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Ds-VuMVS.js`
- `ZaminexB/static/frontend/assets/TicketsPage-C6gFtnn7.js`
- `ZaminexB/static/frontend/assets/YAxis-CztWMVCa.js`
- `ZaminexB/static/frontend/assets/archive-Bq212SO6.js`
- `ZaminexB/static/frontend/assets/arrow-left-Bo5VbywA.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-D8UeK-J3.js`
- `ZaminexB/static/frontend/assets/building-xETPldVh.js`
- `ZaminexB/static/frontend/assets/chevron-up-Bg7MtiD6.js`
- `ZaminexB/static/frontend/assets/circle-alert-BJYodOuX.js`
- `ZaminexB/static/frontend/assets/clock-3-C429BVej.js`
- `ZaminexB/static/frontend/assets/clock-BcllL4lF.js`
- `ZaminexB/static/frontend/assets/download-f3PuThyP.js`
- `ZaminexB/static/frontend/assets/eye-DX-mNFeI.js`
- `ZaminexB/static/frontend/assets/funnel-Cs8qcdcV.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CbnB7JqF.js`
- `ZaminexB/static/frontend/assets/history-DC5SLv-4.js`
- `ZaminexB/static/frontend/assets/image-VUqe_3KT.js`
- `ZaminexB/static/frontend/assets/layers-DCv3hCw0.js`
- `ZaminexB/static/frontend/assets/leaflet-BsSXAHkL.js`
- `ZaminexB/static/frontend/assets/list-BoFZjGu-.js`
- `ZaminexB/static/frontend/assets/loader-circle-Dtuw_JZB.js`
- `ZaminexB/static/frontend/assets/mail-CePzIACI.js`
- `ZaminexB/static/frontend/assets/main-CDGrSFEt.css`
- `ZaminexB/static/frontend/assets/main-CLz9UEW4.js`
- `ZaminexB/static/frontend/assets/message-square-D8VK4eOu.js`
- `ZaminexB/static/frontend/assets/pageQuery-N-xAGKk6.js`
- `ZaminexB/static/frontend/assets/pen-BY_lVa91.js`
- `ZaminexB/static/frontend/assets/phone-WU1UX0ih.js`
- `ZaminexB/static/frontend/assets/refresh-cw-De7ZOPCS.js`
- `ZaminexB/static/frontend/assets/ruler-DZ4-GR4k.js`
- `ZaminexB/static/frontend/assets/search-DteMPsuT.js`
- `ZaminexB/static/frontend/assets/send-BZx6iKl7.js`
- `ZaminexB/static/frontend/assets/smartphone-CPG4_eRf.js`
- `ZaminexB/static/frontend/assets/sparkles-DTOdn6tW.js`
- `ZaminexB/static/frontend/assets/tag-BJgrK9TQ.js`
- `ZaminexB/static/frontend/assets/target-B6padFdL.js`
- `ZaminexB/static/frontend/assets/trash-2-ZQhuTksL.js`
- `ZaminexB/static/frontend/assets/upload-tgRNfVOR.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-s4nnu_zs.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BMITvv3P.js`
- `ZaminexB/static/frontend/assets/useRoles-C_4Yy6Wm.js`
- `ZaminexB/static/frontend/assets/user-round-bCacUhsa.js`
- `ZaminexB/static/frontend/assets/x-BQH83ZK5.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
