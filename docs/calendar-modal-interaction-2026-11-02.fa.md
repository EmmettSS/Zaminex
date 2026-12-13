# کلیک تقویم داخل مودال پذیرش و ارجاع — ۲ نوامبر ۲۰۲۶

کاربر در پذیرش و ارجاع متقاضی تقویم را می‌دید ولی نمی‌توانست روز را انتخاب کند. علت در کد: Dialog پذیرش از Radix با محدودسازی کلیک/فوکوس مودال است، اما تقویم با createPortal دست‌ساز روی body بیرون از محدوده آن ساخته می‌شد و لایه تعاملی مستقلی ثبت نمی‌کرد. تقویم در همان صفحه بدون مودال الزاماً این ایراد را نداشت.

بعد: ورودی تقویم مشترک از Radix Popover که از قبل وابستگی مستقیم پروژه بود استفاده می‌کند؛ لایه، فوکوس، کلیک بیرونی، Escape و جایگاه نزدیک لبه نمایش توسط همان سازوکار مدیریت می‌شوند. منطق ماه‌ها، تبدیل جلالی/میلادی، انتخاب امروز، پاک‌کردن، required و مقدار خروجی حفظ شده‌اند. ماه‌ها و روزها در مودال قابل تعامل‌اند؛ انتخاب تاریخ مودال پذیرش را نمی‌بندد و Escape اول فقط تقویم را می‌بندد و فوکوس به ورودی برمی‌گردد. Escape بعدی همچنان می‌تواند مودال والد را ببندد.

مسیرهای دقیق سورس:

- `ZaminexF/src/shared/components/ui/JalaliDateInput.tsx`: جایگزینی Portal و مدیریت دستی جایگاه/کلیک بیرون با Popover موجود، برای سازگاری با مودال.
- `ZaminexF/src/shared/components/ui/JalaliDateInputModal.runtime.test.tsx`: فایل تازه، آزمون واقعی و بدون mock تقویم داخل Dialog با کلیک، فوکوس، تغییر ماه، انتخاب امروز، Escape و بازماندن مودال والد.
- `DESIGN.md`: ثبت قاعده تقویم داخل مودال.
- `docs/calendar-modal-interaction-2026-11-02.fa.md`: همین گزارش و فهرست خروجی ساخت.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل برنامه‌نویس.

دو آزمون متمرکز تقویم موفق شدند. نتیجه کل فرانت و build و مسیر دارایی‌ها پس از پایان اجرا در ادامه ثبت می‌شوند. مرورگر طبق دستور کاربر اجرا نشده و آزمون خودکار تأیید دیداری نیست. بک‌اند، داده اصلی، دیتابیس، migration، تنظیمات و وابستگی جدید تغییر نکردند. چون ورودی مشترک است، اصلاح شامل تقویم دیگر فرم‌های استفاده‌کننده و پذیرش ملک نیز می‌شود. سورس و build هم‌نسخه یا ساخت در مقصد لازم است؛ ساخت کل وضعیت موجود سورس را بسته‌بندی می‌کند. سایر تغییرات مخزن به این درخواست نسبت داده نمی‌شوند. سورس حذف نشده است. commit، push و استقرار خارجی انجام نشده‌اند.


## تکمیل درخواست هم‌زمان: کلیک بیرون مودال

به درخواست کاربر، پنجره پذیرش و ارجاع با کلیک بیرون بسته نمی‌شود. Dialog همچنان مودال است؛ انصراف صریح و Escape حفظ شده‌اند. فایل `ZaminexF/src/features/crm/components/AcceptPropertyLeadDialog.tsx` نیز ویرایش شد تا onPointerDownOutside از بسته‌شدن جلوگیری کند. این فایل مشترک پذیرش ملک و متقاضی است. آزمون سوم در `ZaminexF/src/shared/components/ui/JalaliDateInputModal.runtime.test.tsx` پنجره واقعی پذیرش را بدون mock تقویم می‌سازد؛ انتخاب تاریخ، مقدار فیلد موعد، عدم فراخوانی onClose با کلیک بیرون و خروج با انصراف را بررسی می‌کند.

مجموعه کامل فرانت پس از اصلاح تقویم: **۵۴۶/۵۴۶ آزمون در ۶۱ فایل موفق**. پس از تغییر نهایی جلوگیری از کلیک بیرون، **۶ آزمون مرتبط در دو فایل** شامل تقویم واقعی داخل پذیرش و گردش کارتابل موفق شدند. lint/build نهایی و diff-check سورس موفق. مرورگر و بک‌اند اجرا نشدند؛ بررسی دیداری با کاربر است.


## مسیر دقیق خروجی ساخت نهایی

ساخته‌شده (خروجی دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-nJmsqx3V.js`
- `ZaminexB/static/frontend/assets/ActionMenu-BIgTNMyL.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-HJoX9Fa7.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-BnWRpfdf.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-Ci18ADS5.js`
- `ZaminexB/static/frontend/assets/App-Dkp91F7A.js`
- `ZaminexB/static/frontend/assets/AreaChart-B5mJcKD0.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CHpOO26A.js`
- `ZaminexB/static/frontend/assets/Badge-DYdJxx76.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-BK8ydk63.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CJ_d4tpH.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BEUeXu4k.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-tH2WMHxX.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-BKlJo2-N.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DjPII47w.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-B1UdnrOe.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BtFKu1p6.js`
- `ZaminexB/static/frontend/assets/CrmPages-DfGEwKP3.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-Ob9GGKFe.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DhU9AJyc.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BoYhSYAU.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-BUmRplJC.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-CUIaBK31.js`
- `ZaminexB/static/frontend/assets/EmptyChart-Djmw-CYR.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-BFMSYhyW.js`
- `ZaminexB/static/frontend/assets/Input-Z0yI7dli.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-CKm01Mjf.js`
- `ZaminexB/static/frontend/assets/KpiCard-CbQwQEUU.js`
- `ZaminexB/static/frontend/assets/LocationSelect-CmmVeylP.js`
- `ZaminexB/static/frontend/assets/LoginPage-CS5eGeiA.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-DKBNkW6F.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-D4sb-bD4.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-CwcMVeWT.js`
- `ZaminexB/static/frontend/assets/PageHeader-DImWLRjM.js`
- `ZaminexB/static/frontend/assets/Pagination-aHAImOJn.js`
- `ZaminexB/static/frontend/assets/PieChart-C1DpuhiT.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-BmqOU2Bt.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-CVGooPEV.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DyFXoQCV.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-D2p4ISDn.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-D-o_dkUc.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-D-KlIhPN.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-BVmpF0MN.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-BhS9XIr0.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-C9luVoCR.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-BwoX0DFG.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DH6XiWEa.js`
- `ZaminexB/static/frontend/assets/RadarChart-B-PMUczv.js`
- `ZaminexB/static/frontend/assets/SelectField-xyvoHWgr.js`
- `ZaminexB/static/frontend/assets/SettingsPage-CJWlM9ta.js`
- `ZaminexB/static/frontend/assets/StatusBadge-eHOvclg4.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-5cGE5G0r.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-eAVCwxOx.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CkHB0Cp8.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-Dkv0M8aq.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CZonRlju.js`
- `ZaminexB/static/frontend/assets/TicketsPage-DM99ROl5.js`
- `ZaminexB/static/frontend/assets/YAxis-BJ2sks3D.js`
- `ZaminexB/static/frontend/assets/archive-DK4zCfTB.js`
- `ZaminexB/static/frontend/assets/arrow-left-DXmUnPEc.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-uTgwHM_i.js`
- `ZaminexB/static/frontend/assets/building-CbSOUhKR.js`
- `ZaminexB/static/frontend/assets/chevron-up-DeZ7-QJ5.js`
- `ZaminexB/static/frontend/assets/circle-alert-DsjUb6Et.js`
- `ZaminexB/static/frontend/assets/clock-3-BR0sSE1W.js`
- `ZaminexB/static/frontend/assets/clock-rnP2e3a7.js`
- `ZaminexB/static/frontend/assets/download-Cx_-1a3x.js`
- `ZaminexB/static/frontend/assets/eye-Dh5-Bqmg.js`
- `ZaminexB/static/frontend/assets/funnel-CYK3Egc6.js`
- `ZaminexB/static/frontend/assets/grip-vertical-dBBFwLaC.js`
- `ZaminexB/static/frontend/assets/history-Vk3zYlyh.js`
- `ZaminexB/static/frontend/assets/image-D8VGqpVy.js`
- `ZaminexB/static/frontend/assets/index-B6DmPWGF.js`
- `ZaminexB/static/frontend/assets/layers-Be_hZmWI.js`
- `ZaminexB/static/frontend/assets/leaflet-SbcbIfWh.js`
- `ZaminexB/static/frontend/assets/list-C4KaO9H0.js`
- `ZaminexB/static/frontend/assets/loader-circle-Y8L_qH-E.js`
- `ZaminexB/static/frontend/assets/mail-D7YSRDQp.js`
- `ZaminexB/static/frontend/assets/main-DIwnogqB.js`
- `ZaminexB/static/frontend/assets/message-square-BV7WcRaI.js`
- `ZaminexB/static/frontend/assets/pageQuery-BarQkIQJ.js`
- `ZaminexB/static/frontend/assets/pen-IbeUrc4e.js`
- `ZaminexB/static/frontend/assets/phone-F27HYD89.js`
- `ZaminexB/static/frontend/assets/refresh-cw-DlyCrcrV.js`
- `ZaminexB/static/frontend/assets/ruler-ApCp1lW1.js`
- `ZaminexB/static/frontend/assets/search-j2yEHmp-.js`
- `ZaminexB/static/frontend/assets/send-jEI2zlDk.js`
- `ZaminexB/static/frontend/assets/smartphone-D44guy6j.js`
- `ZaminexB/static/frontend/assets/sparkles--JhD0NOL.js`
- `ZaminexB/static/frontend/assets/tag-Bs6r_Dc6.js`
- `ZaminexB/static/frontend/assets/target-volSMflq.js`
- `ZaminexB/static/frontend/assets/trash-2-B6CLH635.js`
- `ZaminexB/static/frontend/assets/upload-CyTLF2le.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-tN3IdPLo.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-Bs4kvw21.js`
- `ZaminexB/static/frontend/assets/useRoles-rpaZ_vaW.js`
- `ZaminexB/static/frontend/assets/user-round-Dtra_r0y.js`
- `ZaminexB/static/frontend/assets/x-BpSipzAI.js`

ویرایش‌شده (خروجی دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

حذف‌شده (خروجی دارایی‌ها و manifest هم‌نسخه با جایگزینی hash قبلی):

- `ZaminexB/static/frontend/assets/AIDescription-Dae5NutI.js`
- `ZaminexB/static/frontend/assets/ActionMenu-DPloNxpy.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-Ci7-Lkfo.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Bv4RGElL.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-D_Q1NJ0_.js`
- `ZaminexB/static/frontend/assets/App-B5KGgnW0.js`
- `ZaminexB/static/frontend/assets/AreaChart-B6v3Ljrv.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CKLnX3Io.js`
- `ZaminexB/static/frontend/assets/Badge-DnVAZpyL.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-DzVKlRRe.js`
- `ZaminexB/static/frontend/assets/CityCombobox-Bvx1ico-.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BWzVzncZ.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-CBigUm8d.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-DRMcNoni.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-uPjYg6Av.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-BL1sTiXb.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-DryIwjFf.js`
- `ZaminexB/static/frontend/assets/CrmPages-DbVZEof2.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-CQKq_LGm.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-Cy0zMuxX.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-BjduzOQz.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DNfdhues.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BpwhRblo.js`
- `ZaminexB/static/frontend/assets/EmptyChart-DpWNKJtd.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-CO0iCRwf.js`
- `ZaminexB/static/frontend/assets/Input-B7TxCejY.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-3Emi7pZP.js`
- `ZaminexB/static/frontend/assets/KpiCard-DQfFrFzs.js`
- `ZaminexB/static/frontend/assets/LocationSelect-D6S8W8CZ.js`
- `ZaminexB/static/frontend/assets/LoginPage-BUm44hw2.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CbwpZ-vf.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-CQ4fjouC.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-DOUN-9BF.js`
- `ZaminexB/static/frontend/assets/PageHeader-Bs8xp5gJ.js`
- `ZaminexB/static/frontend/assets/Pagination-DnW24VbC.js`
- `ZaminexB/static/frontend/assets/PieChart-BxAvstti.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CPvDqMBQ.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-B8COX3U4.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-Cchf97_7.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-BzUjvVWN.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-DJm4rE0W.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-Bd4bX-sP.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-DvK2iPE8.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-Daghl1-f.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BMe-OEZ3.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-B1sRd8QF.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-D-FG9Ci8.js`
- `ZaminexB/static/frontend/assets/RadarChart-B15lPvCY.js`
- `ZaminexB/static/frontend/assets/SelectField-Bdfq9yP2.js`
- `ZaminexB/static/frontend/assets/SettingsPage-3zIyJ0KP.js`
- `ZaminexB/static/frontend/assets/StatusBadge-Cm8WknrO.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-DHd9rhg6.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-DhghtT4e.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-CtE_9kXi.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-C5GlkeMi.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-B_8FL6L4.js`
- `ZaminexB/static/frontend/assets/TicketsPage-D0MrXsDo.js`
- `ZaminexB/static/frontend/assets/YAxis-qcCre5gJ.js`
- `ZaminexB/static/frontend/assets/archive-DgF8EWOJ.js`
- `ZaminexB/static/frontend/assets/arrow-left-DslX13jB.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-7YFOciP8.js`
- `ZaminexB/static/frontend/assets/building-EgSgFoKp.js`
- `ZaminexB/static/frontend/assets/chevron-up-DatnTMQv.js`
- `ZaminexB/static/frontend/assets/circle-alert-CdHVWkRa.js`
- `ZaminexB/static/frontend/assets/clock-3-ZzwPRrEz.js`
- `ZaminexB/static/frontend/assets/clock-D62H0bhG.js`
- `ZaminexB/static/frontend/assets/download-B18byKKb.js`
- `ZaminexB/static/frontend/assets/eye-WJ8o-Vqk.js`
- `ZaminexB/static/frontend/assets/funnel-DjYUBL4P.js`
- `ZaminexB/static/frontend/assets/grip-vertical-KJyLD9-z.js`
- `ZaminexB/static/frontend/assets/history-DfpTf992.js`
- `ZaminexB/static/frontend/assets/image-DbLM5gfq.js`
- `ZaminexB/static/frontend/assets/index-sypzOE4z.js`
- `ZaminexB/static/frontend/assets/layers-4rNid2AU.js`
- `ZaminexB/static/frontend/assets/leaflet-t5CsZyN-.js`
- `ZaminexB/static/frontend/assets/list-BrlgLgvm.js`
- `ZaminexB/static/frontend/assets/loader-circle-D8nAuYcX.js`
- `ZaminexB/static/frontend/assets/mail-CW7CEjoc.js`
- `ZaminexB/static/frontend/assets/main-DQ5wSdaN.js`
- `ZaminexB/static/frontend/assets/message-square-L7bbH48y.js`
- `ZaminexB/static/frontend/assets/pageQuery-D-lg-cxi.js`
- `ZaminexB/static/frontend/assets/pen-Cgv-9Fyp.js`
- `ZaminexB/static/frontend/assets/phone-nc8-uKLQ.js`
- `ZaminexB/static/frontend/assets/refresh-cw-B7HiVCyj.js`
- `ZaminexB/static/frontend/assets/ruler-BQ_mStMC.js`
- `ZaminexB/static/frontend/assets/search-BeITW_8h.js`
- `ZaminexB/static/frontend/assets/send-Q4rAJIiF.js`
- `ZaminexB/static/frontend/assets/smartphone-ChUOmbTb.js`
- `ZaminexB/static/frontend/assets/sparkles-CDH1chS_.js`
- `ZaminexB/static/frontend/assets/tag-C9WV8ZAO.js`
- `ZaminexB/static/frontend/assets/target-J9hKu266.js`
- `ZaminexB/static/frontend/assets/trash-2-CIQkwELj.js`
- `ZaminexB/static/frontend/assets/upload-DTjZBNYc.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BY_YbT7w.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DFnEXNAs.js`
- `ZaminexB/static/frontend/assets/useRoles-CExr2gUh.js`
- `ZaminexB/static/frontend/assets/user-round-MJVjpkG8.js`
- `ZaminexB/static/frontend/assets/x-H7GmtbtL.js`
