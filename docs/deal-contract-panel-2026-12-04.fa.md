# اصلاح مستأجر و کادر قرارداد مذاکره — ۴ دسامبر ۲۰۲۶

## خواسته و نتیجه
کاربر خواست مستأجر مذاکره فعلی از علی فولادیان به شخص دارای شماره اعلام‌شده تغییر کند؛ چون آن شماره مخاطب موجود نداشت، نام پرسیده شد و کاربر صریحاً «سجاد حسینی» گفت. فقط مستأجر مذاکره۱۹درخواستZF-1247تغییر کرد؛ موجر/مالک و مخاطب اصلی درخواست علی فولادیان باقی ماندند. این تفکیک هماهنگ‌کننده/درخواست‌دهنده از طرف واقعی معامله است.

قبلاً مدیر مجاز در مرحلهAGREEDفقط«رفتن به قراردادها»می‌دید. اکنون کادر«قرارداد این مذاکره»دکمه«ساخت پیش‌نویس قرارداد»دارد، فقط وقتی snapshotسرور اجازه وUIمجوزcontract.view/manageدارد. دکمهPOST /crm/api/contracts/باdealدقیق می‌زند وقرارداد برگشتی را باز می‌کند. در مراجعه بعد، contract_idوcontract_numberازAPIدرقلمرو مجاز می‌آیند؛ شماره و«مشاهده قرارداد»نمایش داده می‌شود و دکمه ساخت تکراری ندارد. خطای ساخت درهمانصفحه حفظ می‌شود. هیچ قرارداد یا توافقی به‌جایکاربر ایجاد نشد. یکتایی وکنترل سرور create_contractو بستن کارهای مشترک مدیرانکل ازمرحله قبل محفوظ است.

## منابع دقیق
- ZaminexF/src/features/crm/pages/DealsPage.tsx: اقدام مستقیمساخت،بازکردنIDبرگشتی،کادرواحدساخت/شماره/مشاهده وکنترلbusy/خطا/مجوز.
- ZaminexB/apps/crm/serializers.py: contract_numberوcan_create_contractبهDealSerializer؛خواندنID/شمارهباهم ازقراردادقابل‌دیدن وcacheمحدودبههمانserializer؛قابلیتساختباstage/inquiry/result_onlyومجوزوقلمرو وشرطمدیریت فعلیAPI. نقشبه‌تنهایی مجوزنیست؛هیچسیاستمجوزی افزایش نیافت.
- ZaminexF/src/features/crm/agreementContractDraft.runtime.test.tsx: عنوانمشاهده،ساختبرایهمانdealوناوبریIDبرگشتی،شمارهدرمراجعه‌بعد،منعساختباcapabilityسرورfalse.
- ZaminexB/apps/crm/tests/test_agreement_contract_draft.py: شماره/شناسهظرفیتساختقبل‌بعد،پنهان‌بودنID/شمارهوقابلیت برایمشاورفاقددسترسیقرارداد.
- همین گزارش تازه وdocs/WORK-STATUS.fa.mdوdocs/DEVELOPER-HANDOFF.fa.mdثبت افزایشی.

تمام ابزار/شواهد تازه درdocs/data/deal-contract-panel-2026-12-04/؛source-manifest.jsonچهارمنبع/hash،beforeچهارنسخهپیش،changes.patchدلتاایننوبت. bootstrap.pyمحیطسرویس؛run_backend.py/run_isolated.pyباlockخصوصی،isolated-runtime-path.txtوpostgres-runtime.log؛backend-tests.log/frontend-tests.log/build.log؛inventory.py/jsonبررسی‌فقط‌خواندنی‌اول؛change_tenant.py/backup.json/tenant-change.jsonعملیاتمحدودباbackup؛verify_current.py/verification.jsonراستی‌آزمایی‌فقط‌خواندنی؛collect_assets.py/collectstatic.log؛reload_local.py/check.log/runtime-reload.json؛asset-verification.json. artifacts.jsonفهرستدقیق/hashتمامفایل‌هایپوشه،generated-output.jsonفهرست/hashخروجیساختstatic/frontendاست. خروجیساختدرZaminexB/static/frontendوcollectstaticدرZaminexB/staticfilesتولیدشد؛تغییرهایهمزمانخارجsnapshotمحفوظ‌اند.

## داده و بررسی واقعی
قبل: stageAGREED،صفرقرارداد،LANDLORDشناسه۳۷وTENANTشناسه۳۸هر دوcontact۴۲. شمارهدرمخاطبانپیدانشد؛پسازنامصریحکاربر،backupکاملخصوصی گرفته وpg_restoreخواندنکامل موفق شد؛restoreواقعی نه. path/hash/اندازهدرbackup.json،خودdumpبیرونمخزنخصوصی. درtransactionباlockidentifiergraph/inquiry/dealوکنترلعدمقرارداد،contact۴۳با نام اعلام‌شده وشماره اعلام‌شده ساخته شد؛TENANT۳۸به۴۳وصل،versionمذاکره۳شد،LANDLORD۳۷/contact۴۲محفوظ. تغییر درStageTransitionHistoryباactorخالیثبت شد تا بهکارمندی نسبت داده نشود. نام/شماره‌ی مخاطب قبلی وکارکنان/رنج/تنظیمات/مجوز تغییری نکرد. شمارهکاملدرگزارش/شواهدذخیرهنشد،ابزارازenvمی‌گیرد. ابزاریک‌بارهو مجوزتکرارروی‌محیط‌دیگرنیست.

اتصالتازهREAD ONLY: مستأجرسجادحسینی،شمارهدرخواستی تطابق،موجرعلی فولادیان،AGREED/صفرقرارداد،مدیرکل واقعی۳۱can_create_contract=true. نخستینverifyباSimpleNamespaceبهعلتنبودbuild_absolute_uriبرایتصویرملکخطاداد؛بهAPIRequestFactoryباhostمحلی اصلاح ونتیجه نهایی موفق شد.

۲۰/۲۰backendدومـاژول PostgreSQLخصوصی۱۴٫۱۴۳ثانیه؛۱۵/۱۵frontendدوفایل؛lint/build۸٫۵۳ثانیه موفق باهشدارchunk؛collectstaticموفق،checkصفرایراد/صفرساکت. خوشهخصوصیخاموش،همهفرایندهاتمام. مرورگر/کلbackendاجرانشد؛مشکلاتقدیمیخارجاینماژول‌ها تأییدیا رفعاعلامنمی‌شوند. listener۸۰۰۱باهمانcommand/envاز766877به771413reloadشد،پس۱۲ثانیهفقطPIDتطبیق‌شده اجباری متوقفشد. assetmain-zKHnx4U0.js۲۰۰وhashبرابربuild؛اینشاهدassetاستنهتأییدمرورگری.

## انتقال
دو منبع محصولbackend/frontendهماهنگ+دوآزمون،build/collectstatic/reload؛schema/migration/dependencyندارد،commit/push/استقرار بیرونی نه. اطلاعاتمستأجر صرفاًدرهمینDBمحلیاصلاحشده وrepairنبایدخودکاردرمحیطمقصدتکرارشود. کاربرصفحه‌راتازهکند؛مدیرکلدکمهساخت‌بزند،قراردادبرگشتیبازشود،درمراجعه‌بعدشمارهومشاهده‌نمایش‌یابد. سیستم به‌جایکاربرساخت‌قرارداداجرانکرده است.
