# Business numbering implementation plan

**Goal:** یکسان‌سازی شماره‌های قابل پیگیری روی ZF-1111 و دفتر مرکزی.
**Architecture:** مدل تنظیم قالب/شمارنده با قفل تراکنشی، دفتر یکتای تخصیص و mixin تولید شماره در save؛ فرمان تبدیل سابقه با backup.
**Tech Stack:** Django 5.2 / PostgreSQL.
**Spec:** docs/superpowers/specs/2026-11-08-business-numbering-design.md

## Global Constraints
مرورگر اجرا نشود؛ شناسه/FK و اطلاعات کاربران جز شماره پرونده تغییر نکند؛ تست روی DB مستقل؛ تحویل ثبت شود.

## Review Focus
ثبت همزمان، rollback، حذف آخرین رکورد، عبور از 1999/9999، اجرای دوباره تبدیل و شماره صریح تاریخی.

### Task 1: allocator and model integration
- [x] آزمون قرمز قالب ZF-1111 و پیشروی معمولی.
- [x] common/models.py: NumberingRule و BusinessNumber؛ common/numbering.py: NumberedModelMixin و اختصاص تراکنشی.
- [x] properties/models.py، crm/models.py، tickets/models.py: تخصیص هنگام ساخت؛ حذف تولیدکننده‌های پراکنده در دو service.
- [x] migration و مدیریت خواندنی دفتر شماره‌ها؛ آزمون یکتایی میان بخش‌ها و rollback/حذف/همزمانی.

### Task 2: historical normalization
- [x] common/management/commands/normalize_business_numbers.py: dry-run و apply همراه backup خصوصی و ثبت previous_number.
- [x] آزمون تبدیل و اجرای تکراری و حفظ اطلاعات دیگر.
- [x] بررسی روی DB اصلی، سپس اجرای مجاز تبدیل شماره‌ها پس از موفقیت آزمون.

### Task 3: verification and handoff
- [x] اجرای تست‌های متمرکز CRM/property/ticket و بررسی migration/system check.
- [x] بازبینی diff نسبت به snapshot همین نوبت و ثبت جزئیات تحویل و محدودیت‌ها.


### Task 4: جستجوی اسناد مدیرکل (درخواست تکمیلی کاربر)
- [x] common/document_search.py و common/views.py+urls.py: جستجوی دقیق شماره فعلی/قدیم، رقم فارسی، نمایش نوع و مقصد؛ فقط GENERAL_MANAGER و بدون نوشتن DB.
- [x] صفحه DocumentSearchPage.tsx و نوع/route/permission/navigation/App: فرم ثبت صریح و clear، وضعیت‌ها، لغو درخواست کهنه و لینک مقصد اصلی.
- [x] آزمون‌های API و runtime و route/permission/navigation، lint/build و ثبت خروجی ساخت؛ مرورگر ممنوع.
- [x] تکمیل گزارش شماره‌گذاری با نتیجه ۱۰۲ تست تازه، گزارش جستجو و تحویل دقیق فایل‌ها/بررسی‌ها.
