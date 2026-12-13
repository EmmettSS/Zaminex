# پشیمانی متقاضی، لغو/تغییر زمان بازدید و موضوع پیگیری — ۳ نوامبر ۲۰۲۶

## خواسته و رفتار قبل/بعد

کاربر خواست در پیگیریِ روی معرفی، موضوع دستی حذف و «پیگیری معرفی فایل …» خودکار شود. سپس گفت معرفیِ بدون علاقه نباید دکمه پیگیری داشته باشد؛ روشن کرد ابتدا علاقه‌مند بوده و بعد پشیمان شده و بازدیدِ انجام‌نشده باید لغو شود. در ادامه لغو و تغییر زمان بازدید از بخش بازدیدها را خواست.

موضوع پیگیریِ معرفی اکنون خواندنی و بر اساس نام همان عرضه است؛ در عنوان واقعی پیگیری ذخیره می‌شود، صرفاً نوشته نمایشی نیست. IntroductionActions در POST فیلد introductionId را نیز می‌فرستد. FollowUpWriteSerializer این زمینه اختیاری را می‌پذیرد و create_follow_up دسترسی به درخواست، ارتباط همان درخواست/معرفی و بازبودن معرفی را در سرور بررسی می‌کند؛ عنوان ارسالی را از خود فایل دوباره می‌سازد. پس از رد فایل، پیگیری تازه از آن معرفی هم در UI پنهان و هم در API با زمینه معرفی رد می‌شود. پیگیری عمومی درخواست برای پیدا کردن فایل دیگر حفظ است. مدل پیگیری فعلاً FK معرفی ندارد؛ introductionId زمینه اعتبارسنجی فرمان است، نه ستون ساختگی یا ادعای ارتباط ذخیره‌شده. شناسه معرفی و عنوان در یادداشت و inquiryId واقعی همچنان ذخیره می‌شوند. پیگیری‌های قدیمی عمومی خودسرانه لغو یا حذف نشدند.

Viewing پیش‌تر فقط PENDING/INTERESTED/NOT_INTERESTED داشت و لغو واقعی قابل ثبت نبود. اکنون CANCELLED، cancelled_at، cancellation_reason و reschedule_history دارد. لغو با «انجام‌شدن بازدید» یکی نیست؛ completed_at برای لغو null می‌ماند. یک بازدید انجام‌شده با نتیجه حفظ می‌شود و لغو/تغییر زمان نمی‌پذیرد. بازدید لغوشده نتیجه تازه و تغییر زمان نمی‌پذیرد؛ رکورد حذف نمی‌شود.

اگر علاقه متقاضی از INTERESTED به NOT_INTERESTED تغییر کند و دلیل ثبت شود، همان معرفی CLOSED می‌شود و تمام بازدیدهای بی‌نتیجه همان معرفی، حتی تکرارهای قدیمی، لغو می‌شوند. کارِ مرتبط فقط اگر PENDING/IN_PROGRESS باشد CANCELLED و completed_at آن خالی می‌شود. بازدید و کار واقعاً انجام‌شده، معرفی‌های دیگر و فایل‌های دیگر تغییر نمی‌کنند. ثبت نتیجه «مورد پسند نیست» بعد از بازدید نیز معرفی را می‌بندد؛ خود بازدید انجام‌شده و نتیجه‌اش حفظ و فقط بازدیدهای بازِ دیگر همان معرفی لغو می‌شوند.

دو فرمان واقعی cancel و reschedule زیر /crm/api/viewings/{id}/ افزوده شد. هر دو دامنه مشاهده قبلی، viewing.manage، مسئول/مشارکت‌کننده یا مدیر همان رنج، نسخه و idempotency را رعایت می‌کنند. سرویس‌ها تراکنشی‌اند؛ ترتیب قفل Inquiry، Introduction، Viewing و سپس Task است تا با لغو ناشی از بازخورد و ثبت بازدید هم‌زمان تعارض نداشته باشند. قفل Viewing فقط روی self است؛ join اختیاری وظیفه نباید FOR UPDATE روی سمت nullable بگیرد. خطای PostgreSQL این مورد در آزمون دیده و علت اصلاح شد.

reschedule همان شناسه بازدید و همان وظیفه را حفظ می‌کند؛ زمان قبلی/جدید، دلیل، عامل و زمان اقدام در reschedule_history می‌مانند. زمان جدید باید آینده باشد. موعد وظیفه باز، روز تهرانِ زمان جدید است؛ آزمون مرز ۲۲:۳۰ UTC اختلاف روز تهران را پوشش می‌دهد. تنظیم UTC سرور تغییر نکرد. cancel زمان/دلیل خودش را ثبت و وظیفه باز را لغو می‌کند. سابقه مرحله برای اقدام‌ها از مرحله واقعی قبل/بعد مشتق می‌شود، نه فرض همیشگیِ بازدید→معرفی در حضور فایل‌های دیگر.

ViewingActions مشترک در تب بازدیدِ جزئیات درخواست، مرحله بازدید ویزارد، تقویم بازدیدها و فهرست بازدیدهای صفحه معرفی استفاده می‌شود. تغییر زمان و لغو در AccessibleModal هستند؛ ذخیره ناموفق فرم را حفظ می‌کند، ذخیره موفق همان داده را تازه می‌کند. برای لغوشده/انجام‌شده فرمان تازه نمایش داده نمی‌شود. وضعیت لغو فارسی است؛ برنامه روز/هفته فعال و شاخص بازدیدهای نزدیک، لغوشده را بازدید پیش‌رو حساب نمی‌کنند. نمایش روز انتخابی/جزئیات، سابقه لغو را نگه می‌دارد. قاعده یک بازدید برای زوج درخواست/عرضه از نوبت قبل حذف نشده و رکورد دوم ساخته نمی‌شود.

## مهاجرت و اصلاح محدود دادهٔ محیط فعلی

`crm.0015_viewing_cancellation_and_reschedule` فقط سه فیلد اضافه و choices نتیجه را گسترش می‌دهد. برنامه migrate --plan فقط همین migration را نشان داد و همین 0015 در محیط محلی با موفقیت اعمال شد. makemigrations --check --dry-run تغییر ثبت‌نشده دیگری پیدا نکرد. وابستگی یا تنظیم تازه نداریم. مقصد باید migration را پیش از سرویس‌دهی کد جدید اعمال کند.

خواندن فقط‌خواندنی برای **همان پرونده گزارش‌شده I-44AD7E8F** سه Viewing با شناسه‌های **۲، ۳ و ۴** پیدا کرد: معرفی مربوط CLOSED و NOT_INTERESTED بود، اما نتیجه بازدید PENDING و completed_at خالی مانده بود. فقط همین سه مورد با قفل درخواست/معرفی/بازدید و helper سرویس، به CANCELLED اصلاح شدند؛ کارهای باز مرتبط ۴۷، ۴۸ و ۴۹ نیز طبق قاعده سرویس لغو شدند. زمان و دلیل لغو و سابقه اصلاح با عامل سیستمی (changed_by=null؛ به انسان دیگری نسبت داده نشده) ثبت شد. رکوردها، متن دلیل قبلی، تاریخ برنامه قبلی و اطلاعات ملک/مبالغ/قرارداد حذف یا بازنویسی نشدند. این یک اصلاح داده محلی محدود است، نه migration پاک‌سازی عمومی؛ شناسه‌ها نباید در مقصد بدون تطبیق شواهد تکرار شوند. قبل از اصلاح، شرط‌های بسته‌بودن، عدم علاقه و نبود نتیجه برای هر رکورد دوباره بررسی شدند.

## مسیر دقیق فایل‌های ساخته/ویرایش‌شده همین نوبت

- `ZaminexB/apps/crm/models.py`: حالت لغو، زمان/دلیل لغو و تاریخچه تعویق بازدید.
- `ZaminexB/apps/crm/migrations/0015_viewing_cancellation_and_reschedule.py`: مهاجرت افزایشی همین فیلدها/choices.
- `ZaminexB/apps/crm/serializers.py`: خروجی خواندنی فیلدهای چرخه بازدید؛ درخواست نمی‌تواند تاریخچه/لغو را مستقیم جعل کند.
- `ZaminexB/apps/crm/views.py`: endpointهای cancel/reschedule با مجوز، تبدیل خطا، نسخه و idempotency موجود.
- `ZaminexB/apps/crm/services/inquiry_workflow.py`: لغو دستی/خودکار، تغییر زمان همان رکورد/وظیفه، قفل مشترک، حفظ بازدید انجام‌شده، جلوگیری از نتیجه روی لغوشده و مرحله واقعی.
- `ZaminexB/apps/crm/services/followup_workflow.py`: تراکنش و اعتبارسنجی زمینه معرفی، رد پیگیری معرفی بسته و تولید عنوان واقعی در سرور.
- `ZaminexB/apps/followups/serializers.py`: introductionId اختیاریِ write-only برای زمینه فرمان؛ پیگیری عمومی سازگار است.
- `ZaminexB/apps/crm/services/pipeline_board.py`: حذف بازدید لغوشده از شاخص آینده نزدیک؛ سایر تغییرات قبلی فایل متعلق به این نوبت نیستند.
- `ZaminexB/apps/crm/tests/test_inquiry_workflow.py`: پشیمانی بعد از علاقه، لغو وظیفه، رد نتیجه لغوشده، منع پیگیری بسته، حفظ نتیجه انجام‌شده، تغییر زمان همان رکورد و موعد تهران، لغو دستی و کنترل دسترسی مالی، عنوان خودکار سرور.
- `ZaminexF/src/features/crm/components/IntroductionActions.tsx`: موضوع خودکار خواندنی، ارسال زمینه introductionId و حذف پیگیری برای معرفی بسته/بدون علاقه.
- `ZaminexF/src/features/crm/components/ViewingActions.tsx`: فایل تازه؛ مالک مشترک مودال لغو/تغییر زمان با نسخه/خطا/مجوز.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: اقدام‌های مشترک در تب بازدید و برچسب لغوشده.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: همان اقدام‌ها و منع ثبت نتیجه روی لغوشده در ویزارد.
- `ZaminexF/src/features/crm/pages/ViewingsPage.tsx`: اقدام مشترک در تقویم، وضعیت فارسی لغو، حذف لغوشده از برنامه فعال روز/هفته.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: نمایش فارسی وضعیت و همان اقدام‌ها کنار بازدید معرفی.
- `ZaminexF/src/features/crm/inquiryIntroductionFlow.runtime.test.tsx`: انتظار موضوع خودکار به‌جای ورودی دستی، عنوان/شناسه واقعی در POST و فهرست پیگیری.
- `ZaminexF/src/features/crm/viewingActions.runtime.test.tsx`: فایل تازه؛ مودال تغییر زمان، cancel endpoint، نبود اقدام برای لغوشده/انجام‌شده و حذف پیگیری معرفی ردشده.
- `DESIGN.md`: قرارداد تصمیم‌های فوق.
- `docs/viewing-lifecycle-followup-2026-11-03.fa.md`: همین گزارش و تمام دارایی‌های ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود واحد تحویل برنامه‌نویس.

تغییرات قبلی مخزن به این نوبت نسبت داده نمی‌شوند. سابقه قبلی سند تحویل و گزارش‌ها پاک نشده؛ این یادداشت تصمیم‌های تازه را تکمیل می‌کند. مرورگر طبق دستور کاربر اجرا نشده و تأیید دیداری ادعا نمی‌شود. commit، push و استقرار خارجی انجام نشده‌اند. نتیجه نهایی بررسی و خروجی دقیق ساخت در ادامه ثبت می‌شوند.


## بررسی نهایی و نتیجه واقعی

- ۴۳ آزمون بک‌اند در test_inquiry_workflow و apps.followups.tests روی پایگاه مستقل موفق؛ سپس ۲۲ آزمون مرتبط معرفی/بازدید و test_phase4_insights با مرز روز تهران موفق؛ پس از تکمیل تاریخچه مرحله و آزمون منع مالی، هر ۹ آزمون IntroductionAndViewingTests دوباره موفق شدند.
- مجموعه کامل فرانت ۵۷۵ آزمون در ۶۹ فایل موفق؛ پس از تکمیل نمایش اقدام مشترک در معرفی مستقل، ۱۲ آزمون مرتبط در دو فایل موفق بودند. کل مجموعه بعد از این تغییر کوچک دوباره اجرا نشد.
- lint/build نهایی، diff-check، manage.py check محیط اصلی پس از build و makemigrations --check --dry-run موفق بودند. فقط migration همین نوبت در محیط محلی اعمال شد.
- وضعیت سه بازدید اصلاح‌شده دوباره از دیتابیس خوانده شد: هر سه CANCELLED و completed_at خالی هستند؛ وضعیت کارهای مربوط در ادامه تحویل ثبت است.
- اجرای اولیه بک‌اند به دلیل قفل FOR UPDATE روی join اختیاری وظیفه شکست داشت؛ با of=(self,) در query همان ردیف اصلاح و آزمون‌ها تکرار شدند. خطا یا آزمون حذف/skip نشد. هشدار locale/pg_trgm در پایگاه مستقل آزمون وجود داشت؛ تنظیم دیتابیس اصلی تغییر نکرد.
- مرورگر، موبایل و کل بک‌اند خارج گروه‌های نام‌برده اجرا نشدند؛ تأیید دیداری ادعا نمی‌شود. داده‌های دیگر و پیگیری‌های عمومی قدیمی تغییر نکردند. commit/push/deploy خارجی انجام نشد.

## دارایی‌های خروجی ساخت از ابتدای همین نوبت

فایل‌های زیر خروجی Vite هستند و manifest و importهای وابسته با هش‌های تازه هماهنگ شدند. build کل سورس فعلی از جمله کارهای از قبل موجود را بسته‌بندی می‌کند؛ آن کارها به این نوبت نسبت داده نمی‌شوند.

### ساخته‌شده

- `ZaminexB/static/frontend/assets/AIDescription-CwB6U7tZ.js`
- `ZaminexB/static/frontend/assets/ActionMenu-hOLxdEKa.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DSrqS6RA.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CPAk-p0l.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-CE9WEBN0.js`
- `ZaminexB/static/frontend/assets/App-Ds7MEiuI.js`
- `ZaminexB/static/frontend/assets/AreaChart-BB1xXnu1.js`
- `ZaminexB/static/frontend/assets/AttributesPage-_TlP6w-R.js`
- `ZaminexB/static/frontend/assets/Badge-C5J7JhTx.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DC87E3k5.js`
- `ZaminexB/static/frontend/assets/CityCombobox-DtHMFZZ7.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-afkuVsiG.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-dW-OHK2Q.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Cl7nCT0n.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-Ca2hgLNS.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DI-C8zUC.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-Dq88gCE8.js`
- `ZaminexB/static/frontend/assets/CrmPages-BtdpZy-P.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-Cw7LXszk.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DHfnS3FX.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-DW9wuuMb.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DlizhbBH.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-B2DN_R6B.js`
- `ZaminexB/static/frontend/assets/EmptyChart-BRMLJR3L.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BgCU7-sI.js`
- `ZaminexB/static/frontend/assets/Input-DjQPoiSX.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CDNBYLHm.js`
- `ZaminexB/static/frontend/assets/KpiCard-DXqSgWll.js`
- `ZaminexB/static/frontend/assets/LocationSelect-IejhiSzf.js`
- `ZaminexB/static/frontend/assets/LoginPage-5VVg0-pN.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DCquUKRO.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BeYw4AKb.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CdhWNsxI.js`
- `ZaminexB/static/frontend/assets/PageHeader-BIZVMFK4.js`
- `ZaminexB/static/frontend/assets/Pagination-CG2mqrg8.js`
- `ZaminexB/static/frontend/assets/PieChart-39QvhWfn.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DwSLFwgg.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-BZYScmW8.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-CeoeRqfp.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-YItOU61k.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DUqL4zD5.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-BtlXV051.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-CbrVS4XV.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CMKNvJpd.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CzVKKW4x.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-DQHSwIrl.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BVyULffu.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-BjakB0tH.js`
- `ZaminexB/static/frontend/assets/RadarChart-sLjRYadd.js`
- `ZaminexB/static/frontend/assets/SelectField-D9Ipmx_f.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BWgCgxsM.js`
- `ZaminexB/static/frontend/assets/StatusBadge-M0csQsic.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-4n-DuQwi.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BBMKeoXZ.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-zrEoQJj6.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BuwqXp2z.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-C6jSSuUt.js`
- `ZaminexB/static/frontend/assets/TicketsPage-b8y3Fmlk.js`
- `ZaminexB/static/frontend/assets/YAxis-DUtTuu51.js`
- `ZaminexB/static/frontend/assets/archive-BhbE3q3A.js`
- `ZaminexB/static/frontend/assets/arrow-left-DXmPai-B.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-TLKRbeug.js`
- `ZaminexB/static/frontend/assets/building-BCfwHjbj.js`
- `ZaminexB/static/frontend/assets/chevron-up-aRKYT4m-.js`
- `ZaminexB/static/frontend/assets/circle-alert-ChLzAGoG.js`
- `ZaminexB/static/frontend/assets/clock-3-D5ceywC4.js`
- `ZaminexB/static/frontend/assets/clock-zMonFuNU.js`
- `ZaminexB/static/frontend/assets/download-Cqms6_yf.js`
- `ZaminexB/static/frontend/assets/eye-0FoFaE5Q.js`
- `ZaminexB/static/frontend/assets/funnel-Bh7antaY.js`
- `ZaminexB/static/frontend/assets/grip-vertical-DCm1Y139.js`
- `ZaminexB/static/frontend/assets/history-DN1qUDS1.js`
- `ZaminexB/static/frontend/assets/image-BqMkmVV6.js`
- `ZaminexB/static/frontend/assets/layers-DhLc5Xfm.js`
- `ZaminexB/static/frontend/assets/leaflet-eje10ZAS.js`
- `ZaminexB/static/frontend/assets/list-DsexqawP.js`
- `ZaminexB/static/frontend/assets/loader-circle-CSjn9xbl.js`
- `ZaminexB/static/frontend/assets/mail-DU0TFZ8h.js`
- `ZaminexB/static/frontend/assets/main-xqMUaveJ.js`
- `ZaminexB/static/frontend/assets/message-square-DeJgdDAb.js`
- `ZaminexB/static/frontend/assets/pageQuery-CRfoUcQ4.js`
- `ZaminexB/static/frontend/assets/pen-B0IgUtM2.js`
- `ZaminexB/static/frontend/assets/phone-Ds5uo3rH.js`
- `ZaminexB/static/frontend/assets/refresh-cw-tbVhkRjP.js`
- `ZaminexB/static/frontend/assets/ruler-_l8jQLkL.js`
- `ZaminexB/static/frontend/assets/search-D1uW5rAF.js`
- `ZaminexB/static/frontend/assets/send-BZvpTQo_.js`
- `ZaminexB/static/frontend/assets/smartphone-C97LnelF.js`
- `ZaminexB/static/frontend/assets/sparkles-Bukh1LhG.js`
- `ZaminexB/static/frontend/assets/tag-DqZjuZ9O.js`
- `ZaminexB/static/frontend/assets/target-BGoATRIt.js`
- `ZaminexB/static/frontend/assets/trash-2-DY8L6xOm.js`
- `ZaminexB/static/frontend/assets/upload-rNWMowwv.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-DRo2JETh.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DvGe31Gk.js`
- `ZaminexB/static/frontend/assets/useRoles-BR9LG3-3.js`
- `ZaminexB/static/frontend/assets/user-round-BedusFoZ.js`
- `ZaminexB/static/frontend/assets/x-DcwhRUHq.js`

### حذف‌شده

- `ZaminexB/static/frontend/assets/AIDescription-57JJHIsL.js`
- `ZaminexB/static/frontend/assets/ActionMenu-Bq6JRgQL.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DmaSXs6P.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BMSuXTdM.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-B7s_LFpm.js`
- `ZaminexB/static/frontend/assets/App-FGSQPuDg.js`
- `ZaminexB/static/frontend/assets/AreaChart-DJVFrPy5.js`
- `ZaminexB/static/frontend/assets/AttributesPage-DJNwXkWE.js`
- `ZaminexB/static/frontend/assets/Badge-DHyr8ECq.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-CMJUaS3e.js`
- `ZaminexB/static/frontend/assets/CityCombobox-HKqkVtr2.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BcDp8Kkk.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-oza17-eJ.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-Bsam_zBE.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-pPNZTPq4.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-tOADu9O5.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BwK6zkvw.js`
- `ZaminexB/static/frontend/assets/CrmPages-B0Mxcx_R.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-I36bcZXx.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-CM3geWgy.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BXSQMU8k.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-CN18DXwf.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-oNzZ-0SW.js`
- `ZaminexB/static/frontend/assets/EmptyChart-94yOcp3f.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage--mqPHJs7.js`
- `ZaminexB/static/frontend/assets/Input-kNIsloo0.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CAerNXsG.js`
- `ZaminexB/static/frontend/assets/KpiCard-BPnr9c7h.js`
- `ZaminexB/static/frontend/assets/LocationSelect-DIXABidp.js`
- `ZaminexB/static/frontend/assets/LoginPage-Cp6kBNFY.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CTQJx-6a.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-Dl2R4ore.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CYB6Bl_E.js`
- `ZaminexB/static/frontend/assets/PageHeader-IKKr1AS3.js`
- `ZaminexB/static/frontend/assets/Pagination-C2KrYtcO.js`
- `ZaminexB/static/frontend/assets/PieChart-8QgUBYmt.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-1gzCwHTD.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DDfxfEqZ.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-QJQA_EWF.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CLqHIKaa.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-IAofeo0j.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-BQBMplqW.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-7N0g9fMV.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DMFasj27.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-CXjxSj_T.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-Cus3Zu_H.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-yqDtqziT.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-24ho0nLE.js`
- `ZaminexB/static/frontend/assets/RadarChart-EHMNILoV.js`
- `ZaminexB/static/frontend/assets/SelectField-BvwkUTIm.js`
- `ZaminexB/static/frontend/assets/SettingsPage-BBO0FRkn.js`
- `ZaminexB/static/frontend/assets/StatusBadge-FRZ4t5Hr.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-Bw_W34E1.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-UzsWpooz.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-ph6TJT06.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BJr18UiH.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CAOG-L2Q.js`
- `ZaminexB/static/frontend/assets/TicketsPage-Bqxr1ABi.js`
- `ZaminexB/static/frontend/assets/YAxis-BTZXkVGw.js`
- `ZaminexB/static/frontend/assets/archive-CqfzfX7v.js`
- `ZaminexB/static/frontend/assets/arrow-left-D7vaW77C.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-D7DcERLC.js`
- `ZaminexB/static/frontend/assets/building-Ca1AFVxg.js`
- `ZaminexB/static/frontend/assets/chevron-up-Cij19ftO.js`
- `ZaminexB/static/frontend/assets/circle-alert-DF_y68_z.js`
- `ZaminexB/static/frontend/assets/clock-3-CvBDkQ4C.js`
- `ZaminexB/static/frontend/assets/clock-sB9i5ElR.js`
- `ZaminexB/static/frontend/assets/download-CnBm9tX2.js`
- `ZaminexB/static/frontend/assets/eye-B3yAUXUz.js`
- `ZaminexB/static/frontend/assets/funnel-Bi3Jnj9w.js`
- `ZaminexB/static/frontend/assets/grip-vertical-C32uDFXR.js`
- `ZaminexB/static/frontend/assets/history-CKY8JU6N.js`
- `ZaminexB/static/frontend/assets/image-DJt5YEPU.js`
- `ZaminexB/static/frontend/assets/layers-BgfOw11K.js`
- `ZaminexB/static/frontend/assets/leaflet-DErbf79z.js`
- `ZaminexB/static/frontend/assets/list-DJopD5zL.js`
- `ZaminexB/static/frontend/assets/loader-circle-DXAzkFt4.js`
- `ZaminexB/static/frontend/assets/mail-DYXi4str.js`
- `ZaminexB/static/frontend/assets/main-CC5v1DKA.js`
- `ZaminexB/static/frontend/assets/message-square-_xoYeX7U.js`
- `ZaminexB/static/frontend/assets/pageQuery-DSRgTa6y.js`
- `ZaminexB/static/frontend/assets/pen-B6f7KCnq.js`
- `ZaminexB/static/frontend/assets/phone-p1lunDBZ.js`
- `ZaminexB/static/frontend/assets/refresh-cw-CEB8o6K0.js`
- `ZaminexB/static/frontend/assets/ruler-CZfjU-E3.js`
- `ZaminexB/static/frontend/assets/search-D-Dvl_Ig.js`
- `ZaminexB/static/frontend/assets/send-CpXgEceX.js`
- `ZaminexB/static/frontend/assets/smartphone-Dlp2mt6N.js`
- `ZaminexB/static/frontend/assets/sparkles-BTnyVU-O.js`
- `ZaminexB/static/frontend/assets/tag-CU7ZNBjs.js`
- `ZaminexB/static/frontend/assets/target-Bl8rVOHR.js`
- `ZaminexB/static/frontend/assets/trash-2-0j45D9eM.js`
- `ZaminexB/static/frontend/assets/upload-DV1P2EpN.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-Cu4M9UCb.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BV7aTJPj.js`
- `ZaminexB/static/frontend/assets/useRoles-jmI3QSGC.js`
- `ZaminexB/static/frontend/assets/user-round-DuQ3uGmm.js`
- `ZaminexB/static/frontend/assets/x-CQHDp8Cp.js`

### ویرایش‌شده

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`
