import { toast } from '../../../shared/lib/utils';
import {behaviorSummary} from '../lib/dealBehavior';
import { VersionedTermsFields } from "../components/VersionedTermsFields";
import { ContractRepresentations } from "../components/ContractRepresentations";
import { useErrorState } from "../../../shared/lib/useErrorState";
import {OwnershipTransferPanel, OwnershipSnapshot} from "../components/OwnershipTransferPanel";
import {ContractArticleEditor} from "../components/ContractArticleEditor";
import {ContractPartiesTable} from "../components/ContractPartiesTable";
import {financialArticleDocument,subjectArticleDocument,articleDocumentKey,contractSectionDocument} from "../lib/contractSourceValues";
import {RichTextContent} from "../../../shared/components/content/RichTextContent";
import {contractSectionLabel} from "../lib/contractLayout";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {Input} from "../../../shared/components/ui/Input";
import { FieldHint } from "../../../shared/components/ui/FieldHint";
import {contractPartyName,contractSignatureRequirement} from "../lib/commercialDomain";
import {ContractFamilySection} from "../components/ContractFamilySection";
import {RichTextEditor} from "../../../shared/components/content/RichTextEditor";
import type {RichDocument} from "../../../shared/components/content/richText";
import {PropertyDetailModal} from "../../properties/components/PropertyDetailModal";
import type {Role} from "../../../shared/lib/types";
import {ContractContactPicker} from "../components/ContractContactPicker";
import {AccessibleModal} from "../components/AccessibleModal";
import {PersonalCaseNameButton} from "../components/PersonalCaseNameButton";
import {ContractDetailsSection,ContractFields,ContractPartiesDetails,ContractPayments,type ContractPayment,type ContractIdentity} from "../components/ContractDetailsForm";
import {ContractReview} from "../components/ContractReview";
import {printCrmContent} from "../lib/printCrmContent";
import {contractSubject,registrationLabels} from "../lib/contractSubject";
import {usePageQuery} from "../../../shared/lib/pageQuery";
import {ActionError} from "../components/ActionError";
import {ImageOff,ChevronLeft,Info} from "lucide-react";
import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "../../../shared/components/ui/Badge";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { Tabs } from "../../../shared/components/ui/Foundation";
import { JalaliDateInput } from "../../../shared/components/ui/JalaliDateInput";
import { usePermissions } from "../../../shared/lib/permissions";
import { useContactChoice } from "../components/ContactChoice";
import { Btn, Card, Field, SearchBar, Shell, inputCls } from "../components/CrmUIKit";
import { post, postForm } from "../lib/crmApi";
import { useLoad } from "../lib/useCrmLoad";
import { apiFetch, apiErrorMessage, readJson } from "../../../shared/lib/apiClient";
import { contractFinancialSummary, contractMissingItems, formatFaMoney, formatFaNumber, validateContractTerms, type ContractRecord, type ContractTermsSchema } from "../lib/commercialDomain";
import type { CrmNavigate, Row } from "../types";

const CONTRACT_TABS = [
  { key: "info", label: "اطلاعات قرارداد" },
  { key: "parties", label: "طرفین" },
  { key: "subject", label: "موضوع قرارداد" },
  { key: "financial", label: "شرایط مالی" },
  { key: "general", label: "بندهای عمومی" },
  { key: "documents", label: "اسناد و پیوست‌ها" },
  { key: "review", label: "بازبینی نهایی" },
];

const CONTRACT_STATUS: Record<string, string> = {
  DRAFT: "پیش‌نویس",
  SIGNING: "در حال امضا",
  FINALIZED: "قطعی",
  CANCELLED: "لغوشده",
};



export function Contracts({ csrfToken, navigate, role, recordId }: { csrfToken: string; navigate: CrmNavigate; role: string; recordId?: string | null }) {
  const {chooseContact,chooseMatches,choiceDialog}=useContactChoice(csrfToken);
  const { can } = usePermissions();
  const canManageContracts = can("contract.manage");
  const canViewQueue = can("contract.view");
  const rangeQuery=usePageQuery();
  const [reportRange,setReportRange]=useState(()=>({from:rangeQuery.query.get("from")||"",to:rangeQuery.query.get("to")||""}));
  const [leaveOpen,setLeaveOpen]=useState(false);
  const [cancelOpen,setCancelOpen]=useState(false);
  const [cancelReason,setCancelReason]=useState("");
  const [search, setSearch] = useState("");
  const [groupByCase,setGroupByCase]=useState(false);
  const [newBuyerIdentity,setNewBuyerIdentity]=useState<Record<string,string>>({});
  const [existingBuyerContact,setExistingBuyerContact]=useState<Row|null>(null);
  const [showNewContact,setShowNewContact]=useState(false);
  const [contactPickerOpen,setContactPickerOpen]=useState(false);
  const [propertyPreviewOpen,setPropertyPreviewOpen]=useState(false);
  const [status,setStatus]=useState("");
  const [caseStatuses,setCaseStatuses]=useState<Record<string,string>>({});
  const [actionError,setActionError]=useErrorState("");
  const [tab, setTab] = useState("info");
  const [pendingTab,setPendingTab]=useState<string|null>(null);
  const [detailRecord,setDetailRecord]=useState<ContractRecord|null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(recordId ? String(recordId) : null);
  const reviewRef=useRef<HTMLDivElement>(null);
  const initialized=useRef<string>("");
  const [details,setDetails]=useState<Record<string,string>>({});
  const [payments,setPayments]=useState<ContractPayment[]>([]);
  const [paymentsDirty,setPaymentsDirty]=useState(false);
  const [identities,setIdentities]=useState<ContractIdentity[]>([]);
  const [contentDirtyTabs,setContentDirtyTabs]=useState<Record<string,boolean>>({});
  const contentDirty=Object.keys(contentDirtyTabs).length>0;
  function setContentDirty(value:boolean){setContentDirtyTabs(current=>value?{...current,[tab]:true}:{});}
  const [financialDirty,setFinancialDirty]=useState(false);
  const [ownershipDirty,setOwnershipDirty]=useState(false);
  const [finalizeOpen,setFinalizeOpen]=useState(false);
  const [ownershipReopenOpen,setOwnershipReopenOpen]=useState(false);
  const [ownershipReopenReason,setOwnershipReopenReason]=useState("");
  const [registration,setRegistration]=useState<Record<string,string>>({});
  const [subjectText,setSubjectText]=useState("");
  const [generalText,setGeneralText]=useState("");
  const [generalDocument,setGeneralDocument]=useState<RichDocument|undefined>();
  const [generalDirty,setGeneralDirty]=useState(false);
  const [articleDocuments,setArticleDocuments]=useState<Record<string,RichDocument>>({});
  const [articleChanges,setArticleChanges]=useState<Record<string,RichDocument>>({});
  const [financialDocument,setFinancialDocument]=useState<RichDocument|undefined>();
  const [financialDocumentDirty,setFinancialDocumentDirty]=useState(false);
  const [rebuildFinancialOpen,setRebuildFinancialOpen]=useState(false);
  const [paymentTerms,setPaymentTerms]=useState("");
  const [terms, setTerms] = useState<Record<string, unknown>>({});
  const [termErrors, setTermErrors] = useState<Record<string, string>>({});
  const [party, setParty] = useState({ contact: "", party_role: "" });
  const [amendment, setAmendment] = useState({ reason: "", effective_at: "" });
  const attachmentSequence=useRef(1);
  const [uploadFiles,setUploadFiles]=useState<Array<{id:number;file:File|null;description:string}>>([{id:0,file:null,description:""}]);
  const [uploadProgress,setUploadProgress]=useState("");
  
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSelectedId(recordId?String(recordId):null);
  }, [recordId]);

  const query = useMemo(() => {const params=new URLSearchParams({search:search.trim(),page_size:"100"});if(reportRange.from)params.set("from",reportRange.from);if(reportRange.to)params.set("to",reportRange.to);return `/crm/api/contracts/?${params}`;}, [search,reportRange]);
  const urls = useMemo(() => (canViewQueue ? [query] : []), [query, canViewQueue]);
  const gmUrls = useMemo(() => (canManageContracts && can("deal.view") ? ["/crm/api/deals/?stage=AGREED&page_size=100"] : []), [canManageContracts, can("deal.view")]);
  const { data, error, loading, reload } = useLoad([...urls, ...gmUrls], csrfToken);
  const contracts: ContractRecord[] = (data[query] || []) as ContractRecord[];
  const focusedDeal = rangeQuery.query.get("deal");
  const agreedDeals: Row[] = canManageContracts ? (data[gmUrls[0]] || []).filter((deal:Row)=>!deal.result_only && (!focusedDeal || String(deal.id) === focusedDeal)) : [];
  const linked = useLinkedRecord("/crm/api/contracts/", "contract", selectedId);
  useEffect(()=>{if(linked.record?.contract_number && String(linked.record.id)===selectedId)setDetailRecord(linked.record as ContractRecord);},[linked.record,selectedId]);
  const selected = (String(linked.record?.id) === selectedId ? linked.record : null) || (String(detailRecord?.id)===selectedId?detailRecord:null) || contracts.find((item) => String(item.id) === String(selectedId)) || null;
  const schema = (selected?.terms_schema as ContractTermsSchema|undefined)||null;
  const contentLocked=selected?.status==="CANCELLED" || selected?.status==="FINALIZED" || Boolean(selected?.parties?.some(party=>party.signature_status==="SIGNED"));


  useEffect(() => {
    if (!selected) {initialized.current="";return;}
    const initKey=`${selected.id}:${selected.details_schema?'detail':'list'}`;
    if(initialized.current===initKey || initialized.current===`${selected.id}:detail`)return;
    initialized.current=initKey;
    const initialDetails={...selected.details_defaults,...selected.contract_details};
    const titleOptions=selected.details_schema?.sections.find(section=>section.key==="property")?.fields.find(field=>field.key==="title_type")?.options;
    if(titleOptions&&initialDetails.title_type&&!Object.hasOwn(titleOptions,initialDetails.title_type))initialDetails.title_type="";
    setDetails(initialDetails);
    setArticleDocuments(selected.content_documents||{});setArticleChanges({});
    setFinancialDocument(selected.content_documents?.financial_article);setFinancialDocumentDirty(false);setRebuildFinancialOpen(false);
    setPayments(selected.payment_schedule||[]);setPaymentsDirty(false);
    const partyFields=selected.details_schema?.party_fields||[];
    setIdentities((selected.parties||[]).map(p=>({id:p.id,identity:Object.fromEntries(partyFields.map(f=>[f.key,String(p.identity_snapshot?.[f.key]??(f.key==='full_name'?p.contact_name:f.key==='phone'?p.identity_snapshot?.phones?.[0]||'':''))]))})));
    setContentDirty(false);setFinancialDirty(false);
    const initial:Record<string,unknown>={};
    for(const key of ["sale_price","deposit","monthly_rent"] as const)if(schema?.fields.some(field=>field.key===key) && selected[key]!==null && selected[key]!==undefined)initial[key]=selected[key];
    for(const field of schema?.fields || []) if(field.type === "boolean" && initial[field.key] == null) initial[field.key] = false;
    setTerms({...initial,...(selected.terms_snapshot||{})});
    setGeneralText(selected.general_terms_snapshot?.body||"");
    setGeneralDocument(selected.general_terms_snapshot?.body_document as RichDocument|undefined);
    setGeneralDirty(false);
    setRegistration(selected.registration_details||{});
    setSubjectText(selected.subject_text||contractSubject(selected.subject_property||selected.property_file_card||{},selected.registration_details||{},selected.deal_type_name||"ملک"));
    setPaymentTerms(selected.payment_terms||"");
    setUploadFiles([{id:attachmentSequence.current++,file:null,description:""}]);setUploadProgress("");
    setTermErrors({});
    setAmendment({ reason: "", effective_at: "" });
  }, [selected?.id, selected?.details_schema, selected?.version]);

  useEffect(()=>{
    if(!selected?.details_schema)return;
    if(selected.behavior?.ownership.enabled&&selected.ownership?.ready)setDetails(current=>({...current,ownership_share:String(selected.contract_details?.ownership_share||"")}));
    setIdentities(current=>{
      const added=(selected.parties||[]).filter(p=>!current.some(row=>row.id===p.id)).map(p=>({id:p.id,identity:Object.fromEntries(selected.details_schema!.party_fields.map(f=>[f.key,String(p.identity_snapshot?.[f.key]??(f.key==='full_name'?p.contact_name:f.key==='phone'?p.identity_snapshot?.phones?.[0]||'':''))]))}));
      const refreshed=current.filter(row=>(selected.parties||[]).some(p=>p.id===row.id)).map(row=>{const party=selected.parties?.find(p=>p.id===row.id);return selected.behavior?.ownership.enabled&&party?{...row,identity:{...row.identity,share:String(party.identity_snapshot?.share||"")}}:row;});
      return [...refreshed,...added];
    });
  },[selected?.parties,selected?.details_schema]);

  async function saveContentRows(rows:ContractIdentity[],financialOverride?:RichDocument,versionOverride?:number,articleOverride?:Record<string,RichDocument>){
    if(!selected)return null;
    const documents={...articleChanges,...(financialOverride||financialDocumentDirty?{financial_article:financialOverride||financialDocument}:{}),...articleOverride};
    return act(`/crm/api/contracts/${selected.id}/save_content/`,{...(Object.keys(documents).length?{content_documents:documents}:{}),...(paymentsDirty?{payment_schedule:payments}:{}),...(generalDirty?{general_terms:{title:selected.general_terms_snapshot?.title||"بندهای عمومی قرارداد",body:generalText,body_document:generalDocument||{}}}:{}),registration_details:details.title_type==="دستدارمی"?{}:registration,subject_text:selected.details_schema?.layout?.shared_articles?generatedSubjectText:subjectText,contract_details:details,party_details:rows,version:versionOverride??selected.version},"اطلاعات و متن قرارداد ذخیره شد.");
  }
  async function saveContent(){return saveContentRows(identities);}
  async function savePartyDetails(rows:ContractIdentity[]){
    const saved=await saveContentRows(rows);
    if(saved)setIdentities(rows);
    return saved;
  }
  function changeDetails(value:Record<string,string>){setDetails(value);setContentDirty(true);}
  function closeDetails(discard=false){if(!discard && (contentDirty||financialDirty||ownershipDirty)){setLeaveOpen(true);return;}setLeaveOpen(false);initialized.current="";setDetailRecord(null);setContentDirty(false);setFinancialDirty(false);setSelectedId(null);setActionError("");setTab("info");navigate("crm-contracts");}
  function statusFilter(rows:ContractRecord[],value:string,change:(value:string)=>void,label:string){return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{["",...Object.keys(CONTRACT_STATUS)].map(key=><button key={key} type="button" aria-pressed={value===key} onClick={()=>change(key)} className={`min-h-10 cursor-pointer rounded-full border px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${value===key?"border-primary bg-primary text-primary-foreground":"border-border bg-card text-muted-foreground hover:bg-secondary"}`}>{key?CONTRACT_STATUS[key]:"همه"} ({formatFaNumber(key?rows.filter(row=>row.status===key).length:rows.length)})</button>)}</div>;}
  function renderContract(item:ContractRecord){return <Card key={item.id} className="hover:border-primary"><button type="button" aria-label={`مشاهده قرارداد ${item.contract_number}`} className="flex w-full cursor-pointer items-center gap-4 rounded-lg text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={()=>{setSelectedId(String(item.id));setTab("info");setActionError("");navigate("crm-contracts",item.id);}}>{canManageContracts?<span className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-secondary">{item.property_file_card?.imageUrl?<img src={item.property_file_card.imageUrl} alt={item.property_title||"ملک قرارداد"} width={96} height={80} className="h-full w-full object-contain" loading="lazy"/>:<ImageOff size="1.375rem" aria-hidden="true"/>}</span>:null}<span className="min-w-0 flex-1 space-y-2"><strong className="block">{item.display_name||item.property_file_card?.title||item.property_title||item.contract_number}</strong><span className="block text-sm text-muted-foreground">قرارداد {item.contract_number}{item.inquiry_code?` · ${item.inquiry_code}`:""}</span>{item.contact_name?<span className="block text-sm text-muted-foreground">متقاضی: {item.contact_name}</span>:null}</span><Badge label={CONTRACT_STATUS[item.status] || "وضعیت نامشخص"} variant={item.status==="FINALIZED"?"success":item.status==="SIGNING"?"info":"muted"}/><ChevronLeft size="1.125rem" aria-hidden="true"/></button></Card>;}

  async function act(target: string, body: Row, success: string) {
    if(busy)return null;
    setBusy(true);setActionError("");
    try {
      const saved=await post(csrfToken, target, body);
      if(saved?.contract_number && saved?.id)setDetailRecord(saved as ContractRecord);
      if(target==="/crm/api/contracts/" && saved?.id){setSelectedId(String(saved.id));navigate("crm-contracts",saved.id);}
      if(target.endsWith('/save_content/')){setContentDirty(false);setGeneralDirty(false);setPaymentsDirty(false);setFinancialDocumentDirty(false);setArticleChanges({});}
      if(target.endsWith('/save_terms/'))setFinancialDirty(false);
      toast({type: 'success', message: success});
      await reload();
      linked.reload();
      return saved;
    } catch (errorValue) {
      setActionError(errorValue instanceof Error ? errorValue.message : "عملیات ناموفق بود.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function openNewBuyerForm(){
    const fields=selected?.details_schema?.party_fields||[];
    setNewBuyerIdentity(Object.fromEntries(fields.map(field=>[field.key,field.key==="person_type"?"NATURAL":""])));
    setExistingBuyerContact(null);
    setParty(current=>({...current,contact:"",party_role:selected?.details_schema?.default_add_role||""}));
    setShowNewContact(true);
  }

  async function createContractContact(){
    const fullName=(newBuyerIdentity.full_name||"").trim();
    if(!selected||busy||!fullName)return;
    setBusy(true);setActionError("");
    try{
      const phone=(newBuyerIdentity.phone||"").trim();
      const nationalCode=(newBuyerIdentity.national_code||"").trim();
      let matched=existingBuyerContact;
      if(!matched&&nationalCode){
        const response=await apiFetch(`/crm/api/contacts/national_code_matches/?national_code=${encodeURIComponent(nationalCode)}`,{},csrfToken);
        const rows=await readJson(response);
        if(!response.ok)throw new Error(apiErrorMessage(rows,"بررسی کد ملی ناموفق بود؛ دوباره تلاش کنید."));
        if(!Array.isArray(rows))throw new Error("پاسخ بررسی کد ملی معتبر نیست.");
        if(rows.length){
          matched=await chooseMatches(rows,{title:"این کد ملی قبلاً برای شخصی ثبت شده",description:"برای جلوگیری از ساخت کد ملی تکراری، همان شخص را انتخاب کنید. ثبت شخص جدید با این کد ملی ممکن نیست.",allowNew:false,requiredNationalCode:nationalCode})||null;
          if(!matched)return;
          setExistingBuyerContact(matched);
          setNewBuyerIdentity(current=>({...current,full_name:matched?.full_name||current.full_name,national_code:matched?.national_code||current.national_code,email:matched?.email||current.email,phone:matched?.phones?.find((item:Row)=>item.is_primary)?.phone||matched?.phones?.[0]?.phone||current.phone}));
          toast({type: 'success', message: `شخص موجود انتخاب شد؛ اطلاعات را بررسی کنید و دوباره «ذخیره اطلاعات و افزودن ${roleLabels[party.party_role]||"طرف"}» را بزنید.`});
          return;
        }
      }
      if(!matched&&phone){
        const phoneMatch=await chooseContact(phone);
        if(phoneMatch===undefined)return;
        if(phoneMatch){
          matched=phoneMatch;
          setExistingBuyerContact(matched);
          setNewBuyerIdentity(current=>({...current,full_name:matched?.full_name||current.full_name,national_code:matched?.national_code||current.national_code,email:matched?.email||current.email,phone:matched?.phones?.find((item:Row)=>item.is_primary)?.phone||matched?.phones?.[0]?.phone||current.phone}));
          toast({type: 'success', message: `شخص موجود انتخاب شد؛ اطلاعات را بررسی کنید و دوباره «ذخیره اطلاعات و افزودن ${roleLabels[party.party_role]||"طرف"}» را بزنید.`});
          return;
        }
      }
      const identity={...newBuyerIdentity,full_name:matched?.full_name||fullName,national_code:matched?.national_code||nationalCode,email:matched?.email||newBuyerIdentity.email||"",phone:matched?.phones?.find((item:Row)=>item.is_primary)?.phone||phone};
      const replaceExisting=false;
      const payload=matched?{contact:Number(matched.id),party_role:party.party_role,replace_existing:replaceExisting,identity}:{new_contact:{full_name:fullName,national_code:nationalCode,email:newBuyerIdentity.email||"",phones:phone?[{phone,label:"موبایل",is_primary:true}]:[]},identity,party_role:party.party_role,replace_existing:replaceExisting};
      const added=await post(csrfToken,`/crm/api/contracts/${selected.id}/parties/`,payload);
      setParty({...party,contact:String(added.contact)});setShowNewContact(false);setExistingBuyerContact(null);toast({type: 'success', message: matched?`شخص موجود به‌عنوان ${roleLabels[party.party_role]||"طرف"} این قرارداد ثبت شد.`:`اطلاعات عمومی شخص در اشخاص ذخیره و ${roleLabels[party.party_role]||"طرف"} به همین قرارداد افزوده شد.`});await reload();linked.reload();
    }catch(errorValue){setActionError(errorMessage(errorValue));}
    finally{setBusy(false);}
  }

  async function upload() {
    if(!selected||busy||!uploadFiles.length)return;
    const missing=uploadFiles.findIndex(row=>!row.file&&row.description.trim());
    if(missing>=0){setActionError(`برای پیوست ${(missing+1).toLocaleString('fa-IR')} فایل انتخاب کنید یا ردیف را حذف کنید.`);return;}
    const files=uploadFiles.filter(row=>row.file);
    if(!files.length)return;
    let uploaded=0;
    const attachments=[...(selected.attachments||[])];
    setBusy(true);setActionError('');
    try{
      for(const [index,row] of files.entries()){
        setUploadProgress(`در حال بارگذاری فایل ${(index+1).toLocaleString('fa-IR')} از ${files.length.toLocaleString('fa-IR')}`);
        const form=new FormData();form.set('file',row.file!);form.set('document_type',row.description.trim());
        const attachment=await postForm(csrfToken,`/crm/api/contracts/${selected.id}/add_attachment/`,form);
        attachments.push(attachment);setDetailRecord({...selected,attachments:[...attachments]});
        uploaded++;setUploadFiles(files.slice(uploaded));
      }
      toast({type: 'success', message: `${uploaded.toLocaleString('fa-IR')} پیوست قرارداد بارگذاری شد.`});
    }catch(errorValue){
      setActionError(`${uploaded?`${uploaded.toLocaleString('fa-IR')} فایل بارگذاری شد. `:''}${errorMessage(errorValue)} فایل‌های باقی‌مانده در فهرست انتخاب هستند؛ دوباره تلاش کنید.`);
    }finally{
      setUploadProgress('');
      if(uploaded){await reload();linked.reload();}
      setBusy(false);
    }
  }

  function errorMessage(value: unknown) {
    return value instanceof Error ? value.message : "خطای نامشخص";
  }

  function checkTerms(){
    const validation=validateContractTerms(schema,terms);
    setTermErrors(validation.errors);
    if(!validation.valid){setActionError("شرایط مالی کامل نیست؛ موارد ناقص را اصلاح کنید.");return false;}
    return true;
  }
  async function saveTerms(version?:number){
    if(!selected || !checkTerms())return null;
    return act(`/crm/api/contracts/${selected.id}/save_terms/`,{terms,payment_terms:paymentTerms,version:version??selected.version},"شرایط قرارداد ذخیره شد.");
  }

  const dirtyTabs={...contentDirtyTabs,...(financialDirty?{financial:true}:{})};
  function requestTab(next:string){
    if(busy || next===tab)return;
    if(dirtyTabs[tab]){setActionError("");setPendingTab(next);}else setTab(next);
  }
  async function saveAndChangeTab(){
    if(!pendingTab||busy)return;
    if(tab==="financial" && financialDirty && !checkTerms())return;
    let version=selected?.version;
    if(contentDirtyTabs[tab]){
      const saved=await saveContent();
      if(!saved)return;
      version=saved.version;
    }
    if(tab==="financial" && financialDirty){
      const saved=await saveTerms(version);
      if(!saved)return;
    }
    setTab(pendingTab);setPendingTab(null);
  }

  async function saveAndLeave(){
    if(ownershipDirty){setActionError("ابتدا درصدهای انتقال را از تب مالکیت‌ها ذخیره کنید.");return;}
    if(busy || (financialDirty && !checkTerms()))return;
    let version=selected?.version;
    if(contentDirty){const saved=await saveContent();if(!saved)return;version=saved.version;}
    if(financialDirty){const saved=await saveTerms(version);if(!saved)return;}
    closeDetails(true);
  }

  if (!canViewQueue) {
    return (
      <Shell title="قراردادها">
        <Card>دسترسی قرارداد، امضا و اصلاحیه فقط برای مدیر کل است.</Card>
      </Shell>
    );
  }

  const layoutSections=selected?.details_schema?.layout?.sections||[];
  const unitPriceField=layoutSections.filter(section=>section.placement==="financial").flatMap(section=>section.fields).find(field=>field.key==="sale_unit_price_rial");
  const sharedArticles=selected?.details_schema?.layout?.shared_articles;
  const sourceDocument=selected?.details_schema?.layout?.document;
  const financialArticleTitle=selected?.behavior?.ownership.enabled?"ثمن معامله و پرداخت":contractSectionLabel(selected?.details_schema?.layout?.financial_title||"شرایط مالی");
  const standardContractTabs=[
    ...CONTRACT_TABS.slice(0,3),
    {key:"financial",label:selected?.details_schema?.layout?.financial_title||"شرایط مالی"},
    ...layoutSections.filter(section=>!section.placement).map(section=>({key:section.key,label:section.title})),
    ...CONTRACT_TABS.filter(item=>["general","documents","review"].includes(item.key)),
  ];
  const baseContractTabs=sourceDocument?[
    CONTRACT_TABS[0],{key:"parties",label:contractSectionLabel(sourceDocument.party_title)},
    ...layoutSections.map(section=>({key:section.placement||section.key,label:contractSectionLabel(section.title)})),
    ...CONTRACT_TABS.filter(item=>["documents","review"].includes(item.key)),
  ]:standardContractTabs;
  const contractTabs=baseContractTabs.flatMap(item=>item.key==="parties"&&selected?.behavior?.ownership.enabled?[item,{key:"ownership",label:"مالکیت‌ها"}]:[item]);
  const roleLabels=selected?.details_schema?.party_roles||{};
  const newPartyRole=selected?.details_schema?.default_add_role||"";
  const newPartyLabel=roleLabels[newPartyRole]||"طرف قرارداد";
  const financialDraft=selected?{...selected,contract_details:details,terms_snapshot:terms,payment_schedule:payments,registration_details:registration,payment_terms:paymentTerms}:null;
  const generatedSubjectText=selected?contractSubject({...selected.subject_property,title_type:details.title_type,title_number:details.title_number,title_unique:details.title_unique,title_series:details.title_series,title_year:details.title_year,registry_area:details.registry_area,postal_code:details.postal_code},registration,selected.deal_type_name||"ملک"):"";
  const generatedFinancialDocument=financialDraft?financialArticleDocument(financialDraft):undefined;
  function rebuildFinancialDocument(){setFinancialDocument(generatedFinancialDocument);setFinancialDocumentDirty(true);setContentDirty(true);setRebuildFinancialOpen(false);}
  function changeArticle(key:string,document:RichDocument){setArticleDocuments(current=>({...current,[key]:document}));setArticleChanges(current=>({...current,[key]:document}));setContentDirty(true);}
  async function saveArticle(key:string,document:RichDocument){const saved=await saveContentRows(identities,undefined,undefined,{[key]:document});if(saved)setArticleDocuments(current=>({...current,[key]:document}));return saved;}
  const hasUnsaved=contentDirty||financialDirty||paymentsDirty||ownershipDirty;
  useEffect(()=>{
    if(!hasUnsaved)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[hasUnsaved]);
  const reviewFields=selected?.details_schema?.sections.flatMap(section=>section.fields)||[];
  const reviewGaps=(selected?.details_schema?.review_fields||[]).filter(key=>!selected?.contract_details?.[key]).map(key=>reviewFields.find(field=>field.key===key)?.label||key);
  const missing = selected ? contractMissingItems(selected, schema) : [];
  const requiredSignatures = selected ? (selected.parties || []).filter(item => contractSignatureRequirement(selected, item).required) : [];
  const signedCount = requiredSignatures.filter(item => item.signature_status === "SIGNED").length;
  const ownershipReady=!selected?.behavior?.ownership.enabled||Boolean(selected.ownership?.ready);
  const canFinalize = canManageContracts && selected && (selected.status === "DRAFT" || selected.status === "SIGNING") && missing.length === 0 && !hasUnsaved && ownershipReady;

  return (
    <Shell
      title={selectedId?"جزئیات قرارداد":canManageContracts?"قراردادها":"کارتابل قرارداد"}
      subtitle={canManageContracts ? "تنظیم شرایط، ثبت امضا و قطعی‌سازی فقط در اختیار مدیر کل است." : "در این کارتابل فقط شماره، مبلغ و وضعیت قرارداد نمایش داده می‌شود."}
      error={error}
      loading={loading && !Object.keys(data).length}
      onReload={reload}
    >
      {choiceDialog}
      {pendingTab?<AccessibleModal open title="ذخیره تغییرات این تب؟" onClose={()=>{if(!busy)setPendingTab(null);}} closeOnBackdrop={false}><div className="space-y-4"><p className="text-sm leading-7">در تب «{contractTabs.find(item=>item.key===tab)?.label}» تغییرات ذخیره‌نشده دارید. پیش از رفتن به تب بعدی ذخیره شوند؟ با ادامه بدون ذخیره، نوشته‌ها در فرم باقی می‌مانند.</p><ActionError message={actionError}/><div className="flex flex-wrap gap-2"><Btn disabled={busy} onClick={()=>{void saveAndChangeTab();}}>ذخیره و ادامه</Btn><Btn color="light" disabled={busy} onClick={()=>{setTab(pendingTab);setPendingTab(null);}}>ادامه بدون ذخیره</Btn><Btn color="light" disabled={busy} onClick={()=>setPendingTab(null)}>ماندن در تب</Btn></div></div></AccessibleModal>:null}
      {ownershipReopenOpen&&selected?<AccessibleModal open title="بازبینی انتقال و امضای مجدد" onClose={()=>{if(!busy)setOwnershipReopenOpen(false);}} closeOnBackdrop={false}><div className="space-y-4"><p className="text-sm leading-7">امضاهای قبلی همراه مشخصات طرف‌ها در تاریخچه حفظ می‌شوند و قرارداد به پیش‌نویس برمی‌گردد. پس از تنظیم درصدها، ثبت دوباره امضای همه طرف‌ها الزامی است. این اقدام مالکیت را تغییر نمی‌دهد.</p><label className="block text-sm" htmlFor="ownership-reopen-reason">دلیل بازبینی</label><textarea id="ownership-reopen-reason" className={`${inputCls} resize-none`} value={ownershipReopenReason} maxLength={2000} disabled={busy} onChange={event=>setOwnershipReopenReason(event.target.value)}/><ActionError message={actionError}/><div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy} onClick={()=>setOwnershipReopenOpen(false)}>انصراف</Btn><Btn disabled={busy||!ownershipReopenReason.trim()} onClick={async()=>{const saved=await act(`/crm/api/contracts/${selected.id}/ownership-reopen/`,{version:selected.version,reason:ownershipReopenReason},"قرارداد برای بازبینی برگشت؛ امضاهای قبلی در تاریخچه حفظ شدند.");if(saved)setOwnershipReopenOpen(false);}}>تأیید بازبینی و امضای مجدد</Btn></div></div></AccessibleModal>:null}
      {finalizeOpen&&selected?<AccessibleModal open title="تأیید قطعی‌سازی قرارداد" onClose={()=>{if(!busy)setFinalizeOpen(false);}} closeOnBackdrop={false}><div className="space-y-4"><p className="text-sm leading-7">قرارداد {selected.contract_number} قطعی می‌شود. {selected.behavior?behaviorSummary(selected.behavior, selected.content_history || []):"اثر قرارداد طبق نسخه ذخیره‌شده اعمال می‌شود."}</p>{selected.ownership?<OwnershipSnapshot ownership={selected.ownership}/>:null}<ActionError message={actionError}/><div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy} onClick={()=>setFinalizeOpen(false)}>بازگشت و بررسی</Btn><Btn disabled={busy||!canFinalize} onClick={async()=>{const saved=await act(`/crm/api/contracts/${selected.id}/finalize/`,{version:selected.version},selected.behavior?.ownership.enabled?"قرارداد قطعی، انتقال مالکیت ثبت و عرضه‌های قبلی پایان یافت.":"قرارداد قطعی شد.");if(saved)setFinalizeOpen(false);}}>تأیید و قطعی‌سازی قرارداد</Btn></div></div></AccessibleModal>:null}
      {cancelOpen && selected?<AccessibleModal open title="لغو پیش‌نویس قرارداد" onClose={()=>{if(!busy)setCancelOpen(false);}} closeOnBackdrop={false}><div className="space-y-4"><p className="text-sm leading-7">پیش‌نویس {selected.contract_number} لغو می‌شود و پرونده به همان مذاکره برمی‌گردد. قرارداد و سوابق آن حفظ می‌شوند؛ پس از توافق دوباره، قرارداد تازه ساخته می‌شود. تغییرات ذخیره‌نشده این فرم کنار گذاشته می‌شوند.</p><label className="block text-sm" htmlFor="contract-cancel-reason">دلیل لغو پیش‌نویس</label><textarea id="contract-cancel-reason" className={`${inputCls} min-h-28 w-full resize-none`} value={cancelReason} maxLength={2000} disabled={busy} onChange={event=>setCancelReason(event.target.value)}/><ActionError message={actionError}/><div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy} onClick={()=>setCancelOpen(false)}>انصراف</Btn><Btn color="danger" disabled={busy||!cancelReason.trim()} onClick={()=>{void (async()=>{const saved=await act(`/crm/api/contracts/${selected.id}/cancel_draft/`,{reason:cancelReason.trim(),version:selected.version},"پیش‌نویس لغو شد؛ مذاکره دوباره قابل ادامه است.");if(saved){setCancelOpen(false);setContentDirty(false);setFinancialDirty(false);setGeneralDirty(false);navigate("crm-deals",selected.deal);}})();}}>تأیید لغو و بازگشت به مذاکره</Btn></div></div></AccessibleModal>:null}
      {leaveOpen?<AccessibleModal open title="تغییرات قرارداد ذخیره نشده‌اند" onClose={()=>{if(!busy)setLeaveOpen(false);}}><div className="space-y-4"><p className="text-sm leading-7">با خروج از جزئیات، تغییرات ذخیره‌نشده کنار گذاشته می‌شوند. می‌توانید ذخیره کنید یا بدون ذخیره خارج شوید.</p><ActionError message={actionError}/><div className="flex flex-wrap gap-2"><Btn disabled={busy} onClick={()=>{void saveAndLeave();}}>ذخیره و خروج</Btn><Btn color="light" disabled={busy} onClick={()=>setLeaveOpen(false)}>بازگشت به فرم</Btn><Btn color="light" disabled={busy} onClick={()=>closeDetails(true)}>خروج بدون ذخیره</Btn></div></div></AccessibleModal>:null}
      {!selectedId?<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس شماره، متقاضی یا وضعیت…" flush />
        {canManageContracts ? <Badge label={`${formatFaNumber(agreedDeals.length)} مذاکرهٔ آمادهٔ قرارداد`} variant="info" /> : null}
      </div>:null}
      {linked.error ? <p role="alert" className="text-destructive">{linked.error}</p> : null}
      {linked.loading ? <p role="status">در حال دریافت اطلاعات…</p> : null}
      <ActionError message={cancelOpen?"":actionError}/>
      
      {!selectedId && canManageContracts && agreedDeals.length ? (
        <Card className="mb-4 space-y-2">
          <h2 className="font-bold">ساخت قرارداد از مذاکرهٔ توافق‌شده</h2>
          {focusedDeal?<p className="text-sm text-muted-foreground">آماده‌سازی قرارداد برای مذاکره انتخاب‌شده؛ ساخت فقط با انتخاب دکمه زیر انجام می‌شود.</p>:null}
          <div className="flex flex-wrap gap-2">
            {agreedDeals.map((deal) => (
              <Btn key={deal.id} color="light" disabled={busy} onClick={() => act("/crm/api/contracts/", { deal: deal.id }, "قرارداد ساخته شد.")}>
                {deal.inquiry_code} · {deal.property_file_title}
              </Btn>
            ))}
          </div>
        </Card>
      ) : null}
      <div>
        {!selectedId?<div className="space-y-3">
          {reportRange.from && reportRange.to?<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm bg-card"><span>قراردادهای ایجادشده از {new Date(`${reportRange.from}T12:00:00`).toLocaleDateString("fa-IR")} تا {new Date(`${reportRange.to}T12:00:00`).toLocaleDateString("fa-IR")}</span><Btn color="light" onClick={()=>{setReportRange({from:"",to:""});rangeQuery.update({from:null,to:null},true);}}>نمایش همه تاریخ‌ها</Btn></div>:null}
          {canManageContracts?<div role="group" aria-label="نمایش قراردادها" className="flex gap-2"><Btn color={!groupByCase?"primary":"light"} onClick={()=>setGroupByCase(false)}>همه</Btn><Btn color={groupByCase?"primary":"light"} onClick={()=>setGroupByCase(true)}>به تفکیک پرونده</Btn></div>:null}
          {canManageContracts && groupByCase?Array.from(new Set(contracts.map(item=>String(item.inquiry)))).map(id=>{const rows=contracts.filter(item=>String(item.inquiry)===id);const filter=caseStatuses[id]||"";const visible=rows.filter(item=>!filter||item.status===filter);return <section key={id} aria-label={`پرونده ${rows[0].inquiry_code}`} className="space-y-3 rounded-2xl border border-border p-3 bg-card"><h2 className="font-bold">{rows[0].contact_name} · {rows[0].inquiry_code} ({formatFaNumber(rows.length)} قرارداد)</h2>{statusFilter(rows,filter,value=>setCaseStatuses(current=>({...current,[id]:value})),`وضعیت قراردادهای پرونده ${rows[0].inquiry_code}`)}{visible.map(renderContract)}{!visible.length?<p className="text-sm text-muted-foreground">قراردادی با این وضعیت در این پرونده نیست.</p>:null}</section>;}):<>{statusFilter(contracts,status,setStatus,"وضعیت همه قراردادها")}{contracts.filter(item=>!status||item.status===status).map(renderContract)}{contracts.length && !contracts.some(item=>!status||item.status===status)?<p className="text-sm text-muted-foreground">قراردادی با این وضعیت نیست؛ فیلتر را تغییر دهید.</p>:null}</>}
          {!contracts.length && !loading && !error?<EmptyState title="قراردادی یافت نشد" description={canManageContracts?"از مذاکره توافق‌شده قرارداد بسازید.":"قراردادی در کارتابل شما نیست."}/>:null}
        </div>:null}
        {selectedId?<Card className="space-y-5">
          <Btn color="light" onClick={()=>closeDetails()}>بازگشت به قراردادها</Btn>
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-muted-foreground">{selected.contract_number}</div>
                  <h2 className="text-lg font-bold">{selected.display_name || selected.property_title || selected.contact_name || "قرارداد"}</h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canManageContracts && selected.status!=="CANCELLED"?<PersonalCaseNameButton kind="contracts" id={selected.id} code={selected.contract_number} name={selected.display_name} csrfToken={csrfToken} onChanged={async()=>{await reload();linked.reload();}}/>:null}
                  <Badge label={CONTRACT_STATUS[selected.status] || "وضعیت نامشخص"} variant={selected.status === "FINALIZED" ? "success" : "info"} />
                  <Btn color="light" onClick={() => navigate("crm-deals", selected.deal)}>پروندهٔ مذاکره</Btn>
                  {selected.can_cancel_draft?<Btn color="negative" disabled={busy} onClick={()=>{setCancelReason("");setActionError("");setCancelOpen(true);}}>لغو پیش‌نویس و بازگشت به مذاکره</Btn>:null}
                </div>
              </div>
                {selected.status === "CANCELLED" ? <div className="space-y-4"><div role="status" className="rounded-xl border p-4 bg-card"><p className="font-bold">این پیش‌نویس لغو شده و فقط قابل مشاهده است.</p><p className="mt-2 text-sm">دلیل: {selected.cancellation_reason}</p></div>{canManageContracts?<ContractReview contract={selected}/>:null}</div> : !canManageContracts ? (
                <dl className="grid gap-2 rounded-xl border p-3 text-sm sm:grid-cols-2 bg-card">
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">مبلغ</dt><dd>{formatFaMoney(selected.sale_price)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">ودیعه</dt><dd>{formatFaMoney(selected.deposit)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">اجارهٔ ماهانه</dt><dd>{formatFaMoney(selected.monthly_rent)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">وضعیت</dt><dd>{CONTRACT_STATUS[selected.status] || "وضعیت نامشخص"}</dd></div>
                </dl>
              ) : (
                <>
                  <section className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4"><h3 className="font-bold">وضعیت و مراحل قرارداد</h3><ol className="grid grid-cols-3 gap-2 text-center text-sm">{Object.entries(CONTRACT_STATUS).filter(([key])=>key!=="CANCELLED").map(([key,label])=><li key={key} aria-current={selected.status===key?"step":undefined} className={`rounded-lg border p-3 ${selected.status===key?"border-primary bg-primary/10 font-bold":"border-border text-muted-foreground"}`}>{label}</li>)}</ol><div role="note" className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm leading-7"><Info aria-hidden="true" className="mt-1 size-5 shrink-0 text-primary"/><p><strong className="mb-1 block text-foreground">راهنمای تکمیل قرارداد</strong><span className="text-foreground">اطلاعات و شرایط را تکمیل کنید، در بازبینی نهایی امضاها را ثبت کنید و سپس قرارداد را قطعی کنید.</span></p></div></section>
                  <div className="space-y-3">
                    <div className="rounded-xl border border-border bg-card/50 p-3 [&_[role=tab]]:min-h-11 [&_[role=tab]]:rounded-xl [&_[role=tab]]:border [&_[role=tab]]:border-border [&_[role=tab][aria-selected=false]]:bg-secondary/60 [&_[role=tab][aria-selected=false]]:text-foreground [&_[role=tab][aria-selected=true]]:border-primary"><Tabs value={tab} tabs={contractTabs.map(item=>({...item,dirty:Boolean(dirtyTabs[item.key] || (item.key==="ownership"&&ownershipDirty))}))} onChange={requestTab} /></div>
                  </div>
                  <div hidden={tab !== "ownership"} className="space-y-4">
                  <ContractRepresentations contract={selected} busy={busy} locked={contentLocked||hasUnsaved} onSave={body=>act(`/crm/api/contracts/${selected.id}/representations/`,body,'نمایندگی ثبت شد.')}/>
                  {selected.behavior?.ownership.enabled&&selected.ownership?<OwnershipTransferPanel key={`${selected.id}-${selected.status}`} ownership={selected.ownership} ownershipPolicy={selected.behavior?.ownership} contractStatus={selected.status} version={selected.version} parties={selected.parties||[]} locked={contentLocked} busy={busy||contentDirty||financialDirty||paymentsDirty} onDirtyChange={setOwnershipDirty} sourceRoleLabels={roleLabels} onAddSource={async(contact,role)=>Boolean(await act(`/crm/api/contracts/${selected.id}/parties/`,{version:selected.version,contact,party_role:role},"مالک به واگذارکنندگان افزوده شد؛ درصدها را دوباره بررسی و ذخیره کنید."))} onSave={async (transfers,planVersion)=>Boolean(await act(`/crm/api/contracts/${selected.id}/ownership-plan/`,{version:planVersion,transfers},"درصدهای انتقال ذخیره شد؛ مالکیت با قطعی‌سازی فروش منتقل می‌شود."))}/>:null}
                  {selected.behavior?.ownership.enabled&&selected.status==="SIGNING"?<Btn color="light" disabled={busy||hasUnsaved} onClick={()=>{setOwnershipReopenReason("");setActionError("");setOwnershipReopenOpen(true);}}>بازبینی درصدها و امضای مجدد</Btn>:null}
                  </div>
                  {tab === "info" ? (
                    <div className="space-y-4"><dl className="grid gap-2 text-sm sm:grid-cols-2">
                      <div className="rounded-xl bg-secondary px-3 py-2">شماره: {selected.contract_number}</div>
                      <div className="rounded-xl bg-secondary px-3 py-2">وضعیت: {CONTRACT_STATUS[selected.status] || "وضعیت نامشخص"}</div>
                      <div className="rounded-xl bg-secondary px-3 py-2">درخواست: {selected.inquiry_code || "—"}</div>
                      <div className="rounded-xl bg-secondary px-3 py-2">ملک: {selected.property_title || "—"}</div>
                      <div className="rounded-xl bg-secondary px-3 py-2">نوع معامله: {selected.deal_type_name || "—"}</div>
                      <div className="rounded-xl bg-secondary px-3 py-2">نسخه: {formatFaNumber(selected.version)}</div>
                      <div className="rounded-xl bg-secondary px-3 py-2">قطعی‌سازی: {selected.finalized_at ? new Date(selected.finalized_at).toLocaleString("fa-IR") : "نشده"}</div>
                    </dl>
</div>
                  ) : null}
                  {tab === "parties" ? (
                    <div className="space-y-2">
                      {sharedArticles?.parties.body?<section className="rounded-xl border p-4 bg-card"><RichTextContent document={sharedArticles.parties.body_document} text={sharedArticles.parties.body}/></section>:null}
                      <ContractPartiesDetails key={selected.id} contract={selected} schema={selected.details_schema} identities={identities} locked={contentLocked} busy={busy} onSave={savePartyDetails} onRemove={async partyId=>Boolean(await act(`/crm/api/contracts/${selected.id}/remove-party/`,{party:partyId},"طرف قرارداد از همین قرارداد حذف شد؛ پرونده متقاضی تغییر نکرد."))}/>
                      {!contentLocked ? (
                        <section className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4">
                          <Btn color="light" disabled={busy||!newPartyRole} onClick={openNewBuyerForm}>افزودن {newPartyLabel}</Btn>
                        </section>
                      ) : null}
                      <AccessibleModal open={showNewContact} title={existingBuyerContact?`افزودن شخص موجود به قرارداد به‌عنوان ${roleLabels[party.party_role]}`:`افزودن ${roleLabels[party.party_role]||"طرف"}`} subtitle="مشخصات کامل را وارد کنید؛ اطلاعات عمومی شخص و نقش او در همین قرارداد با ذخیره ثبت می‌شوند." onClose={()=>{if(!busy)setShowNewContact(false);}} closeOnBackdrop={false}>
                        <div className="space-y-5">
                          {(selected.details_schema?.editable_roles?.length||0)>1?<Field label="نقش در همین قرارداد"><UnifiedSelect aria-label="نقش در همین قرارداد" value={party.party_role} onChange={event=>setParty(current=>({...current,party_role:event.target.value}))} className={inputCls}>{selected.details_schema?.editable_roles?.map(role=><option key={role} value={role}>{roleLabels[role]}</option>)}</UnifiedSelect></Field>:null}
                          <Btn color="light" disabled={busy} onClick={()=>setContactPickerOpen(true)}>انتخاب از اشخاص</Btn>
                          {existingBuyerContact?<p className="rounded-lg bg-secondary p-3 text-sm">شخص انتخاب‌شده: <strong>{existingBuyerContact.full_name}</strong> · این شخص در فهرست اشخاص ثبت است.</p>:null}
                          <p className="text-sm leading-6 text-muted-foreground">اگر کد ملی تکراری باشد، انتخاب همان شخص الزامی است. شماره موبایل مشترک را می‌توانید به شخص موجود وصل کنید یا شخص جدید بسازید.</p>
                          <ContractFields fields={(selected.details_schema?.party_fields||[]).filter(field=>!selected.behavior?.ownership.enabled||field.key!=="share")} values={newBuyerIdentity} onChange={value=>{if(existingBuyerContact&&["full_name","national_code","email","phone"].some(key=>value[key]!==newBuyerIdentity[key]))setExistingBuyerContact(null);setNewBuyerIdentity(value);}} locked={busy} groupRepresentation/>
                          <div className="flex flex-wrap gap-2"><Btn disabled={busy||!(newBuyerIdentity.full_name||"").trim()} onClick={createContractContact}>{existingBuyerContact?`افزودن شخص انتخاب‌شده به‌عنوان ${roleLabels[party.party_role]}`:`ذخیره اطلاعات و افزودن ${roleLabels[party.party_role]||"طرف"}`}</Btn><Btn color="light" disabled={busy} onClick={()=>setShowNewContact(false)}>انصراف</Btn></div>
                        </div>
                      </AccessibleModal>
                      <ContractContactPicker open={showNewContact&&contactPickerOpen} csrfToken={csrfToken} onClose={()=>setContactPickerOpen(false)} onSelect={person=>{
                        const fields=selected.details_schema?.party_fields||[];
                        const identity=Object.fromEntries(fields.map(field=>[field.key,""]));
                        for(const key of ["full_name","national_code","email"])identity[key]=String(person[key]||"");
                        identity.phone=person.phones?.find((phone:Row)=>phone.is_primary)?.phone||person.phones?.[0]?.phone||"";
                        identity.person_type=person.person_type||"";
                        setNewBuyerIdentity(identity);setExistingBuyerContact(person);setContactPickerOpen(false);
                      }}/>

                      {sourceDocument?<ContractPartiesTable contract={{...selected,parties:(selected.parties||[]).map(party=>({...party,identity_snapshot:identities.find(row=>row.id===party.id)?.identity||party.identity_snapshot}))}}/>:null}
                    </div>
                  ) : null}
                  {tab === "general"&&!sourceDocument?<section className="space-y-4 rounded-xl border p-4 bg-card"><h3 className="font-bold">{selected.general_terms_snapshot?.title||"بندهای عمومی قرارداد"}</h3><FieldHint className="mt-0">بندهای عمومی مربوط به نوع معامله را بررسی کنید. تغییر این متن فقط برای همین قرارداد ذخیره می‌شود.</FieldHint><RichTextEditor label="متن بندهای عمومی قرارداد" document={generalDocument} text={generalText} disabled={contentLocked} onChange={(doc,text)=>{setGeneralDocument(doc);setGeneralText(text);setGeneralDirty(true);setContentDirty(true);}}/>{!contentLocked?<Btn disabled={busy} onClick={saveContent}>ذخیره بندهای عمومی</Btn>:null}</section>:null}
                  {tab === "subject" ? (
                    <div className="space-y-4 text-sm">
                      <div className="rounded-xl bg-secondary px-3 py-2">نوع معامله: {selected.deal_type_name || "—"}</div>
                      <div className="rounded-xl bg-secondary px-3 py-2">نوع قرارداد: {selected.deal_type_name||"نامشخص"}</div>
                      {selected.property_title ? <div className="rounded-xl bg-secondary px-3 py-2">ملک: {selected.property_title}</div> : null}
                      {selected.subject_property?.id?<Btn color="light" onClick={()=>setPropertyPreviewOpen(true)}>مشاهده اطلاعات ملک و گزارش کارشناسی مبنای متن</Btn>:<p className="text-muted-foreground">اطلاعات ملک هنوز دریافت نشده است.</p>}
                      {propertyPreviewOpen&&selected.subject_property?.id?<PropertyDetailModal propertyId={selected.subject_property.id} csrfToken={csrfToken} role={role as Role} onClose={()=>setPropertyPreviewOpen(false)} navigate={navigate}/>:null}
                      <section className="space-y-3 rounded-xl border p-4 bg-card"><h3 className="font-bold">مشخصات سند در این قرارداد</h3><p className="text-muted-foreground">نوع و شماره سند را از روی سند وارد کنید؛ مشخصات ملک از کارشناسی خوانده می‌شود.</p>
                      <ContractFields fields={selected.details_schema?.sections.find(section=>section.key==="property")?.fields.filter(field=>["title_type","title_number","registry_area",...(details.title_type==="تک برگ"?["title_unique"]:[]),...(["تک برگ","دفترچه‌ای"].includes(details.title_type)?["title_series","title_year"]:[])].includes(field.key))||[]} values={details} onChange={changeDetails} locked={contentLocked}/>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {details.title_type!=="دستدارمی"?Object.entries(registrationLabels).map(([key,label])=><Field key={key} label={label}><input aria-label={label} value={registration[key]||""} maxLength={200} readOnly={contentLocked} onChange={event=>{setRegistration(current=>({...current,[key]:event.target.value}));setContentDirty(true);}} className={inputCls}/></Field>):null}
                        {selected.details_schema?.sections.find(section=>section.key==="property")?.fields.filter(field=>field.key==="postal_code").map(field=><Field key={field.key} label={field.label}><input aria-label={field.label} value={details[field.key]??""} inputMode="decimal" maxLength={500} readOnly={contentLocked} onChange={event=>changeDetails({...details,[field.key]:event.target.value})} className={inputCls}/></Field>)}
                      </div>
                      </section>
                      {!contentLocked&&!sourceDocument?<Btn color="light" onClick={()=>{setSubjectText(contractSubject({...selected.subject_property,title_type:details.title_type,title_number:details.title_number,title_unique:details.title_unique,title_series:details.title_series,title_year:details.title_year,registry_area:details.registry_area,postal_code:details.postal_code},registration,selected.deal_type_name||"ملک"));setContentDirty(true);}}>بازسازی متن از مشخصات ملک و سند</Btn>:null}
                      {layoutSections.filter(section=>section.placement==="subject"&&!sharedArticles).map(section=><ContractFamilySection showSave={!sourceDocument} hiddenFieldKeys={sharedArticles?section.fields.filter(field=>field.key==="title_number"||field.value_source?.startsWith("registry_")).map(field=>field.key):[]} key={section.key} section={section} details={details} onChange={changeDetails} locked={contentLocked} busy={busy} onSave={saveContent} contract={selected}/>)}
                      {sourceDocument&&!sharedArticles&&!contentLocked?<Btn disabled={busy} onClick={saveContent}>ذخیره موضوع و مشخصات ثبتی</Btn>:null}
                      {sharedArticles?layoutSections.filter(section=>section.placement==="subject").map(section=><section className="space-y-3 rounded-xl border p-4 bg-card" key={section.key}><h3 className="font-bold">اطلاعات تکمیلی موضوع قرارداد</h3><ContractFields fields={section.fields.filter(field=>!field.value_source&&!["area","land_area","address","property_type","usage","rooms","floor","built_year"].includes(field.key)&&!selected.details_schema?.sections.find(s=>s.key==="property")?.fields.some(common=>common.key===field.key))} values={details} onChange={changeDetails} locked={contentLocked||busy}/></section>):null}
                      {sharedArticles?<ContractArticleEditor label="متن موضوع قرارداد" generated={subjectArticleDocument({...selected,contract_details:details,registration_details:registration},generatedSubjectText)} document={articleDocuments.subject_article} locked={contentLocked} busy={busy} onChange={document=>changeArticle("subject_article",document)} onSave={document=>saveArticle("subject_article",document)}/>:null}
                      {!sourceDocument?<><Field label="متن موضوع قرارداد"><textarea aria-label="متن موضوع قرارداد" value={subjectText} readOnly={contentLocked} onChange={event=>{setSubjectText(event.target.value);setContentDirty(true);}} className={`${inputCls} resize-none`} rows={7}/></Field>
                      {!contentLocked?<><p className="leading-7 text-muted-foreground">پس از تغییر مشخصات ثبتی، متن را بازسازی یا دستی ویرایش کنید؛ سپس هر دو را با دکمه زیر ذخیره کنید.</p><Btn disabled={busy} onClick={saveContent}>ذخیره موضوع و مشخصات ثبتی</Btn></>:<p className="text-muted-foreground">پس از اولین امضا، موضوع و مشخصات ثبتی قابل ویرایش مستقیم نیستند.</p>}</>:null}


                    </div>
                  ) : null}
                  {tab === "financial" ? (
                    <div className="space-y-5">
                      <section aria-label={sharedArticles&&unitPriceField?"مبلغ معامله و قیمت متری":"مبالغ معامله"} className="space-y-4 rounded-xl border bg-card p-4">
                        <h3 className="font-bold">{sharedArticles&&unitPriceField?"مبلغ معامله و قیمت متری":"مبالغ معامله"}</h3>
                      {contentLocked ? (
                        <dl className="grid gap-2 text-sm sm:grid-cols-2">
                          {contractFinancialSummary(selected).map((row) => (
                            <div key={row.label} className="flex justify-between gap-2 rounded-xl bg-secondary px-3 py-2"><dt className="text-muted-foreground">{row.label}</dt><dd>{row.value}</dd></div>
                          ))}
                        </dl>
                      ) : (
                        <>
                          {Object.keys(selected.financial_defaults||{}).length ? <div className="space-y-2 rounded-xl bg-secondary p-3"><p className="text-sm leading-7 text-muted-foreground">پیشنهادهای فایل عرضه با شرایط نهایی قرارداد جدا هستند. پس از بررسی می‌توانید آن‌ها را به فرم توافق منتقل و سپس ذخیره کنید.</p><Btn color="light" disabled={busy} onClick={()=>{setTerms(previous=>({...selected.financial_defaults,...previous}));setFinancialDirty(true);}}>استفاده از پیشنهاد عرضه پس از بررسی</Btn></div> : null}
                          <VersionedTermsFields context="contract" fields={schema?.fields || []} values={terms} onChange={(key,value)=>{setTerms(previous=>({...previous,[key]:value}));setFinancialDirty(true);}} errors={termErrors}/>
                          {!schema?.fields?.length ? <p className="text-sm text-muted-foreground">تعریف شرایط برای این نسخهٔ نوع معامله ثبت نشده است.</p> : null}
                        </>
                      )}
                      {!contentLocked&&!sharedArticles?<Btn disabled={busy} onClick={()=>{void saveTerms();}}>ذخیرهٔ شرایط مالی</Btn>:null}
{sharedArticles&&unitPriceField?<div className="space-y-3 border-t pt-4"><ContractFields fields={[unitPriceField]} values={details} onChange={changeDetails} locked={contentLocked||busy}/><p className="text-xs text-muted-foreground">قیمت هر مترمربع به ریال وارد می‌شود؛ مبلغ کل معامله به تومان است.</p></div>:null}
                        <FieldHint>پس از ثبت اولین امضا، تغییر شرایط مالی ممکن نیست.</FieldHint>
                      </section>
                      {sharedArticles&&layoutSections.some(section=>section.placement==="financial"&&section.fields.some(field=>!field.value_source&&field.key!==unitPriceField?.key))?<section className="space-y-3 rounded-xl border p-4 bg-card"><h3 className="font-bold">اطلاعات تکمیلی بخش مالی</h3><ContractFields fields={layoutSections.filter(section=>section.placement==="financial").flatMap(section=>section.fields).filter(field=>!field.value_source&&field.key!==unitPriceField?.key)} values={details} onChange={changeDetails} locked={contentLocked||busy}/></section>:null}
                      {!sharedArticles?<section aria-label="شرح پرداخت" className="space-y-4 rounded-xl border bg-card p-4">
                        {contentLocked?<><h3 className="font-bold">نحوه پرداخت ثبت‌شده</h3><p className="whitespace-pre-wrap text-sm leading-7">{selected.payment_terms||"ثبت نشده"}</p></>:<><Field label="نحوه و شرایط پرداخت"><textarea aria-label="نحوه و شرایط پرداخت" value={paymentTerms} onChange={event=>{setPaymentTerms(event.target.value);setFinancialDirty(true);}} className={inputCls} rows={5} placeholder="شرح پرداخت نقدی، اقساط یا موعد پرداخت‌ها"/></Field>{!sharedArticles?<Btn disabled={busy} onClick={()=>{void saveTerms();}}>ذخیره نحوه پرداخت</Btn>:null}</>}
                      </section>:null}
                      {sourceDocument?<ContractPayments showSave={!sharedArticles} rows={payments} setRows={rows=>{setPayments(rows);setPaymentsDirty(true);setContentDirty(true);}} schema={selected.details_schema} locked={contentLocked} busy={busy} onSave={saveContent}/>:null}
                      {!selected.details_schema?.layout?.shared_articles?layoutSections.filter(section=>section.placement==="financial").map(section=><ContractFamilySection key={section.key} section={section} details={details} onChange={changeDetails} locked={contentLocked} busy={busy} onSave={saveContent} contract={selected}/>):null}
                      {sharedArticles?<section className="space-y-3 rounded-xl border p-4 bg-card"><h3 className="font-bold">متن ماده {financialArticleTitle}</h3><RichTextEditor label={`متن ماده ${financialArticleTitle}`} document={financialDocument||generatedFinancialDocument} text="" disabled={contentLocked||busy} onChange={document=>{setFinancialDocument(document);setFinancialDocumentDirty(true);setContentDirty(true);}}/>{!contentLocked?<><p className="text-sm leading-7 text-muted-foreground">متن از مادهٔ همین قالب، اطلاعات مالی و برنامه پرداخت‌ها ساخته می‌شود. بعد از ویرایش دستی یا ذخیره متن، تغییر مبالغ آن را خودکار عوض نمی‌کند؛ برای به‌روزرسانی از بازسازی استفاده کنید.</p><div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy} onClick={()=>financialDocument?setRebuildFinancialOpen(true):rebuildFinancialDocument()}>{selected.behavior?.ownership.enabled?"بازسازی متن ثمن از مبالغ و پرداخت‌ها":"بازسازی متن مالی از مبالغ و پرداخت‌ها"}</Btn><Btn disabled={busy} onClick={async()=>{const document=financialDocument||generatedFinancialDocument;if(!document)return;let version=selected.version;if(financialDirty){const money=await saveTerms();if(!money)return;version=money.version;}const saved=await saveContentRows(identities,document,version);if(saved)setFinancialDocument(document);}}>{selected.behavior?.ownership.enabled?"ذخیره متن ماده ثمن":`ذخیره متن ${financialArticleTitle}`}</Btn></div></>:null}<AccessibleModal open={rebuildFinancialOpen} title={selected.behavior?.ownership.enabled?"بازسازی متن ثمن؟":"بازسازی متن مالی؟"} onClose={()=>setRebuildFinancialOpen(false)}><div className="space-y-4"><p>متن فعلی با متن ساخته‌شده از اطلاعات مالی و قالب همین قرارداد جایگزین شود؟ ویرایش‌های دستی متن کنار گذاشته می‌شوند.</p><div className="flex gap-2"><Btn onClick={rebuildFinancialDocument}>بازسازی متن</Btn><Btn color="light" onClick={()=>setRebuildFinancialOpen(false)}>انصراف</Btn></div></div></AccessibleModal></section>:null}
                      {!sharedArticles&&selected.details_schema?.sections.some(section=>section.key==='financial' && section.fields.length)?<ContractDetailsSection section="financial" schema={selected.details_schema} details={details} setDetails={changeDetails} locked={contentLocked} busy={busy} onSave={saveContent}/>:null}
                    </div>
                  ) : null}
                  {layoutSections.filter(section=>!section.placement&&section.key===tab).map(section=><ContractFamilySection articleEditor={sharedArticles?<ContractArticleEditor label={`متن ${section.title}`} generated={contractSectionDocument(section,financialDraft||selected,details)} document={articleDocuments[articleDocumentKey(section)]} locked={contentLocked} busy={busy} onChange={document=>changeArticle(articleDocumentKey(section),document)} onSave={document=>saveArticle(articleDocumentKey(section),document)}/>:undefined} key={section.key} section={section} details={details} onChange={changeDetails} locked={contentLocked} busy={busy} onSave={saveContent} contract={selected}/>)}
                  {tab === "documents" ? (
                    <div className="space-y-2">
                      {(selected.attachments || []).map((item: Row) => (
                        <div key={item.id} className="space-y-1 rounded-xl border p-3 text-sm bg-card"><a href={item.file} className="block break-words text-primary underline" rel="noreferrer">{item.filename || "دریافت فایل قرارداد"}</a>{item.document_type?<p className="break-words text-muted-foreground">{item.document_type}</p>:null}</div>
                      ))}
                      {!(selected.attachments || []).length ? <p className="text-sm text-muted-foreground">فایلی بارگذاری نشده است.</p> : null}
                      {!contentLocked ? (
                        <form noValidate
                          onSubmit={(event) => { event.preventDefault(); void upload(); }}
                          className="grid gap-2 sm:grid-cols-3"
                        >
                          {uploadFiles.map((row,index)=><fieldset key={row.id} className="form-section space-y-3 rounded-xl border p-4 sm:col-span-3 bg-card"><legend className="px-2 text-sm font-bold">پیوست {(index+1).toLocaleString('fa-IR')}</legend><div className="grid items-end gap-x-4 gap-y-5 sm:grid-cols-2"><div className="space-y-1"><span className="block text-sm text-muted-foreground">فایل پیوست</span><input id={`contract-attachment-${row.id}`} name="file" type="file" aria-label={`فایل پیوست ${index+1}`} accept=".pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={busy} className="sr-only" onChange={event=>{const file=event.target.files?.[0]||null;setUploadFiles(current=>current.map(item=>item.id===row.id?{...item,file}:item));}}/><label htmlFor={`contract-attachment-${row.id}`} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border bg-secondary/40 px-3 py-2 text-sm"><span className="min-w-0 break-words">{row.file?.name||'فایل انتخاب نشده است'}</span><span className="shrink-0 text-primary">{row.file?'تغییر فایل':'انتخاب فایل'}</span></label></div><Field label="توضیح پیوست"><input aria-label={`توضیح پیوست ${index+1}`} value={row.description} maxLength={80} disabled={busy} onChange={event=>setUploadFiles(current=>current.map(item=>item.id===row.id?{...item,description:event.target.value}:item))} placeholder="مثلاً تصویر سند یا مدارک هویتی (تا ۸۰ نویسه)" className={inputCls}/></Field></div><Btn type="button" color="light" disabled={busy} aria-label={`حذف پیوست ${index+1} از فهرست`} onClick={()=>setUploadFiles(current=>current.filter(item=>item.id!==row.id))}>حذف ردیف</Btn></fieldset>)}
                          <FieldHint className="mt-0 sm:col-span-3">هر ردیف یک فایل با توضیح مستقل؛ حداکثر حجم هر فایل ۱۰ مگابایت.</FieldHint>
                          {uploadProgress?<p role="status" className="text-sm sm:col-span-3">{uploadProgress}</p>:null}
                          <div className="flex flex-wrap gap-2 sm:col-span-3"><Btn type="button" color="light" disabled={busy} onClick={()=>{const id=attachmentSequence.current++;setUploadFiles(current=>[...current,{id,file:null,description:''}]);}}>افزودن پیوست</Btn><Btn type="submit" disabled={busy||!uploadFiles.some(row=>row.file)}>بارگذاری پیوست‌ها</Btn></div>
                        </form>
                      ) : null}
                    </div>
                  ) : null}
                  {tab === "review" ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border p-3 bg-card">
                        <h3 className="font-bold">بازبینی پیش از امضا</h3>
                        <p className="mt-2 text-sm text-muted-foreground">خلاصه و چاپ فقط اطلاعات ذخیره‌شده را نشان می‌دهند. خالی بودن بندها، موضوع و مشخصات را پیش از امضا بررسی کنید.</p>
                        {!selected.subject_text&&!sourceDocument?<p className="text-sm text-amber-700 dark:text-amber-300">متن موضوع قرارداد ذخیره نشده است.</p>:null}
                        {!selected.general_terms_snapshot?.body&&!sourceDocument?<p className="text-sm text-amber-700 dark:text-amber-300">بندهای عمومی قرارداد ذخیره نشده‌اند.</p>:null}
                        {hasUnsaved?<p className="text-sm text-amber-700 dark:text-amber-300">ابتدا تغییرات ذخیره‌نشده را ثبت کنید.</p>:null}
                        {reviewGaps.length?<div className="mt-3 rounded-lg bg-secondary p-3"><h4 className="font-semibold">اطلاعاتی که هنوز نیاز به بررسی دارند</h4><p className="mt-1 text-sm leading-7">{reviewGaps.join('، ')}. موارد نامرتبط را با توجه به مدارک و نوع معامله بررسی کنید.</p></div>:null}
                        {missing.length ? (
                          <ul className="mt-2 space-y-1 text-sm text-amber-700 dark:text-amber-300">
                            {missing.map((item) => <li key={item}>• {item}</li>)}
                          </ul>
                        ) : <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">شرایط مالی و امضاهای لازم کامل‌اند؛ متن و مشخصات را نیز بازبینی کنید.</p>}
                        <p className="mt-2 text-xs text-muted-foreground">{formatFaNumber(signedCount)} از {formatFaNumber(requiredSignatures.length)} امضای لازم ثبت شده است.</p>
                      </div>
                      <div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy||hasUnsaved} onClick={async()=>{if(!reviewRef.current)return;setBusy(true);try{await printCrmContent(reviewRef.current,`قرارداد ${selected.contract_number}`);}catch(error){setActionError(errorMessage(error));}finally{setBusy(false);}}}>چاپ قرارداد با سربرگ</Btn></div>
                      <details className="rounded-xl border p-4 bg-card"><summary className="cursor-pointer font-bold">مشاهده متن کامل نسخه ذخیره‌شده</summary><div ref={reviewRef} className="mt-4"><ContractReview contract={selected}/></div></details>
                      <div className="space-y-2">
                        {(selected.parties || []).map((item) => (
                          <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 text-sm bg-card">
                            <span>{contractPartyName(item)} · {roleLabels[item.party_role] || "طرف قرارداد"}</span>
                            {item.signature_status === "SIGNED" ? <Badge label="امضا شده" variant="success" /> : !contractSignatureRequirement(selected,item).required ? <Badge label={contractSignatureRequirement(selected,item).message} variant="info" /> : (
                              <Btn color="light" disabled={busy||hasUnsaved||!ownershipReady} onClick={() => act(`/crm/api/contracts/${selected.id}/sign/`, { contract_party: item.id,version:selected.version }, "امضای دستی ثبت شد.")}>ثبت امضای دستی</Btn>
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Btn disabled={!canFinalize || busy} onClick={()=>{setActionError("");setFinalizeOpen(true);}}>قطعی‌سازی قرارداد</Btn>
                        <Btn color="light" onClick={() => navigate("crm-finance")}>مطالبهٔ کمیسیون</Btn>
                      </div>
                      <div className="space-y-2 border-t pt-3">
                        <h3 className="font-bold">اصلاحیه‌ها</h3>
                        {(selected.amendments || []).map((item: Row) => (
                          <div key={item.id} className="rounded-xl border p-2 text-sm bg-card">اصلاحیه {item.amendment_number} · {item.reason}</div>
                        ))}
                        {selected.status === "FINALIZED" ? (
                          <>
                            <Field label="دلیل اصلاحیه"><input value={amendment.reason} onChange={(event) => setAmendment({ ...amendment, reason: event.target.value })} className={inputCls} /></Field>
                            <JalaliDateInput
                              label="تاریخ اثر"
                              value={amendment.effective_at}
                              onChange={(value) => setAmendment({ ...amendment, effective_at: value })}
                            />
                            <Btn
                              color="light"
                              disabled={!amendment.reason.trim() || !amendment.effective_at || busy}
                              onClick={() => act(`/crm/api/contracts/${selected.id}/amendments/`, { reason: amendment.reason.trim(), effective_at: amendment.effective_at, new_terms_snapshot: selected.terms_snapshot || {} }, "اصلاحیه ثبت شد؛ سند قبلی بازنویسی نمی‌شود.")}
                            >
                              ثبت اصلاحیه
                            </Btn>
                          </>
                        ) : <p className="text-xs text-muted-foreground">اصلاحیه فقط پس از قطعی‌سازی قرارداد ثبت می‌شود.</p>}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">{linked.loading?"در حال دریافت قرارداد…":"اطلاعات قرارداد در دسترس نیست."}</p>
          )}
        </Card>:null}
      </div>
    </Shell>
  );
}
