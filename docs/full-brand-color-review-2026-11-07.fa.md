# بررسی سراسری هماهنگی رنگ — ۷ نوامبر ۲۰۲۶

درخواست کاربر: ناهماهنگی‌های رنگ باقی‌مانده، شامل نقطه فعال منو و نشان منتشرشده فایل، بررسی و اصلاح شوند.

اسکن سورس TS/TSX برای رنگ‌های خانواده سبز، آبی و بنفش، سپس بررسی کاربرد انجام شد؛ در پایان CSS و رنگ‌های hex نیز فهرست شدند. این بررسی ایستا است؛ مرورگر اجرا نشد.

## اصلاحات

- نقطه صفحه فعال، تب‌های قدیمی، حلقه انتخاب، ورودی و لینک تعاملی به primary/ring وصل شدند.
- وضعیت فعال/منتشرشده فایل در فهرست و جزئیات و اکسپلور از رنگ برند استفاده می‌کند؛ بایگانی و واگذارشده در فهرست/جزئیات از رنگ خنثی استفاده می‌کنند.
- انتخاب محله و نوع ملک و کارت مقایسه به توکن‌های برند وصل شد.
- رنگ بنفش مستقل ابزار تطبیق، هوش مصنوعی و اجزای انتخاب نوع/ویژگی از توکن برند گرفته می‌شود.
- آیکون شاخص‌ها، نقشه‌های کوچک، شدت نمودار تعامل و جایگزین تصویری بعضی کارت‌ها هماهنگ شدند.
- هیچ پالت تنظیمات، داده کسب‌وکار، دسترسی یا رفتار ذخیره تغییر نکرد.

## مرز رنگ برند و وضعیت

قرمز خطا، کهربایی هشدار، سبز موفقیت واقعی/کار تکمیل‌شده، دسته‌بندی رویداد و نقشه حفظ شدند. این یادداشت تصمیم قبلی حفظ نقطه سبز صفحه جاری را اصلاح می‌کند: با درخواست تازه، نقطه نیز باید رنگ برند داشته باشد. صفحه‌های عمومی هنوز بخش‌هایی با هویت مستقل دارند؛ تغییر کلی آن‌ها در دامنه تأیید بصری این نوبت نبود، هرچند رنگ hover/focus تعدادی از آن‌ها به توکن منتقل شد. همه رنگ‌های ثابت به‌طور کورکورانه جایگزین نشده‌اند.

فهرست مرجع‌های باقی‌مانده با مسیر و شماره خط در [فهرست رنگ‌ها](full-brand-color-inventory-2026-11-07.txt) است؛ برچسب دسته‌بندی جایگزین بررسی مرورگری یا اثبات بی‌ایرادبودن تک‌تک وضعیت‌ها نیست.

## فایل‌های سورس و دلیل

- `ZaminexF/src/shared/components/ui/DealTypeListCombobox.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/shared/components/ui/PropertyMapPicker.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/shared/components/ui/CategoryCombobox.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/shared/components/ui/PropertyDistributionMap.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/shared/components/ui/AIDescription.tsx`: حذف برند بنفش مستقل از ظاهر ابزار و حفظ رنگ‌های نتیجه معنایی.
- `ZaminexF/src/shared/components/ui/AttributeCombobox.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/shared/components/ui/PropertyMarkerPopup.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/auth/Sidebar.tsx`: نقطه فعال منو از سبز ثابت به رنگ برند.
- `ZaminexF/src/features/auth/LoginPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/dashboard/AdminDashboard.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/properties/components/PropertyLocationMap.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/properties/pages/PropertyReportsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/activity/pages/NotificationsRecordsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/propertyFiles/components/MatchAssistantDrawer.tsx`: حذف برند بنفش مستقل از ظاهر ابزار و حفظ رنگ‌های نتیجه معنایی.
- `ZaminexF/src/features/propertyFiles/pages/PropertyFilesPage.tsx`: رنگ وضعیت عمومی فایل و تأکیدها متناسب با پالت.
- `ZaminexF/src/features/propertyFiles/pages/PublicPropertyFileDetailPage.tsx`: رنگ وضعیت عمومی فایل و تأکیدها متناسب با پالت.
- `ZaminexF/src/features/propertyFiles/pages/PropertyFileDetailPage.tsx`: رنگ وضعیت عمومی فایل و تأکیدها متناسب با پالت.
- `ZaminexF/src/features/propertyFiles/pages/PublicPropertyFilesPage.tsx`: رنگ وضعیت عمومی فایل و تأکیدها متناسب با پالت.
- `ZaminexF/src/features/attributes/pages/AttributesPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/components/IntroductionsComparison.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/components/NeedsEditor.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/pages/ReportsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/pages/PipelinesPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/pages/FinancePage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/pages/DealsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/pages/ViewingsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/pages/ContactsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/crm/pages/ContractsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/districts/pages/DistrictsPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/consultants/components/PropertyLocationsMap.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/propertyFiles/components/PropertyFileExplorer.tsx`: رنگ وضعیت عمومی فایل و تأکیدها متناسب با پالت.
- `ZaminexF/src/shared/components/ui/PropertyCombobox.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/shared/components/ui/MultiPropertyCombobox.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/properties/PropertiesPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.
- `ZaminexF/src/features/properties/pages/MyPropertiesPage.tsx`: هماهنگی رنگ تعامل/تأکید با توکن‌های پالت؛ بدون تغییر منطق کسب‌وکار.

آزمون جدید: `ZaminexF/src/shared/lib/brandConsistency.test.ts`؛ محافظت از منو، وضعیت فعال فایل، اجزای انتخاب، ابزار تطبیق و تب‌ها در برابر بازگشت رنگ ثابت.

## بررسی اجراشده

۸۲ آزمون در ۷ فایل brandConsistency، brandControls، appTheme، themePalette، Sidebar، multiSelection.runtime و propertyFilesExplore.runtime موفق؛ lint و build موفق. ساخت فرانت کامل از سورس جاری است و تفاوت خروجی نسبت به ابتدای نوبت در [فهرست ساخت](full-brand-color-build-files-2026-11-07.txt) آمده است. بررسی‌های عمومی themeSurfaces که نوبت قبل ۴ مورد ناموفق داشت در این نوبت تکرار نشدند و رفع آن‌ها ادعا نمی‌شود. تست بک‌اند، کل suite و تأیید بصری همه صفحه‌ها انجام نشد.

DB، migration، وابستگی و تنظیم محیط تغییر نکردند؛ commit/push/restart/استقرار خارجی انجام نشد. انتقال شامل سورس و خروجی کامل هم‌نسخه همراه manifest است. تغییرات پیشین مخزن به این نوبت نسبت داده نمی‌شوند.
