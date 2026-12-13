# پیام‌های عملیاتی CRM — ۳ دسامبر ۲۰۲۶

خواسته: پیام‌های نتیجه و خطا در پایین فرم‌ها باقی نمانند؛ نمونه‌های هوش مصنوعی و شماره‌گذاری و موارد مشابه بررسی و اصلاح شوند.

قبل: چند صفحه state پیام موفقیت داشتند و متن در پایین فرم یا مودال چاپ می‌شد؛ تعدادی خطای محلی toast نداشتند. بعد: نتیجه عملیات از toast مشترک اعلام می‌شود، خروجی تکراری حذف شده، state خطا و نگهبان‌های retry/ورودی/مجوز حفظ‌اند. حالت‌های دائمی دریافت اطلاعات و کنترل retry و اعتبارسنجی مرتبط با خود فیلد همچنان جداگانه کار می‌کنند. این اصلاح ممیزی تضمین‌شده همه مسیرهای محصول نیست.

موارد مشترک: hook اعلان موفقیت بدون state نمایشی، hook خطای موجود برای تکرار خطا؛ aria-live صریح برای دسترسی پیام در مودال؛ خروجی toast در ورودی عمومی پیشنهادها؛ جلوگیری از دو toast متفاوت در خوانده‌شدن اعلان‌ها؛ جلوگیری از نمایش متن فنی لاتین در toast بارگذاری مشترک. داده کسب‌وکار، مجوز، قلمرو و payload عملیات تغییر نکرد.

## مسیر دقیق فایل‌ها

فهرست زیر فایل‌هایی است که در این نوبت نوشته شدند؛ دلیل فقط تغییر همین نوبت است، نه تغییرهای قدیمی موجود در آنها. import برخی آزمون‌ها هنگام تطبیق محیط تست جابه‌جا و سپس بازگردانده شد؛ سناریوهای آنها به این کار نسبت داده نمی‌شود. hash پس از تغییر در [manifest](data/toast-feedback-2026-12-03/source-manifest.json) است؛ این manifest شاهد وضعیت نهایی است و snapshot پیش‌تغییر نیست.

- `ZaminexF/src/shared/lib/useToastFeedback.ts` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/shared/components/ui/ToastContainer.tsx` — حفظ دسترسی live region هنگام بازبودن مودال
- `ZaminexF/src/shared/components/PasswordResetModal.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/shared/components/AdminPasswordChangeModal.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/shared/components/search/SearchPanel.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/shared/testing/renderWithToast.tsx` — محیط آزمون با خروجی واقعی پیام‌های پوسته
- `ZaminexF/src/shared/testing/renderWithPermissions.tsx` — محیط آزمون با خروجی واقعی پیام‌های پوسته
- `ZaminexF/src/main.tsx` — افزودن خروجی toast به ورودی عمومی پیشنهادها
- `ZaminexF/src/features/settings/components/AISettings.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/settings/components/NumberingSettings.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/settings/components/SystemNotificationsSettings.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/settings/components/CRMEntrySettings.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/settings/pages/SettingsPage.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/InlineSupplyEditor.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/ContractTemplatesManager.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/ContractSettingsManager.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/DealBehaviorManager.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/CommissionPolicies.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/InquiryShareLink.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/CasePanels.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/RangeRoutesPanel.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/DealMeetingActions.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/AssignmentDeadlineForm.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/StartNegotiationAction.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/CaseSupplyReferralsPanel.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/PropertyRequesterCard.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/DealVersionBuilder.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/ActionError.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/components/InquiryDealResult.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/ClosePropertyCaseAction.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/ViewingActions.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/OwnershipTransferPanel.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/NeedsDistrictPicker.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/CentralTermFieldForm.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/RuleConflictGroups.tsx` — اعلان خطا از hook مشترک، با حفظ state و کنترل مرتبط
- `ZaminexF/src/features/crm/components/AcceptPropertyLeadDialog.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/FinancePage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/InquiryRegisterPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/ViewingsPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/ContractsPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/IntroductionsPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/DealsPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/InquiriesPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/DealTypesPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/PipelinesPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/pages/ReviewsQueuePage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/lib/useCrmLoad.ts` — یک پیام بارگذاری؛ جلوگیری از toast خام یا تکراری و پیام فارسی برای خطای فنی
- `ZaminexF/src/features/propertyFiles/components/PropertyListingForm.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/propertyFiles/components/ListingIntroductionButton.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/propertyFiles/pages/RequestOffersPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/activity/pages/NotificationsRecordsPage.tsx` — انتقال پیام نتیجه عملیات به toast و حذف خروجی تکراری
- `ZaminexF/src/features/crm/contractPartyShare.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/beneficiarySummary.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/commissionPolicy.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/contactsLabels.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/otherSourceContracts.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/propertyActivityCards.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/contractPrint.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/PropertyRequesterCard.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/sharedContractArticles.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/financeClaimForm.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/inquiryRegistrationCoverage.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/commissionModes.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/viewingPrintSheet.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/richContractSection.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/contractArticleEditor.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/inquiryToolbar.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/caseRangeOwner.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/inquiryResponsibility.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/sharedContacts.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/nextStepContract.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/PropertyRegisterLead.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/AppraisalCompletionProgress.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/ruleHelp.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/inquiryIntakeRouting.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/contractRepresentation.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/PropertyAppraiserPicker.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/contractSettings.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/introductionStatusFilter.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/propertyVideoUpload.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/ruleConflictGroups.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/managerAppraisalEdit.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/contactsWorkspace.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/exactSaleSource.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/inquiryFilterPermissions.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/caseReferralsModal.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/needsRoutingEdit.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/inquiryApplicant.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/caseRangeField.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/inquiryFollowupLayout.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/relatedReadPermissions.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/inquiryContactDraftGuard.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/resultCommission.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/contractContactPicker.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/nextStep.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/supplyLifecycle.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/assignmentDeadline.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/inquiryGuidance.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/contactMobilePolicy.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/partyRoleCards.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/pipelinesToolbar.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/propertyCaseOverviewSupply.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/inquiryShare.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/closePropertyCase.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/commissionReceipt.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/contactRelatedAccess.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/persianInterface.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/pipelinesConsultant.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/dateConsistency.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/introductionPickerAccess.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/rangeRoutes.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/agreementContractDraft.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/manualIntroduction.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/introductionDealGroups.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/personalCaseName.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/caseSupplyReferrals.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/dealBehavior.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/crm/ownershipTransfer.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/matchDealTabs.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/sameTypeNeeds.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/NeedsEditorProgressive.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/InquiryDraftGuard.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/NeedsHistoricalPolicy.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/InquiryDealResult.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/NeedsEditorSelection.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/NeedsExtraFinancialLimits.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/NeedsDistrictPicker.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/NeedsEditorCoverage.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/components/NeedsEditorMoney.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/lib/useCrmLoad.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/crm/pages/CrmSettingsPage.ai.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/propertyFileListState.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/requestOffers.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/propertyFiles/supplyBulkIntroduction.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/propertyFiles/versionedWizard.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/supplyResponsibility.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/supplyRefresh.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/propertyListingForm.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/propertyFiles/propertyFilesExplore.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/titlePolicy.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/offerMediaGallery.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/explorerInquiryCopy.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/supplyEditMetadata.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/closedSupply.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/propertyFiles/explorerIntroductionState.runtime.test.tsx` — جابه‌جایی و بازگردانی import آزمون؛ سناریو تغییر نکرد
- `ZaminexF/src/features/activity/notificationsRecordsFilters.runtime.test.tsx` — آزمون با خروجی واقعی toast و تطبیق انتظار متن/نقش
- `ZaminexF/src/features/settings/components/AISettings.runtime.test.tsx` — رگرسیون خروجی toast، خطا/تلاش دوباره یا تکرار پیام پس از بستن
- `ZaminexF/src/features/settings/components/NumberingSettings.runtime.test.tsx` — رگرسیون خروجی toast، خطا/تلاش دوباره یا تکرار پیام پس از بستن
- `ZaminexF/src/features/settings/systemNotifications.runtime.test.tsx` — رگرسیون خروجی toast، خطا/تلاش دوباره یا تکرار پیام پس از بستن
- `ZaminexF/src/shared/lib/useToastFeedback.test.tsx` — رگرسیون خروجی toast، خطا/تلاش دوباره یا تکرار پیام پس از بستن

اسناد و شاهدها: همین گزارش، `docs/WORK-STATUS.fa.md`، `docs/DEVELOPER-HANDOFF.fa.md` و تمام فایل‌های `docs/data/toast-feedback-2026-12-03/`؛ فهرست دقیق فایل‌ها در artifacts.json ثبت می‌شود. هیچ تغییر قبلی مخزن، commit یا استقرار بیرونی به این اصلاح نسبت داده نشده است.

## بررسی و تحویل

۷۰/۷۰ آزمون متمرکز در ۱۰ فایل موفق: `final-focus-tests-2.log`؛ پیام واقعی در outlet، حفظ ورودی پس از خطا، retry، موفقیت، شکست کپی، خروجی اعلان و دسترسی toast در مودال بررسی شدند. آزمون تکرار پیام پس از بستن در hook تازه اجرا شد. ۴۷/۴۷ آزمون پنل/عرضه/hook در `final-panels-tests.log` موفق شد. ۹/۹ آزمون رنج در `final-ranges-tests.log` و ۲۲/۲۲ آزمون رفتار معامله در `final-behavior-tests.log` موفق‌اند.

بررسی گسترده‌تر ۴۱ فایل در `final-related-tests.log`: ۳۰۴ موفق و ۶ شکست. سه شکست ناشی از انتظار یک متن یکتا با حضور همزمان toast و صفحه بود؛ انتظارها برای پنل ارجاع، رنج و خطای پوشش عرضه به‌روز و جدا دوباره اجرا شدند. سه شکست دیگر باقی‌اند: انتخابگر رنج در `inquiryApplicant`، انتظار نمایش loading در `inquiryGuidance` و انتظار دکمه سیاست پذیرش در `PropertyRegisterPage`؛ برای این سه هیچ موفقیتی ادعا نمی‌شود و منطق آن مسیرها برای سبزکردن تست تغییر نکرد. کل suite سبز نیست. اجرای اولیه کل suite پیش از پایان تطبیق آزمون‌ها با کد ۱۳۰ قطع شد و شاهد تأیید نیست (`frontend-tests.log`).

lint و build نهایی موفق (`final-build.log`) با هشدار اندازه chunk؛ خروجی `ZaminexB/static/frontend/` و جمع‌آوری `ZaminexB/staticfiles/frontend/` در `assets.json` دارای hash هستند. جمع‌آوری در `collectstatic.log` ثبت شده. DB/schema/migration/config/dependency تغییر نکرد؛ مرورگر طبق دستور کاربر اجرا نشد، آزمون سرور/DB، restart، commit/push و استقرار بیرونی انجام نشد. برای انتقال منابع و build هماهنگ و collectstatic لازم است؛ migration لازم نیست. قدم کاربر تازه‌سازی کامل صفحه و بررسی دستی است.
