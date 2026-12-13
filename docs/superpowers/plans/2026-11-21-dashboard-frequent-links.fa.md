# برنامه اجرای کارت‌های پرکاربرد

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** شش میانبر شخصی با سابقه حساب مشترک میان دستگاه‌ها.
**Architecture:** شمارنده روزانه در activity و API شخصی با فهرست ثابت مجاز؛ ثبت پس از تعهد ناوبری در App؛ جزء مشترک داشبورد و fallback نقش.
**Tech Stack:** Django 5.2، DRF، PostgreSQL، React 18، Vitest.
**Spec:** docs/superpowers/specs/2026-11-21-dashboard-frequent-links-design.fa.md — کل طرح در پاسخ «آره انجام بده» تأیید شد.

## Global Constraints
- حداکثر شش کارت؛ امروز و ۲۹روز تقویمی قبل؛ فقط حساب جاری؛ مجوز واقعی سرور و رابط.
- بدون مرورگر و بدون تغییر داده‌های کاری/نصب وابستگی؛ خروجی build و اسناد تحویل ثبت شوند.
- کار جاری بر سورس توسعه مشترک و ثبت‌نشده متکی است؛ snapshot محدود قبل نگهداری و patch همین‌کار تفکیک شود. HEAD قدیمی مبنای محصول جاری نیست؛ worktree/شاخه/commit تغییر داده نشود. این تصمیم اجرایی برای حفظ کارهای هم‌زمان است.

## Review Focus
- تغییر حساب حین پاسخ شبکه: پاسخ حساب قبلی نباید کارت جدید را تغییر دهد؛ آزمون جزء.
- تغییر مجوز در صفحه باز: کارت نامجاز فوری حذف شود؛ آزمون جزء/API.
- بازگشت تاریخچه/ورود مستقیم/ناوبری لغوشده: ثبت روی صفحه تعهدشده نه کلیک؛ آزمون hook و اتصال App.
- تکرار effect در StrictMode و رندر: شمارش فقط یک بار؛ آزمون hook.
- رقابت اولین بازدید دو نشست: یکتایی روزانه و افزایش اتمی؛ آزمون PostgreSQL.

### Task 1: شمارنده و API شخصی
**Files:** activity/models.py، activity/migrations/0005_navigationdailyvisit.py، activity/navigation_usage.py، activity/navigation_views.py، common/urls.py، activity/tests/test_navigation_usage.py، activity/management/commands/prune_navigation_usage.py، همه زیر ZaminexB/apps.
**Interfaces:** GET/POST /common/api/navigation-usage/؛ POST {page:string}→204؛ GET→{pages:string[]} بدون شناسه حساب. NavigationDailyVisit(user,page,day,count). record_visit(user,page) و ranked_pages(user).
- [x] آزمون قرمز endpoint، نقش‌ها، ۳۰روز، مجوز، payloadاضافی، CSRF و هم‌زمانی.
- [x] مدل وmigrationافزایشی؛ فهرست مقصد ثابت با مجوز مستقل؛ rank مجموع روزانه و ترتیب ثابت؛ پاک‌سازی محدود حساب فعال و فرمان دسته‌ای برای حساب غیرفعال.
- [x] سبزکردن آزمون روی PostgreSQL دورریختنی مستقل؛ کنترل migration.

### Task 2: ثبت ناوبری و کارت مشترک
**Files:** ZaminexF/src/features/dashboard/frequentLinks.ts، useNavigationUsage.ts، FrequentLinks.tsx، frequentLinks.runtime.test.tsx، navigationUsage.runtime.test.tsx؛ App.tsx و دو Dashboard فعلی.
**Interfaces:** useNavigationUsage({page,role,permissions,userId,authenticated,notFound,hasRecord,csrfToken})؛ FrequentLinks({role,userId,navigate,csrfToken}). Endpoint Task1؛ getRoleNavPages وbuildAppPath مالک نام/مسیر.
- [x] آزمون قرمز پیش‌فرض۶نقش/مجوز/fallbackخطا/کارت واقعی/پاسخ کهنه/StrictMode/رندر/مسیرمستقیم وتاریخچه.
- [x] توابع pure فهرست مجاز وپیش‌فرض؛ hook بی‌صدا بدونretry؛ جزء لینک دسترس‌پذیر باfallback؛ افزودن زیرDashboardActions وApp بعد کنترل دسترسی.
- [x] اجرای Vitest فایل‌های تازه وdashboardWorkPreview/roleNavigation/pageAccessGuard.

### Task 3: بازبینی و تحویل
**Files:** DESIGN.md، اسناد وضعیت/تحویل/گزارش اجرای همین‌کار؛ docs/data/dashboard-frequent-links-2026-11-21/ برای شاهدها و manifest.
- [x] بازبینی مستقل نهایی؛ یافته مهم با آزمون قرمز→سبز رفع شود.
- [x] lint/build وmigrationcheck/assetcheck و بررسی محدود ایستا اجرا و نتایج واقعی ثبت شوند.
- [x] ثبت paths/hash/patch و وضعیت migration اصلی/سرویس/بررسی‌های اجرا‌نشده؛ بدونcommit/push/استقرار.


## نتیجه واقعی اجرا
Task1وTask2درمنبع/آزمون انجام‌شده؛Task3باگزارش محدودیت ممیزی سراسری بسته شد. گزارش نهایی docs/dashboard-frequent-links-implementation-2026-11-21.fa.md و شواهد docs/data/dashboard-frequent-links-2026-11-21/. نتیجه سراسری فرانت۱۵۷۳موفق،نهایی محدود۶۱موفق،سرور۱۳موفق؛strictaudittimeoutبودنهقبولی؛مرورگر/typecheck/کلbackendاجرانشدند. migrationجدول تازه درDBمحلی اعمال وruntimeهمان سرویس reloadشد؛استقرار بیرونی/commit/pushانجام نشد.
