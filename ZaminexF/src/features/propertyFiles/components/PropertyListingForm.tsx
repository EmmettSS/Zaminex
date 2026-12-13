import { useToastFeedback } from '../../../shared/lib/useToastFeedback';
import {useMarketingChannels, channelOptions} from "../../../shared/lib/marketingChannels";
import {listenForAppNavigation} from "../../../shared/lib/appNavigationGuard";
import React, {useEffect, useMemo, useRef, useState} from "react";
import {AlertTriangle} from "lucide-react";
import {UnifiedSelect} from "../../../shared/components/ui/UnifiedSelect";
import {useErrorState} from "../../../shared/lib/useErrorState";
import {AccessibleModal} from "../../crm/components/AccessibleModal";
import {Btn, Card, Field, inputCls} from "../../crm/components/CrmUIKit";
import {VersionedTermsFields, serializeTermValues, isMoneyField, type TermValue} from "../../crm/components/VersionedTermsFields";
import {post} from "../../crm/lib/crmApi";
import {useLoad} from "../../crm/lib/useCrmLoad";
import {listingTermsSchema, previewDealTypeChange, type DealTermsSchema, type DealTypeCatalogItem, type DealTypeChangePreview} from "../../crm/lib/supplyDomain";

export type ListingFormRecord = {
 id:number|string; title?:string; status?:string; deal_type?:number|null; dealType?:number|null;
 dealTypeVersion?:number|null; deal_type_version?:number|null; terms?:Record<string,TermValue>;
 termsSchema?:DealTermsSchema; description?:string; version?:number; publishChannel?:string; publish_channel?:string;
};
export type PropertyListingPayload = {deal_type:number;deal_type_version:number;terms:Record<string,unknown>;status:string;description:string;[key:string]:unknown};
export function PropertyListingForm({propertyId, propertyDistrictId, csrfToken="", editingListing, onSaved, onSubmit, onDealTypeChange, onDirtyChange, onBusyChange, prepareDraft=false, allowedDealTypeIds, onOpenExisting, children}: {
 propertyId:number|string;propertyDistrictId?:number|null;prepareDraft?:boolean;allowedDealTypeIds?:number[];onOpenExisting?:(id:number|string)=>void;csrfToken?:string;editingListing?:ListingFormRecord;onSaved?:()=>void;
 onSubmit?:(payload:PropertyListingPayload)=>Promise<void>;onDealTypeChange?:(id:string)=>void;onDirtyChange?:(dirty:boolean)=>void;onBusyChange?:(busy:boolean)=>void;children?:React.ReactNode;
}) {
 const channelState=useMarketingChannels(csrfToken);
 const [publishChannel,setPublishChannel]=useState(editingListing?.publishChannel||editingListing?.publish_channel||"WEBSITE");
 const propId=propertyId;
 const listingUrl=`/crm/api/properties/${propertyId}/listings/`;
 const coverageUrl="/crm/api/scopes/registration-options/";
 const listingLoad=useLoad([coverageUrl,"/crm/api/deal-types/", ...(editingListing ? [] : [listingUrl])],csrfToken,[propertyId]);
 const coverage=listingLoad.data[coverageUrl] as {restricted:boolean;ranges:{deal_type_ids:number[];district_ids:number[]}[]}|undefined;
 const coverageReady=typeof coverage?.restricted==="boolean" && Array.isArray(coverage.ranges);
 const dealTypes=((listingLoad.data["/crm/api/deal-types/"] || []) as DealTypeCatalogItem[]).filter(item=>item.is_active && item.published_version && (allowedDealTypeIds===undefined || allowedDealTypeIds.includes(Number(item.id))) && coverageReady && (!coverage!.restricted || coverage!.ranges.some(range=>range.deal_type_ids.includes(Number(item.id)) && propertyDistrictId!=null && range.district_ids.includes(propertyDistrictId))));
 const propertyListings=(listingLoad.data[listingUrl] || []) as ListingFormRecord[];
 const [busy,setBusy]=useState(false);
 const submitting=useRef(false);
 const allowNavigation=useRef(false);
 const [formError,setFormError]=useErrorState("");
 const setFeedback=useToastFeedback();
 const [dirty,setDirty]=useState(false);
 const [leaveAction,setLeaveAction]=useState<(()=>void)|null>(null);
 useEffect(()=>{onDirtyChange?.(dirty);},[dirty,onDirtyChange]);
 useEffect(()=>{onBusyChange?.(busy);},[busy,onBusyChange]);
 useEffect(()=>{
   if(!dirty&&!busy)return;
   const stop=listenForAppNavigation(proceed=>{if(allowNavigation.current){proceed();return;}if(!submitting.current)setLeaveAction(()=>proceed);});
   const unload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
   window.addEventListener("beforeunload",unload);
   return()=>{stop();window.removeEventListener("beforeunload",unload);};
 },[dirty,busy]);
  const [selectedDealTypeId, setSelectedDealTypeId] = useState<string>(String(editingListing?.dealType ?? editingListing?.deal_type ?? ""));
  const [pendingDealTypeId, setPendingDealTypeId] = useState<string>("");
  const [dealTypePreview, setDealTypePreview] = useState<DealTypeChangePreview | null>(null);
  const [listingTerms, setListingTerms] = useState<Record<string, TermValue>>(editingListing?.terms || {});
  const [selectedDealVersionId, setSelectedDealVersionId] = useState(String(editingListing?.dealTypeVersion ?? editingListing?.deal_type_version ?? ""));
  const [listingStatus, setListingStatus] = useState<"DRAFT" | "ACTIVE" | "PAUSED">((editingListing?.status || "DRAFT") as "DRAFT" | "ACTIVE" | "PAUSED");
  const [publishRequest, setPublishRequest] = useState<{ id?: number | string; dealType?: number | string } | null>(null);
  const [listingDescription, setListingDescription] = useState(editingListing?.description || "");

  useEffect(()=>{onDealTypeChange?.(selectedDealTypeId);},[selectedDealTypeId,onDealTypeChange]);
  const currentDealType = useMemo(
    () => dealTypes.find((d) => String(d.id) === String(selectedDealTypeId)) || null,
    [dealTypes, selectedDealTypeId],
  );
  const selectedExistingListing = editingListing || propertyListings.find(item => String(item.dealType ?? item.deal_type) === selectedDealTypeId && item.status !== "ARCHIVED");
  const currentVersionId = selectedExistingListing?.dealTypeVersion ?? selectedExistingListing?.deal_type_version ?? (selectedDealVersionId || currentDealType?.published_version?.id);
  const currentSchema: DealTermsSchema | null = listingTermsSchema(currentDealType, currentVersionId, selectedExistingListing?.termsSchema);
  useEffect(()=>{
    if(channelState.loading||channelState.error) return;
    const previous=selectedExistingListing?.publishChannel||selectedExistingListing?.publish_channel;
    const choices=channelOptions(channelState.rows,"publish",previous);
    if(!choices.some(row=>row.code===publishChannel)) setPublishChannel(choices.find(row=>row.code==="WEBSITE")?.code||choices[0]?.code||"");
  },[channelState,selectedExistingListing,publishChannel]);
  const loadedListingKey = `${selectedExistingListing?.id || ""}:${selectedExistingListing?.version || ""}`;
  useEffect(() => {
    if (selectedExistingListing) {
      setPublishChannel(selectedExistingListing.publishChannel||selectedExistingListing.publish_channel||"WEBSITE");
      setListingTerms(selectedExistingListing.terms || {});
      setListingDescription(selectedExistingListing.description || "");
      setListingStatus((selectedExistingListing.status || "DRAFT") as "DRAFT"|"ACTIVE"|"PAUSED");
    }
  }, [loadedListingKey]);

  function handleDealTypeSelect(nextId: string) {
    allowNavigation.current=false;setDirty(true);
    setSelectedDealVersionId("");
    if (!selectedDealTypeId || !nextId || nextId === selectedDealTypeId) {
      setSelectedDealTypeId(nextId);
      setDealTypePreview(null);
      return;
    }
    const nextDeal = dealTypes.find((d) => String(d.id) === String(nextId));
    const preview = previewDealTypeChange(
      currentSchema,
      listingTermsSchema(nextDeal || null),
      listingTerms,
    );
    if (preview.incompatibleFields.length > 0) {
      setPendingDealTypeId(nextId);
      setDealTypePreview(preview);
      return;
    }
    setSelectedDealTypeId(nextId);
    setListingTerms(preview.preservedTerms);
    setDealTypePreview(null);
  }

  function confirmDealTypeSwitch() {
    if (!pendingDealTypeId || !dealTypePreview) return;
    setSelectedDealTypeId(pendingDealTypeId);
    setListingTerms(dealTypePreview.preservedTerms);
    setPendingDealTypeId("");
    setDealTypePreview(null);
  }

  async function handleSaveListing(event?: React.FormEvent<HTMLFormElement>, confirmed = false) {
    event?.preventDefault();
    if (submitting.current) return;
    if (prepareDraft && selectedExistingListing) {
      setFormError("این نوع عرضه از قبل وجود دارد؛ ارجاع همان عرضه را مدیریت کنید.");
      return;
    }
    if (!coverageReady || !dealTypes.some(item=>String(item.id)===selectedDealTypeId)) {
      setFormError("نوع معامله باید با پوشش رنج شما و محله ملک منطبق باشد.");
      return;
    }
    if (!propId || !selectedDealTypeId) {
      setFormError("انتخاب نوع معامله الزامی است.");
      return;
    }
    if(channelState.loading||channelState.error||!publishChannel){setFormError(channelState.error||"یک کانال انتشار فعال انتخاب کنید.");return;}
    if (!currentSchema || !currentVersionId) {
      setFormError("شرایط مالی این نوع معامله تعریف نشده است؛ با مدیر سامانه تماس بگیرید.");
      return;
    }
    // Money terms are edited as digit strings so the field can group thousands while typing, the
    // same way the property-file wizard holds its prices; they go back to integers only here.
    const cleanTerms = serializeTermValues(currentSchema.fields, listingTerms);
    const missingRequired = (currentSchema?.fields || []).find(
      (field) => field.required && (
        cleanTerms[field.key] == null || cleanTerms[field.key] === "" ||
        (Array.isArray(cleanTerms[field.key]) && !(cleanTerms[field.key] as string[]).length)
      ),
    );
    if (missingRequired && !prepareDraft) {
      setFormError(`وارد کردن ${missingRequired.label} الزامی است.`);
      return;
    }
    const invalidAmount=currentSchema.fields.find(field=>isMoneyField(field) && cleanTerms[field.key]!=null && cleanTerms[field.key]!=="" && Number(cleanTerms[field.key])<=0);
    if(invalidAmount){setFormError(`مبلغ ${invalidAmount.label} باید بیشتر از صفر باشد.`);return;}
    if (!prepareDraft && listingStatus === "ACTIVE" && !confirmed) { setPublishRequest({}); return; }
    submitting.current=true;
    setBusy(true);
    setFormError("");
    setFeedback("");
    try {
      const payload = {
        deal_type: Number(selectedDealTypeId), deal_type_version: Number(currentVersionId),
        terms: cleanTerms, sale_price: cleanTerms.sale_price ?? null, deposit: cleanTerms.deposit ?? null,
        monthly_rent: cleanTerms.monthly_rent ?? null, description: listingDescription.trim(),
        publish_channel: publishChannel,
        status: prepareDraft ? "DRAFT" : listingStatus, ...(selectedExistingListing ? {version: selectedExistingListing.version} : {}),
      };
      if (onSubmit) await onSubmit(payload);
      else await post(csrfToken, `/crm/api/properties/${propId}/listings/`, payload);
      setPublishRequest(null);
      setFeedback(listingStatus === "DRAFT" ? "پیش‌نویس فایل عرضه ذخیره شد؛ هنوز در اکسپلور نمایش داده نمی‌شود." : "فایل عرضه ذخیره شد و نسخهٔ شرایط معامله ثبت گردید.");
      allowNavigation.current=true;
      setDirty(false);
      onSaved?.();
      listingLoad.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "ذخیرهٔ فایل عرضه ناموفق بود.");
    } finally {
      submitting.current=false;
      setBusy(false);
    }
  }

  const listingForm = (
<Card className="space-y-4">
            <h3 className="text-base font-bold text-foreground">شرایط فایل عرضه</h3>
            <p className="text-xs text-muted-foreground">پروندهٔ کارشناسی ملک مستقل است؛ مسئول فروش یا اجاره از ارجاع همان عرضه تعیین می‌شود.</p>
            {prepareDraft ? <p role="status" className="text-sm text-muted-foreground">نوع معامله را انتخاب و پیش‌نویس را ذخیره کنید؛ سپس در جزئیات عرضه، ارجاع را انجام دهید. تکمیل شرایط توسط مسئول عرضه انجام می‌شود.</p> : null}
            {children}
            {dealTypePreview ? (
              <div role="alert" className="space-y-2 rounded-xl border border-amber-500/45 bg-amber-500/10 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-foreground">
                  <AlertTriangle size="1rem" className="text-amber-600 dark:text-amber-400" />
                  <span>پیش‌نمایش تأثیر تغییر نوع معامله</span>
                </div>
                <p className="text-muted-foreground">
                  با تغییر نوع معامله، فیلدهای ناسازگار زیر بدون انتقال پنهان حذف می‌شوند:{" "}
                  <strong className="text-foreground">
                    {dealTypePreview.incompatibleFields.map((f) => f.label).join("، ")}
                  </strong>
                </p>
                <div className="flex gap-2">
                  <Btn type="button" onClick={confirmDealTypeSwitch}>
                    تأیید و تغییر نوع معامله
                  </Btn>
                  <Btn
                    type="button"
                    color="light"
                    onClick={() => {
                      setPendingDealTypeId("");
                      setDealTypePreview(null);
                    }}
                  >
                    انصراف
                  </Btn>
                </div>
              </div>
            ) : null}

            <form noValidate onSubmit={(event) => void handleSaveListing(event)} className="space-y-5">
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <Field label="نوع معامله (نسخهٔ منتشرشده)">
                  <UnifiedSelect
                    value={selectedDealTypeId}
                    disabled={Boolean(editingListing) || !coverageReady}
                    onChange={(e) => handleDealTypeSelect(e.target.value)}
                    className={inputCls}
                    required
                  >
                    <option value="">انتخاب نوع معامله</option>
                    {dealTypes.map((dt) => (
                      <option key={dt.id} value={String(dt.id)}>
                        {dt.display_name}
                      </option>
                    ))}
                  </UnifiedSelect>
                </Field>
                <Field label="کانال انتشار">
                  <UnifiedSelect value={publishChannel} onChange={event=>{setPublishChannel(event.target.value);setDirty(true);}} className={inputCls}>
                    <option value="">کانال انتشار را انتخاب کنید</option>
                    {channelOptions(channelState.rows,"publish",selectedExistingListing?.publishChannel||selectedExistingListing?.publish_channel).map(row=><option key={row.code} value={row.code}>{row.label}</option>)}
                  </UnifiedSelect>
                  {channelState.error&&<p role="alert" className="text-xs text-destructive">{channelState.error}</p>}
                </Field>
                <Field label="نسخه فرم عرضه">
                  <UnifiedSelect value={String(currentVersionId || "")} disabled={Boolean(editingListing)} onChange={event=> {
                    if (Object.values(listingTerms).some(value=>value !== "" && value != null)) {
                      setFormError("برای تغییر نسخهٔ فرم دارای اطلاعات، فایل تازه بسازید؛ اطلاعات فعلی حفظ شد.");
                      return;
                    }
                    setSelectedDealVersionId(event.target.value);
                  }} className={inputCls} aria-label="نسخه فرم عرضه">
                    <option value="">انتخاب نسخه</option>
                    {selectedExistingListing && !(currentDealType?.published_versions || []).some(version=>String(version.id) === String(currentVersionId)) ? <option value={String(currentVersionId)}>نسخهٔ ثبت‌شدهٔ فایل</option> : null}
                    {(currentDealType?.published_versions?.length ? currentDealType.published_versions : (currentDealType?.published_version ? [currentDealType.published_version] : [])).map(version=><option key={version.id} value={String(version.id)}>نسخه {version.version_number.toLocaleString("fa-IR")}</option>)}
                  </UnifiedSelect>
                  {selectedExistingListing ? <p className="mt-1 text-xs text-muted-foreground">فایل موجود با نسخه خودش ویرایش می‌شود.</p> : null}
                </Field>
                <Field label="وضعیت فایل عرضه">
                  <UnifiedSelect
                    value={prepareDraft ? "DRAFT" : listingStatus}
                    disabled={prepareDraft}
                    onChange={(e) => setListingStatus(e.target.value as "DRAFT" | "ACTIVE" | "PAUSED")}
                    className={inputCls}
                  >
                    <option value="ACTIVE">فعال (نمایش در اکسپلور)</option>
                    <option value="DRAFT">پیش‌نویس</option>
                    <option value="PAUSED">متوقف</option>
                  </UnifiedSelect>
                </Field>
              </div>

              {currentSchema ? (
                <div className="space-y-3 rounded-xl border p-3.5 bg-card">
                  <p className="text-xs leading-6 text-muted-foreground">این مقادیر پیشنهاد عرضه‌اند؛ شرایط نهایی قرارداد جداگانه ثبت و تأیید می‌شوند.</p>
                  {!currentSchema.fields.length ? <p className="text-xs text-muted-foreground">این نسخه شرایط اختصاصی عرضه ندارد.</p> : null}
                  <VersionedTermsFields fields={currentSchema.fields} values={listingTerms} onChange={(key,value)=>{allowNavigation.current=false;setDirty(true);setListingTerms(previous=>({...previous,[key]:value}));}}/>
                </div>
              ) : <p role="status" className="text-sm text-muted-foreground">
                {selectedDealTypeId ? "شرایط مالی این نوع معامله تعریف نشده است؛ با مدیر سامانه تماس بگیرید." : "برای وارد کردن مبالغ و شرایط مالی، ابتدا نوع معامله را انتخاب کنید."}
              </p>}

              <Field label="توضیحات عمومی فایل عرضه">
                <textarea
                  rows={2}
                  value={listingDescription}
                  onChange={(e) => setListingDescription(e.target.value)}
                  placeholder="توضیحات قابل نمایش برای معرفی و اکسپلور"
                  className={`${inputCls} resize-none`}
                />
              </Field>

              <div className="flex flex-wrap items-center justify-end gap-3">
                {prepareDraft && selectedExistingListing ? <><p className="text-sm">این نوع عرضه از قبل وجود دارد؛ ارجاع همان عرضه را مدیریت کنید.</p>{onOpenExisting ? <Btn type="button" onClick={()=>onOpenExisting(selectedExistingListing.id)}>مدیریت ارجاع عرضهٔ موجود</Btn> : null}</> : null}
                <Btn type="submit" disabled={busy || !selectedDealTypeId || (prepareDraft && Boolean(selectedExistingListing))}>
                  {busy ? "در حال ذخیره…" : prepareDraft ? "ایجاد پیش‌نویس برای ارجاع" : listingStatus === "DRAFT" ? "ذخیره پیش‌نویس" : listingStatus === "ACTIVE" ? "بررسی و انتشار" : "ذخیره فایل عرضه"}
                </Btn>
              </div>
            </form>
          </Card>
  );


 return <div className="space-y-4" onChangeCapture={()=>{allowNavigation.current=false;setDirty(true);}}>
 {listingLoad.error ? <div role="alert">{listingLoad.error}<Btn color="light" onClick={listingLoad.reload}>تلاش دوباره</Btn></div> : null}
 {listingLoad.loading ? <p role="status">در حال دریافت فرم عرضه…</p> : null}
 {formError ? <p role="alert" className="text-sm text-destructive">{formError}</p> : null}
 
 {listingLoad.loading ? null : !coverageReady ? <p role="alert">دسترسی ثبت عرضه دریافت نشد؛ اطلاعات را دوباره دریافت کنید.</p> : !dealTypes.length ? <p role="status">برای محله این ملک، نوع معامله‌ای در پوشش رنج فعال شما وجود ندارد.</p> : <fieldset disabled={busy} className="min-w-0 space-y-4">{listingForm}</fieldset>}
 <AccessibleModal open={leaveAction!==null} title="کنارگذاشتن تغییرات عرضه؟" onClose={()=>setLeaveAction(null)}>
  <p className="mb-4 text-sm">تغییرات ذخیره نشده‌اند. با خروج، ورودی‌های فعلی کنار گذاشته می‌شوند.</p>
  <div className="flex gap-2"><Btn color="light" onClick={()=>setLeaveAction(null)}>ادامه ویرایش</Btn><Btn color="danger" onClick={()=>{const proceed=leaveAction;setLeaveAction(null);allowNavigation.current=true;setDirty(false);proceed?.();}}>کنارگذاشتن و خروج</Btn></div>
 </AccessibleModal>
 <AccessibleModal open={publishRequest!==null} title="انتشار فایل عرضه" onClose={()=>{if(!busy)setPublishRequest(null);}}>
 <p className="mb-4 text-sm">این فایل پس از انتشار در اکسپلور برای کاربران دارای دسترسی قابل مشاهده می‌شود.</p>
 <div className="flex gap-2"><Btn color="light" disabled={busy} onClick={()=>setPublishRequest(null)}>انصراف</Btn><Btn disabled={busy} onClick={()=>void handleSaveListing(undefined,true)}>انتشار در اکسپلور</Btn></div>
 </AccessibleModal>
 </div>;
}
