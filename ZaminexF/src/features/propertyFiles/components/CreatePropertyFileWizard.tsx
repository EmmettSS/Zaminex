import React, {useState} from "react";
import type {Page,Role,Property,PropertyFile,ConsultantItem} from "../../../shared/lib/types";
import {usePermissions} from "../../../shared/lib/permissions";
import {canOverrideTitle} from "../../../shared/lib/titlePolicy";
import {PropertyCombobox} from "../../../shared/components/ui/PropertyCombobox";
import {UnifiedSelect} from "../../../shared/components/ui/UnifiedSelect";
import {DynamicAttributeFields} from "../../../shared/components/ui/DynamicAttributeFields";
import {useAttributeSchema} from "../../../shared/lib/useAttributeSchema";
import {Btn,Field,inputCls} from "../../crm/components/CrmUIKit";
import {propertyFileReturnPage} from "../lib/propertyFileListState";
import {PropertyListingForm, type PropertyListingPayload, type ListingFormRecord} from "./PropertyListingForm";

/** Compatibility entry for old create/edit routes; the property-centred form owns terms and publication. */
export function CreatePropertyFileWizard({navigate,role,preselectedPropertyId,currentConsultantId,currentConsultant,consultants,properties,editingPropertyFile,onSubmit,isSubmitting,submitError,csrfToken}: {
 navigate:(page:Page,id?:string|number)=>void;role?:Role;preselectedPropertyId?:string;currentConsultantId?:string|null;
 currentConsultant?:any;consultants:ConsultantItem[];properties:Property[];editingPropertyFile?:PropertyFile;
 onSubmit:(payload:Record<string,any>,id?:string|null)=>Promise<{ok:boolean;data?:any}>;
 isSubmitting:boolean;submitError:string|null;csrfToken?:string;
}) {
 const {can}=usePermissions();
 const canEditTitle=canOverrideTitle(role);
 const [propertyId,setPropertyId]=useState(String(editingPropertyFile?.property||preselectedPropertyId||""));
 const [title,setTitle]=useState(editingPropertyFile?.title||"");
 const [priority,setPriority]=useState(String(editingPropertyFile?.priority||2));
 const [attributes,setAttributes]=useState<Record<string,unknown>>((editingPropertyFile as any)?.attributes||{});
 const [dealType,setDealType]=useState(String(editingPropertyFile?.dealType||""));
 const {schema,loading:schemaLoading}=useAttributeSchema("propertyFile",dealType,csrfToken);
 const [errors,setErrors]=useState<Record<string,string>>({});
 const selectedProperty=properties.find(item=>String(item.id)===propertyId);
 const allowed = editingPropertyFile ? can("listing.edit") && editingPropertyFile.can_edit_supply === true : can("listing.create") && can("property_file.assign") && selectedProperty?.can_manage_listings === true;
 const handleSave=async(payload:PropertyListingPayload)=>{
   if(!allowed) throw new Error("مجوز یا مسئولیت این عرضه تغییر کرده است؛ اطلاعات را تازه کنید.");
   const next:Record<string,string>={};
   if(schemaLoading) next.attributes="تا دریافت ویژگی‌های فایل صبر کنید.";
   for(const field of [...(schema?.fields||[]),...(schema?.facilities||[])]){
     const value=attributes[field.name];
     if(editingPropertyFile&&field.isRequired&&(value==null||value===""||Array.isArray(value)&&!value.length))next[field.name]=`تکمیل ${field.displayName} الزامی است.`;
   }
   setErrors(next);
   if(Object.keys(next).length)throw new Error("فیلدهای مشخص‌شده را تکمیل کنید؛ اطلاعات شما حفظ شده است.");
   const result=await onSubmit({...payload,...(canEditTitle && title.trim()?{title:title.trim()}:{}),property:Number(propertyId),priority:Number(priority),publishChannel:payload.publish_channel,dealType:payload.deal_type,dealTypeVersion:payload.deal_type_version,salePrice:payload.sale_price,monthlyRent:payload.monthly_rent,attributes},editingPropertyFile?String(editingPropertyFile.id):null);
   if(!result.ok)throw new Error(submitError||"فایل ذخیره نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.");
 };
 if(!editingPropertyFile && propertyId && !allowed || editingPropertyFile && !allowed) return <div className="mx-auto max-w-5xl space-y-4 p-6"><p role="alert">{editingPropertyFile?"ویرایش این عرضه به واگذاری معتبر و مجوز ویرایش نیاز دارد.":"ایجاد عرضه به مجوز و محدودهٔ ارجاع نیاز دارد؛ کارشناسی ملک به‌تنهایی دسترسی ایجاد نمی‌کند."}</p><Btn color="light" onClick={()=>navigate(propertyFileReturnPage(role))}>بازگشت به فایل‌ها</Btn></div>;
 return <div className="mx-auto max-w-5xl space-y-5 p-6">
   <div className="flex items-center justify-between"><h1 className="text-lg font-bold">{editingPropertyFile?"ویرایش فایل عرضه":"افزودن فایل عرضه"}</h1><Btn color="light" onClick={()=>navigate(propertyFileReturnPage(role))}>بازگشت به فایل‌ها</Btn></div>
   {!editingPropertyFile?<PropertyCombobox label="ملک" properties={properties.filter(item=>item.can_manage_listings===true)} value={propertyId} onChange={setPropertyId}/>:<p className="text-sm">ملک: {selectedProperty?.title||propertyId}</p>}
   {submitError?<p role="alert" className="text-sm text-destructive">{submitError}</p>:null}
   {propertyId?<PropertyListingForm key={`${propertyId}:${editingPropertyFile?.id||"new"}`} propertyId={propertyId} propertyDistrictId={selectedProperty?.districtId ?? editingPropertyFile?.property_detail?.district_id} allowedDealTypeIds={editingPropertyFile?undefined:selectedProperty?.supply_deal_type_ids||[]} prepareDraft={!editingPropertyFile} onOpenExisting={id=>navigate("property-file-detail",id)} csrfToken={csrfToken} editingListing={editingPropertyFile as unknown as ListingFormRecord} onSubmit={handleSave} onSaved={()=>navigate(propertyFileReturnPage(role))} onDealTypeChange={setDealType}>
    <fieldset disabled={isSubmitting} className="space-y-4 rounded-xl border border-border p-4">
     <legend className="px-2 text-sm font-bold">اطلاعات عرضه</legend>
     {canEditTitle?<Field label="عنوان فایل (اختیاری)"><input className={inputCls} placeholder="خالی بماند، عنوان خودکار استفاده می‌شود" value={title} onChange={event=>setTitle(event.target.value)}/></Field>:<p className="text-sm text-muted-foreground">عنوان فایل: {editingPropertyFile?.title || "خودکار از نوع معامله و عنوان ملک ساخته می‌شود."}</p>}
     <Field label="اولویت"><UnifiedSelect value={priority} onChange={event=>setPriority(event.target.value)}>{[["1","کم"],["2","عادی"],["3","بالا"],["4","فوری"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</UnifiedSelect></Field>
     <p className="text-sm text-muted-foreground">{editingPropertyFile?"مسئول عرضه فقط از بخش ارجاع همین عرضه تغییر می‌کند.":"پس از ذخیرهٔ پیش‌نویس، مسئول عرضه را در بخش ارجاع تعیین کنید؛ انجام کارشناسی ملک مسئول عرضه را تعیین نمی‌کند."}</p>
     <DynamicAttributeFields schema={schema} values={attributes} onChange={(name,value)=>setAttributes(current=>({...current,[name]:value}))} errors={errors} loading={schemaLoading}/>
    </fieldset>
   </PropertyListingForm>:<p role="status" className="text-sm text-muted-foreground">ملک را انتخاب کنید تا فرم عرضه نمایش داده شود.</p>}
 </div>;
}
