# اجرای ویرایش فرم براساس استفادهٔ نسخه

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans task-by-task.

**Goal:** نسخه بدون مصرف مستقیم ویرایش شود؛ نسخه مصرف‌شده اقدام صریح ساخت نسخه جدید داشته باشد، با یک ذخیره نهایی و بدون تغییر سوابق.
**Architecture:** سرویس معتبر بک‌اند برای تشخیص مصرف/ذخیره اتمیک؛ metadata مصرف جدا از cache عمومی. فرانت فرم‌ساز فعلی را با حالت view/edit/new و انتخابگر جمع‌وجور نسخه ساده می‌کند؛ ساخت فیلد مرکزی تازه تا ذخیره نهایی محلی می‌ماند.
**Tech Stack:** Django/PostgreSQL، React/TypeScript و اجزای موجود، Vitest.
**Spec:** docs/superpowers/specs/2026-11-14-deal-version-usage-edit-design.fa.md (کاربر اجرای سند را صریح تأیید کرده است).

## Global Constraints
اطلاعات قبلی کاربران تغییر/حذف نشوند؛ فقط metadata محافظ مصرف با migration امن backfill می‌شود. تمام سوابق مصرف، اعم از FK و JSON تاریخچه، قفل نسخه را نگه دارند. نبود داده فعال، مجوز ویرایش نیست. clone قالب/قواعد کامل باشد. مجوز فعلی dealtype.manage و کنترل stale/دوبار کلیک حفظ شود. هیچ branch/commit/بازنشانی تغییرات مشترک انجام نشود؛ snapshot فایل‌های مالک هر task پیش از ویرایش نگه داشته شود. backend فقط در فایل‌های خودش، frontend فقط در فایل‌های خودش کار کند. docs/build/migration اصلی مالک عامل اصلی‌اند. PostgreSQL آزمون مستقل؛ DB اصلی فقط پس از آزمون و backup برای migration مجاز تغییر schema است.

## API contract مشترک
- GET `/crm/api/deal-type-versions/usage/`: فهرست `{id, has_been_used:boolean, can_edit_in_place:boolean, usage_counts:{property_files,history,inquiry_preferences,deals,contracts}, updated_at}`؛ فقط مدیر مجاز، تازه و خارج cache عمومی.
- POST `/crm/api/deal-type-versions/{id}/save_form/`: `{expected_updated_at, create_new_version:boolean, fields:[selection], behavior_revision?:number}`. selection فیلد موجود `{definition_id,required,usage,help_text,unit,label?}` است؛ فیلد جدید به‌جای definition_id یک `new_definition` با بدنه فرم مرکزی موجود دارد. ساخت فیلد و اتصال در همین transaction؛ عنوان override فقط همین نسخه است، نه تغییر catalog.
- پاسخ نسخه کامل مطابق serializer فعلی، باID/شماره جدید فقط در create_new_version=true؛ نسخه جدید از منبع کپی کامل می‌شود و در ذخیره نهایی فعال/PUBLISHED می‌شود. وضعیت نسخه موجود حفظ می‌شود؛ نسخه draft موجود هنگام ذخیرهٔ معتبر فعال می‌شود. نسخه archived موجود با ویرایش فعال نمی‌شود.
- ویرایش استفاده‌شده بدون create_new_version خطای409 با پیام فارسی؛ stale خطای409؛ اعتبارسنجی400؛ عدم مجوز403. شکست باعث باقی‌ماندن هیچ فیلد/نسخه ناقص نشود.

## Review Focus
- race اولین مصرف با ویرایش و stale schema در مسیرهای نویسنده؛ یک پروتکل قفل مشترک، نه صرف count.
- تاریخچه JSON و مصرف حذف‌شده/تغییرمرجع‌شده؛ نشانگر مصرف ماندگار.
- clone تمام config مؤثر قرارداد و rollback شکست اعتبارسنجی.
- ورود/لغو ویرایش شماره نسخه نسازد؛ تعریف مرکزی محلی روی لغو باقی نماند.
- ویرایش نسخه قدیمی بدون مصرف آن را فعال پیش‌فرض نکند؛ تصمیم فرم و طرفین/رفتار روی نسخه منبع صحیح باشد.

### Task 1: Backend
**Files:** مدل/مهاجرت basics و سرویس مصرف جدید؛ مسیر/serializer crm؛ نویسندگان مصرف در listings/crm طبق inventory؛ تست جدید مستقل.
**Produces:** دو API بالا، قواعد مدل/مصرف ماندگار، migration قابل برگشت، آزمون‌های واقعی PostgreSQL.
- [x] تست‌های قرمز: published بدون مصرف sameID، همه منابع مصرف از جمله history، نگهداشت latch، clone config، new inline field transaction rollback، stale/403 و race.
- [x] پیاده‌سازی حداقل منسجم و اعتبارسنجی دوباره منتشرشده بدون مصرف؛ همه نویسندگان مصرف تحت قفل یکسان.
- [x] اجرای هدفمند/race و گزارش مسیرهای تغییر/شواهد؛ review مستقل.

### Task 2: Frontend
**Files:** DealTypesPage، DealVersionBuilder، تایپ/schema helper و تست‌های مرتبط؛ بدون theme/shared primitives نامرتبط.
**Consumes:** دو API بالا؛ usage_counts تازه، serializer نسخه فعلی.
- [x] آزمون قرمز ورود نسخه بدون مصرف/مصرف‌شده، یک save، ایجاد محلی فیلد تازه/لغو بدون POST، payload درست و خطای409 با حفظ تغییرها.
- [x] حذف دکمه‌های روتین پیش‌نویس/کپی/انتشار؛ انتخابگر نسخه جمع‌وجور و ویرایش فرم/ساخت نسخه جدید براساس مصرف. دکمه ذخیره واحد و preview مستقل؛ پنل جزئیات فیلد به‌جای جدول عریض.
- [x] هدفمند، review و رفع فقط یافته‌های دامنه؛ نام انگلیسی پیش‌فرض/قواعد مرکزی باقی بمانند.

### Task 3: Integration and handoff
- [x] backup منبع/DB اصلی، اعمال migration پس از آزمون مستقل، check/makemigrations.
- [x] build/lint و کل suite فرانت؛ رگرسیون مرتبط بک‌اند؛ گزارش شکست‌های نامرتبط بدون حذف/skip آزمون.
- [ ] مرور واقعی مدیرکل بدون ذخیره داده قبلی؛ نمونه‌محور برای mutations و بررسی دستی مجاز. گزارش/manifest/WORK-STATUS/DEVELOPER-HANDOFF/DESIGN به‌روز شوند.


## ثبت پایان پیاده‌سازی این ادامه
فرانت کامل۱۷۳فایل۱۰۹۲آزمون،backendمرتبط۱۰۵آزمون،build/lint وcheck موفق؛ migrationاصلی۰۰۱۵ اعمال شد؛ بازبینی نهایی مستقل تأیید. کل backend ناموفق ثبت‌شده است و سلامت سراسری ادعا نمی‌شود. بند مرورگر بالا اجرا نشد، مطابق دستور جاری عدم آزمون مرورگر؛ پذیرش دستی با کاربر باقی است. گزارش نهایی: `docs/deal-version-usage-edit-2026-11-14.fa.md`.
