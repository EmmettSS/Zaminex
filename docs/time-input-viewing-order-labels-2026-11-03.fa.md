# حفظ ساعت انتخاب‌شده و ترتیب/برچسب بازدید — ۳ نوامبر ۲۰۲۶

## درخواست‌ها و شواهد

کاربر ساعت صفر در بازدید ثبت‌شده از معرفی را گزارش و احتمال اشتراک مشکل در صفحات دیگر را مطرح کرد؛ به گفتگوی ارزیابی 01a18da0-e3c7-7b63-81ac-1f7ea7eb8ec0 ارجاع داد. گفتگو با ابزار read_thread خوانده شد و سند محلی V17 تطبیق داده شد: آن شاهد درباره پیگیری با ساعت خالی و اختلاف 00:00 فهرست/03:30 ویرایش بود، نه اثبات اینکه بازدید فعلی همان علت را دارد. داده موجود چند بازدید فقط خوانده شد؛ یک زمان ذخیره‌شده معادل نیمه‌شب تهران بود، اما از آن نمی‌توان ساعت موردنظر اولیه کاربر را بازیابی کرد. هیچ زمان قبلی اصلاح یا backfill نشد و هیچ اطلاعات محرمانه نشست در این گزارش ذخیره نشده است.

در تست مؤلفه مشترک، ایراد مستقل بازتولید شد: ورودی time هنگام خالی‌شدن موقت، مقدار ناقص را به والد می‌فرستاد؛ echo مقدار خالی، effect همگام‌سازی را اجرا و تاریخ انتخاب‌شده را پاک می‌کرد. تست ابتدا شکست خورد (پس از ویرایش ساعت، خروجی خالی به‌جای ISO صحیح)، سپس اصلاح شد. اکنون effect echo خود مؤلفه را از تغییر خارجی تشخیص می‌دهد، بخش ناقص محلی حفظ می‌شود و تغییر واقعی رکورد از بیرون همچنان همگام می‌شود. ساعت انتخاب‌شده قبل از تاریخ و نیمه‌شب صریح نیز آزمون دارند. ورودی ساعت ltr و دقیقه‌ای است و زیر تمام مصرف‌کنندگان مؤلفه، پیش‌نمایش تاریخ/ساعت نهایی تهران با قالب ۲۴ساعته دیده می‌شود؛ قالب خود کنترل native ممکن است به تنظیم مرورگر وابسته بماند. علت تاریخی دقیق رکورد ساعت صفر فعلی هنوز اثبات نشده و رفع همه منشأهای احتمالی ادعا نمی‌شود.

نمایش زمان بازدید در معرفی مستقل، جزئیات درخواست، ویزارد و خلاصه معرفی با formatJalaliDateTime مشترک و ساعت تهران/۲۴ساعته یکسان شد؛ وابستگی به timezone دستگاه در این نقاط حذف شد. helper تبدیل Tehran موجود و UTC backend تغییر نکردند.

درخواست‌های تصویری بعدی: بازدیدهای در انتظار باید بالاتر و کنار هم باشند و برچسب‌ها خوانا/درست شوند. helper مشترک مرتب‌سازی، کپی فهرست API را بدون تغییر داده در سه گروه در انتظار، نتیجه‌دار، لغوشده قرار می‌دهد؛ داخل هر گروه زمان صعودی و سپس id ملاک است. جزئیات درخواست/ویزارد و کارت‌های روز منتخب تقویم آن را مصرف می‌کنند؛ ساختار روزهای تقویم با این ترتیب برهم نمی‌خورد. برچسب comfortable: در انتظار بازدید=warning، مورد پسند=success، بدون تمایل=danger و لغوشده=muted؛ نتیجه ثبت شده fallback خواندنی برای داده غیرمعمول است. لغوشده دیگر اشتباهاً هشدار انتظار ندارد. شروط ثبت/مجوز و نتیجه/وظیفه/مرحله سرور تغییر نکردند.

## همه فایل‌های سورس و آزمون این نوبت

- `ZaminexF/src/shared/components/ui/JalaliDateTimeInput.tsx`: حفظ ویرایش ناقص مقابل echo والد، همگام‌سازی تغییر خارجی، جهت ساعت و پیش‌نمایش نهایی تهران؛ برای همه مصرف‌کنندگان مشترک.
- `ZaminexF/src/shared/components/ui/JalaliDateTimeInput.runtime.test.tsx` (جدید): regression واقعی پاک‌شدن تاریخ، ساعت قبل از تاریخ، نیمه‌شب و تغییر رکورد خارجی.
- `ZaminexF/src/features/crm/lib/viewingPresentation.ts` (جدید): برچسب/رنگ واقعی مشترک و مرتب‌سازی بدون mutation.
- `ZaminexF/src/features/crm/viewingPresentation.test.ts` (جدید): گروه‌بندی، زمان درون گروه، حفظ آرایه اصلی و رنگ/متن نتیجه‌ها.
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx`: مرتب‌سازی کارت بازدید، برچسب خوانا و زمان تهران.
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx`: همان قرارداد در ویزارد و انتخاب بازدید مبنای مذاکره.
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx`: نمایش بازدید مرتبط با زمان مشترک تهران.
- `ZaminexF/src/features/crm/pages/ViewingsPage.tsx`: برچسب مشترک و مرتب‌سازی کارت‌های روز منتخب.
- `ZaminexF/src/features/crm/components/ViewingSummary.tsx`: مصرف وضعیت مشترک و زمان ۲۴ساعته تهران.
- `DESIGN.md`: تصمیم حفظ ورودی ناقص، پیش‌نمایش و گروه‌بندی/برچسب.
- `docs/DEVELOPER-HANDOFF.fa.md`: نقطه ورود تحویل.
- `docs/time-input-viewing-order-labels-2026-11-03.fa.md`: همین گزارش.

## بررسی و انتقال

تست regression قبل از اصلاح: یک شکست واقعی و یک موفق؛ پس از اصلاح اولیه ۲۶ آزمون پنج فایل مرتبط موفق. پس از تکمیل نیمه‌شب/تغییر خارجی و برچسب تقویم، مجموعه کامل فرانت اجرا شد؛ نتیجه نهایی پایین ثبت می‌شود. lint/build نهایی موفق (۱۲٫۱۱ ثانیه)، check پس از ساخت بدون ایراد و diff-check سورس موفق. مرورگر طبق دستور کاربر و تست بک‌اند اجرا نشدند؛ بازتولید خودکار DOM به معنی مشاهده خطای اصلی در مرورگر نیست. backend، مدل/migration، داده اصلی، تنظیمات و وابستگی تغییر نکردند. فرانت و خروجی build هم‌نسخه منتقل یا در مقصد ساخته شود. commit/push/استقرار خارجی انجام نشده؛ تغییرات قدیمی مخزن به این نوبت نسبت داده نشده‌اند.

## خروجی ساخت نسبت به ابتدای نوبت

ساخته:

- `ZaminexB/static/frontend/assets/AIDescription-Dot0KMeG.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CfwJ3t3Q.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DmBNSoHP.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-Dg5JBCxO.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-wZCO5Z9d.js`
- `ZaminexB/static/frontend/assets/App-CjLZt4Vd.js`
- `ZaminexB/static/frontend/assets/AreaChart-Dy7BtJdi.js`
- `ZaminexB/static/frontend/assets/AttributesPage-CPMX0JM-.js`
- `ZaminexB/static/frontend/assets/Badge-_Jjvl2a0.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-Bpyot2zi.js`
- `ZaminexB/static/frontend/assets/CityCombobox-CkrY_b34.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BZKW6GCQ.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-B-R_oxyP.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-BPzwpnVs.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-mJc96Lh8.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-DAHyKMzs.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-BuKYcEKp.js`
- `ZaminexB/static/frontend/assets/CrmPages-0lbak0c1.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-D3_nrrx3.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-DxKMQqhh.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-B3ZIx7oc.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-vxSWSZcs.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-C0KCKC7R.js`
- `ZaminexB/static/frontend/assets/EmptyChart-VmODSjGO.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-_lPmALQ_.js`
- `ZaminexB/static/frontend/assets/Input-Bo1JrXS1.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-KHjIYEkv.js`
- `ZaminexB/static/frontend/assets/KpiCard-CTIgnJT3.js`
- `ZaminexB/static/frontend/assets/LocationSelect-pWC7276c.js`
- `ZaminexB/static/frontend/assets/LoginPage-0HLFxSo5.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-CBUBJks2.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-BMaCT_cn.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-D4tbV8KT.js`
- `ZaminexB/static/frontend/assets/PageHeader-7TSuavDw.js`
- `ZaminexB/static/frontend/assets/Pagination-DeO2_eR1.js`
- `ZaminexB/static/frontend/assets/PieChart-Bt9peC7C.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-CR-giJSj.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-C7aMKEZt.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-ClE6xxRu.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-DN0BExos.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CcFHBXo9.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-hZ3JvfNq.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-fE1fOhbg.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-97DOHBeZ.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-myW9APQ_.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-BeGgysB5.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-DfrZmqyq.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-DFN6bE04.js`
- `ZaminexB/static/frontend/assets/RadarChart-DUtLHejl.js`
- `ZaminexB/static/frontend/assets/SelectField-ziGNGTYz.js`
- `ZaminexB/static/frontend/assets/SettingsPage-C35aE1Lw.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CSigLSrE.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BP9yJz2f.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BzoHRHtj.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-vwDXRL3P.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BrF1DAit.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-Dtwxqy_F.js`
- `ZaminexB/static/frontend/assets/TicketsPage-Cb48yflm.js`
- `ZaminexB/static/frontend/assets/YAxis-CTU93wpE.js`
- `ZaminexB/static/frontend/assets/archive-CDtqzxqp.js`
- `ZaminexB/static/frontend/assets/arrow-left-mkxlm4iJ.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-BqdZiSI3.js`
- `ZaminexB/static/frontend/assets/building-BxRadbrb.js`
- `ZaminexB/static/frontend/assets/chevron-up-ymzKqtLA.js`
- `ZaminexB/static/frontend/assets/circle-alert-D7eBSIQy.js`
- `ZaminexB/static/frontend/assets/clock-3-C4mwdVle.js`
- `ZaminexB/static/frontend/assets/clock-D8X2-yPU.js`
- `ZaminexB/static/frontend/assets/download-CDJqQ-LM.js`
- `ZaminexB/static/frontend/assets/eye-DDxTStXp.js`
- `ZaminexB/static/frontend/assets/funnel-3g7ahfeu.js`
- `ZaminexB/static/frontend/assets/grip-vertical-CSWn03LB.js`
- `ZaminexB/static/frontend/assets/history-sVL-RRGL.js`
- `ZaminexB/static/frontend/assets/image-C5iwb_eY.js`
- `ZaminexB/static/frontend/assets/layers-FarYgiNx.js`
- `ZaminexB/static/frontend/assets/leaflet-C0070uoB.js`
- `ZaminexB/static/frontend/assets/list-CvFOMV9J.js`
- `ZaminexB/static/frontend/assets/loader-circle-v5ga_Sv6.js`
- `ZaminexB/static/frontend/assets/mail-D3_Wf0XN.js`
- `ZaminexB/static/frontend/assets/main-6AkQUvqL.js`
- `ZaminexB/static/frontend/assets/message-square-COuyFsoF.js`
- `ZaminexB/static/frontend/assets/pageQuery-125OsaQL.js`
- `ZaminexB/static/frontend/assets/pen-ONDaCqzd.js`
- `ZaminexB/static/frontend/assets/phone-Ds6FXURo.js`
- `ZaminexB/static/frontend/assets/refresh-cw-OnGBt24R.js`
- `ZaminexB/static/frontend/assets/ruler-B8BCGsdu.js`
- `ZaminexB/static/frontend/assets/search-BTyIF37-.js`
- `ZaminexB/static/frontend/assets/send-twwztGnQ.js`
- `ZaminexB/static/frontend/assets/smartphone-CGmDslHr.js`
- `ZaminexB/static/frontend/assets/sparkles-Cc_dlKMg.js`
- `ZaminexB/static/frontend/assets/tag-6zPA-9Yg.js`
- `ZaminexB/static/frontend/assets/target-DX0o0939.js`
- `ZaminexB/static/frontend/assets/trash-2-B9MiKA2n.js`
- `ZaminexB/static/frontend/assets/upload-C9czQy-X.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-BByF91qr.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-BFz-USIx.js`
- `ZaminexB/static/frontend/assets/useRoles-B1EM8m_Z.js`
- `ZaminexB/static/frontend/assets/user-round-xbUCAlsj.js`
- `ZaminexB/static/frontend/assets/x-k9SS04XF.js`

حذف:

- `ZaminexB/static/frontend/assets/AIDescription-CJKtW6RJ.js`
- `ZaminexB/static/frontend/assets/ActionMenu-CvCApsUh.js`
- `ZaminexB/static/frontend/assets/AddConsultantPage-DZU9hX8R.js`
- `ZaminexB/static/frontend/assets/AddPropertyWizard-CNVV3N-5.js`
- `ZaminexB/static/frontend/assets/AdminDashboard-E8tSxz2R.js`
- `ZaminexB/static/frontend/assets/App-CUqCBpgU.js`
- `ZaminexB/static/frontend/assets/AreaChart-DmxoFmy-.js`
- `ZaminexB/static/frontend/assets/AttributesPage-BbPI4y_n.js`
- `ZaminexB/static/frontend/assets/Badge-BFm6Ha3P.js`
- `ZaminexB/static/frontend/assets/BulkActionBar-9EubwGiV.js`
- `ZaminexB/static/frontend/assets/CityCombobox-wCLC6tVS.js`
- `ZaminexB/static/frontend/assets/ConsultantAnalyticsSection-BD5bEAoK.js`
- `ZaminexB/static/frontend/assets/ConsultantCombobox-BvZH-8uT.js`
- `ZaminexB/static/frontend/assets/ConsultantDashboard-CJ5rzLUL.js`
- `ZaminexB/static/frontend/assets/ConsultantsPage-DGxW4QGJ.js`
- `ZaminexB/static/frontend/assets/CreateFollowUp-my8jzHHk.js`
- `ZaminexB/static/frontend/assets/CreatePropertyFileWizard-92jEMD2R.js`
- `ZaminexB/static/frontend/assets/CrmPages-4S2dXleb.js`
- `ZaminexB/static/frontend/assets/DistrictCombobox-BEhm2jtP.js`
- `ZaminexB/static/frontend/assets/DistrictsPage-5Tpeo8-y.js`
- `ZaminexB/static/frontend/assets/DynamicAttributeFields-Bd5EGXKq.js`
- `ZaminexB/static/frontend/assets/EditConsultantPage-DyfLRzTd.js`
- `ZaminexB/static/frontend/assets/EditPropertyWizard-BYZonL48.js`
- `ZaminexB/static/frontend/assets/EmptyChart-C76O5Q-i.js`
- `ZaminexB/static/frontend/assets/FollowUpsPage-DJtzomr7.js`
- `ZaminexB/static/frontend/assets/Input-DIcFsvrF.js`
- `ZaminexB/static/frontend/assets/JalaliDateInput-1iMzdJCq.js`
- `ZaminexB/static/frontend/assets/KpiCard-BWvDDiKN.js`
- `ZaminexB/static/frontend/assets/LocationSelect-BhFH7nDn.js`
- `ZaminexB/static/frontend/assets/LoginPage-DZ5sD5Y6.js`
- `ZaminexB/static/frontend/assets/MyProfilePage-Dn8rC3J4.js`
- `ZaminexB/static/frontend/assets/MyPropertiesPage-CJp9HfOO.js`
- `ZaminexB/static/frontend/assets/NotificationsRecordsPage-C16fBRBq.js`
- `ZaminexB/static/frontend/assets/PageHeader-1mXogLW1.js`
- `ZaminexB/static/frontend/assets/Pagination-DxpAa2Bv.js`
- `ZaminexB/static/frontend/assets/PieChart-Pt_kWf6l.js`
- `ZaminexB/static/frontend/assets/PropertiesPage-DieWMtpn.js`
- `ZaminexB/static/frontend/assets/PropertyCombobox-DG1urE7S.js`
- `ZaminexB/static/frontend/assets/PropertyDetail-DFFxnr_V.js`
- `ZaminexB/static/frontend/assets/PropertyDistributionMap-CUGLNjm0.js`
- `ZaminexB/static/frontend/assets/PropertyFileDetailPage-CNVTYz4q.js`
- `ZaminexB/static/frontend/assets/PropertyFileExplorer-CGvF1_x-.js`
- `ZaminexB/static/frontend/assets/PropertyFilesPage-BNcxTbq4.js`
- `ZaminexB/static/frontend/assets/PropertyMapPicker-CQDjdItK.js`
- `ZaminexB/static/frontend/assets/PropertyMarkerPopup-DbMtkbN7.js`
- `ZaminexB/static/frontend/assets/PropertyReportsPage-9By8K6KX.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFileDetailPage-nyE736VD.js`
- `ZaminexB/static/frontend/assets/PublicPropertyFilesPage-B1DSpDay.js`
- `ZaminexB/static/frontend/assets/RadarChart-Cu0ucqlq.js`
- `ZaminexB/static/frontend/assets/SelectField-G3fx8VH1.js`
- `ZaminexB/static/frontend/assets/SettingsPage-Cngzfk53.js`
- `ZaminexB/static/frontend/assets/StatusBadge-CQYpUfjA.js`
- `ZaminexB/static/frontend/assets/StatusChangeModal-BNP3vDHS.js`
- `ZaminexB/static/frontend/assets/TaskDetailModal-BgcNfTT3.js`
- `ZaminexB/static/frontend/assets/TaskRelatedLink-B9RLg2yE.js`
- `ZaminexB/static/frontend/assets/TasksWorkspacePage-BVAfRLZk.js`
- `ZaminexB/static/frontend/assets/ThemeModeSwitch-CPR6U91U.js`
- `ZaminexB/static/frontend/assets/TicketsPage-CoeVD-KX.js`
- `ZaminexB/static/frontend/assets/YAxis-CN4AlNih.js`
- `ZaminexB/static/frontend/assets/archive-DlMxzOND.js`
- `ZaminexB/static/frontend/assets/arrow-left-DHKV6tfA.js`
- `ZaminexB/static/frontend/assets/arrow-up-right-lND1fgag.js`
- `ZaminexB/static/frontend/assets/building-DNCLbhDf.js`
- `ZaminexB/static/frontend/assets/chevron-up-BMtQx9-o.js`
- `ZaminexB/static/frontend/assets/circle-alert-vZRxVCi8.js`
- `ZaminexB/static/frontend/assets/clock-3-D8lxN-e5.js`
- `ZaminexB/static/frontend/assets/clock-DwaXgWgT.js`
- `ZaminexB/static/frontend/assets/download-DlL8e3oc.js`
- `ZaminexB/static/frontend/assets/eye-fMrFMG8b.js`
- `ZaminexB/static/frontend/assets/funnel-DhUxMeOI.js`
- `ZaminexB/static/frontend/assets/grip-vertical-B86BYJ6E.js`
- `ZaminexB/static/frontend/assets/history-CWUlODLE.js`
- `ZaminexB/static/frontend/assets/image-CxVI8CJ4.js`
- `ZaminexB/static/frontend/assets/layers-2P9_WZZb.js`
- `ZaminexB/static/frontend/assets/leaflet-B03uZdvh.js`
- `ZaminexB/static/frontend/assets/list-DWO4dqHk.js`
- `ZaminexB/static/frontend/assets/loader-circle-CIjWqwgY.js`
- `ZaminexB/static/frontend/assets/mail-DbFDyvAd.js`
- `ZaminexB/static/frontend/assets/main-x_ggCYQI.js`
- `ZaminexB/static/frontend/assets/message-square-CVgC-SOc.js`
- `ZaminexB/static/frontend/assets/pageQuery-BFpCxk2I.js`
- `ZaminexB/static/frontend/assets/pen-B31-DBGZ.js`
- `ZaminexB/static/frontend/assets/phone-DGNohOBi.js`
- `ZaminexB/static/frontend/assets/refresh-cw-dXmSBhcy.js`
- `ZaminexB/static/frontend/assets/ruler-D5hSdzUO.js`
- `ZaminexB/static/frontend/assets/search-CfzmvxOW.js`
- `ZaminexB/static/frontend/assets/send-CPmnOJYP.js`
- `ZaminexB/static/frontend/assets/smartphone-EMqH0Vsl.js`
- `ZaminexB/static/frontend/assets/sparkles-CJ1zrddW.js`
- `ZaminexB/static/frontend/assets/tag-CXb_3L8F.js`
- `ZaminexB/static/frontend/assets/target-Cw7jDOE6.js`
- `ZaminexB/static/frontend/assets/trash-2-Cwo2TyD8.js`
- `ZaminexB/static/frontend/assets/upload-CEmyCEXw.js`
- `ZaminexB/static/frontend/assets/useAttributeSchema-8qivKXV0.js`
- `ZaminexB/static/frontend/assets/useLinkedRecord-DxU7ePaW.js`
- `ZaminexB/static/frontend/assets/useRoles-D8c6lZjF.js`
- `ZaminexB/static/frontend/assets/user-round-0dRaXSbv.js`
- `ZaminexB/static/frontend/assets/x-eRQl_hiQ.js`

ویرایش:

- `ZaminexB/static/frontend/.vite/build-sources.json`
- `ZaminexB/static/frontend/.vite/manifest.json`

نتیجه نهایی همین نوبت: مجموعه کامل فرانت ۶۰۵ آزمون در ۷۶ فایل موفق؛ lint/build نهایی و check پس از ساخت و diff-check نیز موفق.

تصحیح نهایی کاربر درباره ساعت صفر: کاربر تأیید کرد در کنترل AM/PM، ۱۲ AM را اشتباه انتخاب کرده بود؛ ۱۲ AM برابر ۰۰:۰۰ و ۱۲ PM برابر ۱۲:۰۰ است. بنابراین مورد گزارش‌شده فعلی خطای ذخیره ساعت اثبات‌شده نیست و داده قبلی تغییر نمی‌کند. رفع مستقل پاک‌شدن تاریخ هنگام ساعت ناقص و یکسان‌سازی نمایش/پیش‌نمایش ۲۴ساعته همچنان معتبر و آزموده است؛ آن اصلاح را علت ساعت صفر همین رکورد نسبت ندهید. این تصحیح فقط در همین سند و گزارش مرتبط ثبت شد و کد تازه‌ای تغییر نکرد.
