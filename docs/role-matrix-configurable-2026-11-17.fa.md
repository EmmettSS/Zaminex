# اصلاح مجوزهای قابل تنظیم و اتصال صفحه‌ها — ۱۷ نوامبر ۲۰۲۶

## تصمیم‌های نهایی همین نوبت
کاربر خواست ضربدر ثابت از نقش‌های قابل ویرایش حذف شود؛سپس تب مستقل آرشیو را رد کرد و اتصال واقعی مجوزها به صفحه‌ها را خواست. این تصمیم بر سقف‌های ثابت و مسیر مستقل گزارش قبلی مقدم است؛سوابق قبلی پاک نشدند.

خانه‌های همه مجوزهای شناخته‌شده برای نقش‌های قابل ویرایش checkbox هستند. نقش سیستم قفل می‌ماند. grant/revoke هم درPATCH ماتریس و هم محاسبه مجوز مؤثر اعمال می‌شود؛پیش‌فرض‌ها و مجوز حساب‌های واقعی خودکار تغییر نکردند. مدیریت ماتریس نیازمندrole.manageاست؛این مجوز نیزقابل‌اعطاست،ولی نقش قفل‌شده قابل‌تغییرنیست.

تب،مسیر،نوع صفحه و ردیف راهنمای مستقل آرشیو حذف شدند. آرشیو فقط در «ورود و پیامک ← پیامک» است. عنوان مجوز «مشاهده آرشیو پیامک‌ها» با کدsms.archive؛دارنده این مجوز بدونsms.manage فقط آرشیو می‌بیند و هیچ درخواست دریافت کلید/تنظیمات نمی‌فرستد. دارنده مجوز فنی بدونsms.archive تب آرشیو را نمی‌بیند. حوزه رنج و داده باgrantسراسری نمی‌شود.

## اتصال‌هایی که واقعاً اصلاح شدند
| بخش | مجوز | صفحه/API |
|---|---|---|
| اطلاعات دفتر و سربرگ | company.edit | فضای کاری؛common/api/company-settings |
| نقش‌ها | role.manage | دسترسی‌ها؛accounts/role-permissions |
| رنج‌ها | scope.view/create/edit/delete | رنج‌ها؛accounts/ranges؛ساخت بدون مجوزفهرست هم فرم دارد |
| گردش کار | workflow.manage | crm-settings؛workflow-settings/current |
| اعلان و خودکارسازی | notification.manage | settings-notifications؛workflow-settings/notifications مستقل |
| فنی پیامک | sms.manage | ورود وپیامک/پیامک؛sms-settings/current وreveal-key |
| آرشیو | sms.archive | ورود وپیامک/پیامک؛sms-archive |
| روش وامنیت ورود | login.settings | ورود وپیامک؛accounts/login-options وcrm-entry-settings |
| وضعیت سرویس | system.status | ورود وپیامک؛پاسخ محدود بدونکلیدوقالب |
| مناطق/نوع ملک/ویژگی‌ها | basics.manage | لینک صفحه‌های اطلاعات پایه حتیخارج نقش پیش‌فرض |
| انواع معامله و قالب | dealtype.manage/contract_template.manage | لینک صفحه‌های مستقل متناسبgrant |

ایراد اصلی گزارش تازه کاربر تأیید شد: صفحه اعلان باnotification.manageبازمی‌شد ولیAPIمشترکworkflow.manageمی‌خواست. اکنون endpointاختصاصی باserializer/allowlist اعلان دارد؛مجوزاعلان نمی‌تواندdefault_assignment_due_daysوگردشکاررا تغییر دهد. نوشتن فیلد اعلان ازendpointقدیمی هم نیازمندnotification.manageاست. ثبتurlواقعیrouter نیزآزموده شد.

رویدادrefreshمجوز پسازPATCH بهApp وصل شد؛refreshدوره‌ای۲۰ثانیه وfocusقبلی حفظ شد. پسازلغو،بدنهصفحه غیرمجازmountنمی‌شود و تب ورود/پیامک به تب مجاز برمی‌گردد. بازبینی واصلاح این نوبت مربوط به اتصال‌های تنظیمات بالاست؛ادعای ممیزی همه عملیات تمامCRM نیست. قواعد مستقل عملیاتی و حوزه داده حفظ‌اند.

## بررسی واقعی و محدودیت
۲۰آزمون مستقل سرور موفق؛ازجمله grant/revokeپنج نقش،قفل سیستم،APIاعلان با مجوزمستقل،منع عبور ازصفحه اعلان بهگردشکار،مسیرrouter،وخطای مجوز فاقد رکوردDB. تستPATCHاعلان دراین اجراtransaction/ذخیره‌سازیmockشده دارد؛این نتیجه آزمونPostgreSQLنیست. ۱۰۵تست رابط در۸فایل موفق؛ازجمله۳۰خانهgrant/revoke،۷اتصال صفحه/API،۴مسیرخودAppRouter،لغو وورودآرشیوتنها. ASTمنبع‌هایPython موفق؛lint/buildموفق باهشدارchunk. آزمون‌هایDBتازه/تطبیق‌یافته،مرورگر،حساب واقعی وکلsuiteاجرا نشده‌اند. اجرایDBنوبتقبلخطایاتصالداشت؛دراین‌نوبت اتصال دوباره تأییدنشده است.

اگرمجوزشناخته‌شده درکاتالوگ هنوزرکوردDBنداشتهباشد،PATCHخطای فارسیmigrationمی‌دهد؛انتخاببی‌صداحذفنمی‌شود. migrationتازهساختهنشد؛accounts0039وcrm0044قبلیبازنویسییااجرانشدند. وضعیتواقعیDBحساب‌ها بررسی‌نشدهباقی‌مانده است. برایانتقال:منبع/buildهماهنگ،بررسی واعمالmigrationهایقبلیدرمقصد،اجرایDBتست‌هاوسپسreloadسرویس/workerلازم است. reload،commit،pushیااستقراراین‌نوبت انجامنشد. config/وابستگی‌تغییرنکرد. هیچفرایندتست/ساختیپسازتحویلفعالباقینمانده است.

## مسیر دقیق تغییرهای همین نوبت
- `ZaminexB/apps/accounts/permission_catalog.py` — عنوان روشن مجوز آرشیو و حذف تابع سقف ثابت بی‌مصرف؛پیش‌فرض‌ها حفظ.
- `ZaminexB/apps/accounts/permissions.py` — مجوز مؤثر از grant واقعی بدون سقف ثابت نقش.
- `ZaminexB/apps/accounts/views.py` — grant/revoke ماتریس،نمایش مجوز واقعی و خطا به‌جای نادیده‌گرفتن رکورد مجوز فاقدmigration.
- `ZaminexB/apps/accounts/crm_entry_views.py` — اتصال امنیت ورود به login.settings.
- `ZaminexB/apps/accounts/test_settings_role_policy.py` — آزمون مستقل۲۰تایی و آزمون دیتابیسی اضافه برای اتصال اعلان.
- `ZaminexB/apps/accounts/test_management_roles.py` — تطبیق انتظار تست‌های قدیمی با مجوز قابل اعطا؛DB اجرا نشده.
- `ZaminexB/apps/crm/views.py` — حذف محدودیت ثابت قرارداد مدیر داخلی باgrant؛endpoint مستقل اعلان و منع تغییر آن باworkflow.manageتنها.
- `ZaminexB/apps/crm/services/access.py` — scopeمالی/قرارداد مدیر داخلی مطابقgrant؛حوزه داده حفظ.
- `ZaminexB/apps/crm/serializers.py` — serializerمحدود اعلان با همان اعتبارسنجی قبلی.
- `ZaminexB/apps/crm/tests/test_system_notification_settings.py` — اتصال آزمون تنظیمات اعلان بهendpointمستقل؛DB اجرا نشده.
- `ZaminexF/src/shared/lib/permissions.tsx` — حذف قفل ثابت،مسیرهای مرتبط باgrant،آرشیو زیر ورود/پیامک،ایجادرنج بدون مشاهده.
- `ZaminexF/src/shared/lib/navigation.ts` — حذف تب مستقل آرشیو؛لینک اطلاعات پایه برایgrantخارج نقش پیش‌فرض.
- `ZaminexF/src/shared/lib/types.ts` — حذف نوع صفحه مستقل آرشیو.
- `ZaminexF/src/shared/lib/appRouting.ts` — حذف مسیر مستقل آرشیو.
- `ZaminexF/src/app/App.tsx` — حذفrouteمستقل آرشیو وrefreshمجوز پسازPATCH.
- `ZaminexF/src/features/settings/pages/SettingsPage.tsx` — checkboxهمه نقش‌های قابل ویرایش؛بدنه/tab/APIمطابقgrant؛گاردلغو؛رنج ایجادبدونفهرست.
- `ZaminexF/src/features/settings/components/SmsSettings.tsx` — آرشیوتنها یا تنظیمات فنی با مجوزهای مستقل در همان بخش.
- `ZaminexF/src/features/settings/components/SystemNotificationsSettings.tsx` — اتصال اعلان بهAPIاختصاصی باnotification.manage.
- `ZaminexF/src/features/settings/settingsRolePolicy.runtime.test.tsx` — تست۳۰خانهgrant/revoke،۷اتصال صفحه/API،۴مسیرAppRouter،لغو وbase-data.
- `ZaminexF/src/features/settings/settingsTabs.runtime.test.tsx` — انتظار حذف تب مستقل آرشیو.
- `ZaminexF/src/features/guide/guideContent.ts` — حذف ردیف صفحه مستقل آرشیو.

اسناد: این گزارش `docs/role-matrix-configurable-2026-11-17.fa.md` ساخته؛`docs/WORK-STATUS.fa.md`و`docs/DEVELOPER-HANDOFF.fa.md`افزایشی به‌روز و`docs/settings-role-policy-implementation-2026-11-17.fa.md`برای ارجاع تصمیم اصلاح‌شده ویرایش شدند. فایل منبعی حذف نشد؛مسیر مستقل ازفایل‌های موجود حذف شد.

ساخت در`ZaminexB/static/frontend/`بازسازی شد؛فهرست دقیق فایل‌های جدید/ویرایش/حذف وSHA256درbuild-files.jsonوbuild-changes.json. شواهدهمین‌نوبت در`docs/data/role-matrix-configurable-2026-11-17/`؛changed-source-files.jsonفهرستمنبع‌ها وevidence-files.jsonفهرستتمام‌شواهد است. buildتماممنبعجاریراشامل است؛تغییرهایقبلی/هم‌زمانبه‌این‌درخواستنسبت‌داده‌نشدند.
