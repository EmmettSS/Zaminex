import { toast } from '../../../shared/lib/utils';
import { ArrowLeft, Plus, FileText, Layers3, UsersRound, ListFilter } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../app/components/ui/tabs";
import { listenForAppNavigation } from "../../../shared/lib/appNavigationGuard";
import { useCallback, useEffect, useRef, useState } from "react";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { FieldHint } from "../../../shared/components/ui/FieldHint";
import { usePermissions } from "../../../shared/lib/permissions";
import { useLoad } from "../lib/useCrmLoad";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { newIdempotencyKey, patch, post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls } from "../components/CrmUIKit";
import { DealVersionBuilder, type SaveVersionForm } from "../components/DealVersionBuilder";
import { CentralTermFieldForm } from "../components/CentralTermFieldForm";
import { AccessibleModal } from "../components/AccessibleModal";
import { dealTypeLabel } from "../lib/dealTypePresentation";
import { TYPE_LABELS, USAGE_LABELS, type BuilderVersion, type CentralField, type VersionUsage } from "../lib/dealFormBuilder";
import { DealBehaviorManager } from "../components/DealBehaviorManager";
import type { BehaviorRevision, BehaviorBase } from "../lib/dealBehavior";
import type { Row } from "../types";

const VERSIONS_URL = "/crm/api/deal-type-versions/";
const TYPES_URL = "/basics/api/deal-types/?all=1";
const BEHAVIORS_URL = "/crm/api/deal-behaviors/";
const REVISIONS_URL = "/crm/api/deal-behavior-revisions/";
const FIELDS_URL = "/basics/api/term-fields/?all=1";
const SECTIONS = [
  { key: "types", title: "انواع معامله", description: "مدیریت نوع معامله و فرم‌های آن", icon: FileText },
  { key: "behaviors", title: "نوع‌های پایه", description: "تعریف طرفین، امضا و نتیجهٔ معامله", icon: Layers3 },
  { key: "roles", title: "طرفین معامله", description: "تعریف نقش‌های قابل استفاده در معامله", icon: UsersRound },
  { key: "fields", title: "فیلدهای مشترک", description: "تعریف اطلاعات قابل استفاده در فرم‌ها", icon: ListFilter },
] as const;
type SettingsSection = typeof SECTIONS[number]["key"];
const STATUS_LABELS: Record<string, string> = { DRAFT: "پیش‌نویس", PUBLISHED: "منتشرشده", ARCHIVED: "بایگانی‌شده" };

export function DealTypes({ csrfToken, embedded = false }: { csrfToken: string; embedded?: boolean }) {
  const { can } = usePermissions();
  const canManage = can("dealtype.manage");
  const { data, error, loading, reload } = useLoad([VERSIONS_URL, TYPES_URL, FIELDS_URL, BEHAVIORS_URL, REVISIONS_URL], csrfToken);
  const [adopted, setAdopted] = useState<Record<number, BuilderVersion>>({});
  const versions = [...((data[VERSIONS_URL] || []) as BuilderVersion[]).filter(v => !adopted[v.id]), ...Object.values(adopted)].map(version => ({ ...version, deal_type_name: dealTypeLabel({ name: version.deal_type_name, id: version.deal_type }) }));
  useEffect(() => {
    const fetched = data[VERSIONS_URL] as BuilderVersion[] | undefined;
    if (!fetched) return;
    setAdopted(previous => {
      const next = Object.fromEntries(Object.entries(previous).filter(([, saved]) => {
        const current = fetched.find(item => item.id === saved.id);
        return !current || !current.updated_at || !saved.updated_at || current.updated_at < saved.updated_at;
      }));
      return Object.keys(next).length === Object.keys(previous).length ? previous : next;
    });
  }, [data]);
  const behaviorRevisions = (data[REVISIONS_URL] || []) as BehaviorRevision[];
  const behaviors = (data[BEHAVIORS_URL] || []) as BehaviorBase[];
  const [newBehavior, setNewBehavior] = useState("");
  const types = (data[TYPES_URL] || []) as Row[];
  const catalog = (data[FIELDS_URL] || []) as CentralField[];
  const [usage, setUsage] = useState<VersionUsage[]>([]);
  const [usageError, setUsageError] = useState("");
  const usageSequence = useRef(0);
  const refreshUsage = useCallback(async () => {
    const sequence = ++usageSequence.current; setUsage([]); setUsageError("");
    try {
      const response = await apiFetch(`${VERSIONS_URL}usage/`, { method: "GET", cache: "no-store" }, csrfToken);
      const body = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(body, "دریافت وضعیت استفاده انجام نشد."));
      if (!Array.isArray(body)) throw new Error("پاسخ وضعیت استفاده معتبر نیست.");
      if (sequence === usageSequence.current) setUsage(body);
    } catch (caught) { if (sequence === usageSequence.current) { setUsage([]); setUsageError(caught instanceof Error ? caught.message : "دریافت وضعیت استفاده انجام نشد."); } }
  }, [csrfToken]);
  useEffect(() => { if (canManage) void refreshUsage(); return () => { usageSequence.current += 1; }; }, [canManage, refreshUsage]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  
  const [mutationError, setMutationError] = useState("");
  const [fieldForm, setFieldForm] = useState<CentralField | "new" | null>(null);
  const [section, setSection] = useState<SettingsSection>("types");
  const [activeTypeId, setActiveTypeId] = useState<number | null>(null);
  const [createType, setCreateType] = useState(false);
  const [behaviorDirty, setBehaviorDirty] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null);
  const [typeEdit, setTypeEdit] = useState<Row | null>(null);
  const selected = versions.find(version => version.id === selectedId);
  const trackDirty = useCallback((value: boolean) => setDirty(value), []);
  useEffect(() => {
    if (!dirty && !behaviorDirty) return;
    return listenForAppNavigation(proceed => setPendingNavigation(() => proceed));
  }, [dirty, behaviorDirty]);
  function navigate(action: () => void) {
    if (behaviorDirty) { setMutationError("ابتدا تغییرهای رفتار را ذخیره یا با دکمه کنارگذاشتن پاک کنید."); return; }
    if (dirty) setPendingNavigation(() => action); else action();
  }
  function openType(id: number) {
    const entries = versions.filter(version => Number(version.deal_type) === id).sort((a, b) => b.version_number - a.version_number);
    const initial = entries.find(version => version.status === "PUBLISHED") || entries.find(version => version.status === "DRAFT") || entries[0];
    setActiveTypeId(id); setSelectedId(initial?.id ?? null);
  }
  function select(id: number) { if (id !== selectedId) navigate(() => { setSelectedId(id); }); }
  const trackBehaviorDirty = useCallback((value: boolean) => setBehaviorDirty(value), []);
  async function mutate(url: string, body: Row, method: "post" | "patch" = "post", success = "انجام شد.") {
    setBusy(true); setMutationError(""); 
    try { const result = await (method === "post" ? post : patch)(csrfToken, url, body); toast({type: 'success', message: success}); await reload(); return result; }
    catch (caught) { const text = caught instanceof Error ? caught.message : "عملیات انجام نشد."; setMutationError(text); throw caught; }
    finally { setBusy(false); }
  }
  const activeType = types.find(type => Number(type.id) === activeTypeId);
  const filtered = versions.filter(version => Number(version.deal_type) === activeTypeId);
  const filteredTypes = types.filter(type => dealTypeLabel(type).includes(search.trim()));
  const activeSection = SECTIONS.find(item => item.key === section)!;
  const SectionIcon = activeSection.icon;
  const focusedType = section === "types" && Boolean(activeType);
  return <Shell title="تنظیمات معاملات" subtitle="نوع معامله، پایه‌ها، نقش طرفین و فیلدهای فرم را از بخش مربوط مدیریت کنید." embedded={embedded} loading={loading && !Object.keys(data).length} error={error} onReload={async()=>{await Promise.all([reload(),refreshUsage()]);}}>
    <Tabs dir="rtl" value={section} activationMode="manual" onValueChange={value => { if (value !== section) navigate(() => { setSection(value as SettingsSection); setSelectedId(null); }); }}>
    
    {mutationError ? <p role="alert" className="mb-4 rounded-xl border border-destructive p-3 text-sm text-destructive">{mutationError}</p> : null}
    <TabsList aria-label="بخش‌های تنظیمات معاملات" className={`mb-4 grid h-auto w-full gap-2 rounded-none bg-transparent p-0 ${focusedType ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"}`}>
      {SECTIONS.map(({ key, title, description, icon: Icon }) => <TabsTrigger
        key={key} value={key} aria-label={title} aria-describedby={`deal-settings-description-${key}`} disabled={busy}
        className={`group h-full justify-start gap-3 whitespace-normal border border-border bg-card text-start text-foreground shadow-none hover:border-primary/50 hover:bg-surface-muted data-[state=active]:border-primary data-[state=active]:bg-primary/10 data-[state=active]:shadow-none dark:text-foreground dark:data-[state=active]:border-primary dark:data-[state=active]:bg-primary/10 ${focusedType ? "min-h-12 rounded-xl p-3" : "min-h-24 rounded-2xl p-4"}`}
      >
        <span className={`flex shrink-0 items-center justify-center rounded-xl bg-surface-muted text-muted-foreground group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground ${focusedType ? "size-8" : "size-10"}`}><Icon className="size-5" aria-hidden="true" /></span>
        <span className="min-w-0"><span className="block text-sm font-bold group-data-[state=active]:text-primary">{title}</span><span id={`deal-settings-description-${key}`} className={focusedType ? "hidden" : "mt-1 block text-xs font-normal leading-5 text-muted-foreground"}>{description}</span></span>
      </TabsTrigger>)}
    </TabsList>
    <TabsContent value={section} className="space-y-5">
    {!(section === "types" && activeType) ? <header className="flex items-center gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary"><SectionIcon className="size-6" strokeWidth={1.75} aria-hidden="true" /></span>
      <div><h2 className="text-lg font-bold">{activeSection.title}</h2><p className="mt-1 text-sm text-muted-foreground">{activeSection.description}</p></div>
    </header> : null}
    <div hidden={section !== "behaviors" && section !== "roles"}><DealBehaviorManager csrfToken={csrfToken} canManage={canManage} onPublished={() => void reload()} onDirty={trackBehaviorDirty} catalog={catalog} view={section === "roles" ? "roles" : "bases"}/></div>
    {section === "types" && !activeType ? <div className="space-y-4">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full max-w-md"><Field label="جست‌وجوی انواع معامله"><input type="search" className={inputCls} value={search} onChange={event => setSearch(event.target.value)} placeholder="نام نوع معامله" /></Field></div>
        {canManage ? <Btn disabled={busy} onClick={() => { setMutationError(""); setNewBehavior(""); setCreateType(true); }}>نوع معامله جدید</Btn> : null}
      </Card>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredTypes.map(type => {
          const entries = versions.filter(version => Number(version.deal_type) === Number(type.id));
          return <Card key={String(type.id)} className="flex min-w-0 flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileText className="size-5" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1"><h3 className="break-words text-base font-bold">{dealTypeLabel(type)}</h3><div className="mt-2"><Badge label={type.isActive === false ? "غیرفعال" : "فعال"} variant={type.isActive === false ? "muted" : "success"} dot /></div></div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">نسخه منتشرشده</dt><dd className="mt-1 font-semibold">{entries.filter(version => version.status === "PUBLISHED").length.toLocaleString("fa-IR")}</dd></div>
              <div><dt className="text-xs text-muted-foreground">پیش‌نویس</dt><dd className="mt-1 font-semibold">{entries.filter(version => version.status === "DRAFT").length.toLocaleString("fa-IR")}</dd></div>
            </dl>
            <div className="mt-auto flex justify-end border-t border-border pt-3"><Btn color="light" disabled={busy} onClick={() => openType(Number(type.id))}><span className="inline-flex items-center gap-2">مدیریت {dealTypeLabel(type)}<ArrowLeft className="size-4" aria-hidden="true" /></span></Btn></div>
          </Card>;
        })}
      </div>
      {!filteredTypes.length ? <Card><p className="py-5 text-sm text-muted-foreground">{search ? "نوع معامله‌ای با این نام پیدا نشد؛ نام دیگری جست‌وجو کنید." : "هنوز نوع معامله‌ای تعریف نشده است."}</p></Card> : null}
    </div> : null}
    {section === "types" && activeType ? <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-5"><div className="flex min-w-0 items-center gap-3"><Btn color="light" aria-label="بازگشت به انواع معامله" title="بازگشت به انواع معامله" disabled={busy} onClick={() => navigate(() => { setActiveTypeId(null); setSelectedId(null); })}><ArrowLeft className="size-4 rotate-180" aria-hidden="true"/></Btn><div><h2 className="break-words text-xl font-bold">{dealTypeLabel(activeType)}</h2><p className="mt-1 text-sm text-muted-foreground">مدیریت فیلدها و نمایش فرم معامله</p></div></div>{canManage ? <Btn color="light" disabled={busy || dirty} onClick={() => setTypeEdit(activeType)}>ویرایش نام و وضعیت</Btn> : null}</header> : null}
        {createType ? <AccessibleModal open title="نوع معامله جدید" onClose={() => { if (!busy) setCreateType(false); }}><form noValidate className="space-y-3" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); const label = String(form.get("display_name") || "").trim(); if (!label) { setMutationError("نام فارسی نوع معامله را وارد کنید."); return; } void mutate(`${VERSIONS_URL}create_deal_type/`, { display_name: label, behavior_revision: Number(form.get("behavior_revision")) }, "post", "نوع معامله ساخته شد.").then(result => { setCreateType(false); setActiveTypeId(Number(result.deal_type)); setSelectedId(Number(result.id)); }).catch(() => {}); }}>
          {mutationError ? <p role="alert" className="text-sm text-destructive">{mutationError}</p> : null}<Field label="نام فارسی نوع معامله"><input className={inputCls} name="display_name" /></Field>
          <Field label="نسخه منتشرشده نوع پایه"><UnifiedSelect className={inputCls} name="behavior_revision" value={newBehavior} onChange={event=>setNewBehavior(event.target.value)}><option value="">انتخاب نوع پایه</option>{behaviorRevisions.filter(r=>r.status==='PUBLISHED').map(r=><option key={r.id} value={r.id}>{behaviors.find(b=>b.id===r.behavior)?.display_name} · نسخه {r.version_number.toLocaleString('fa-IR')}</option>)}</UnifiedSelect></Field>
          <FieldHint>پایه، قواعد طرفین، امضا و نتیجه معامله را مشخص می‌کند. فرم و فیلدهای این نوع معامله را پس از ساخت می‌چینید.</FieldHint>{!behaviorRevisions.some(revision => revision.status === "PUBLISHED") ? <p className="text-sm text-muted-foreground">ابتدا در بخش نوع‌های پایه، یک پایه را تعریف و منتشر کنید.</p> : null}<div className="flex gap-2"><Btn type="submit" disabled={busy || dirty || !newBehavior}>ساخت نوع معامله</Btn><Btn color="light" disabled={busy} onClick={() => setCreateType(false)}>انصراف</Btn></div>
        </form></AccessibleModal> : null}
        {fieldForm ? <AccessibleModal open title={fieldForm === "new" ? "فیلد مشترک جدید" : `ویرایش فیلد ${fieldForm.label}`} onClose={() => { if (!busy) setFieldForm(null); }}><CentralTermFieldForm embedded key={fieldForm === "new" ? "new" : fieldForm.id} field={fieldForm === "new" ? undefined : fieldForm} busy={busy} onCancel={() => setFieldForm(null)} onSave={async body => { const isNew = fieldForm === "new"; await mutate(isNew ? "/basics/api/term-fields/" : `/basics/api/term-fields/${fieldForm.id}/`, body, isNew ? "post" : "patch", "تعریف مرکزی ذخیره شد؛ برای استفاده در نسخه، آن را از فهرست انتخاب کنید."); setFieldForm(null); }} /></AccessibleModal> : null}
        {section === "fields" ? <div className="space-y-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold">فیلدهای مشترک شرایط معامله</h2><FieldHint>فیلد را یک‌بار تعریف کنید و در فرم هر نوع معامله انتخاب کنید. کاربرد مالی در قواعد نوع پایه تعیین می‌شود.</FieldHint></div>{canManage ? <Btn disabled={busy} onClick={() => setFieldForm("new")}><Plus className="size-4" aria-hidden="true"/>تعریف فیلد تازه</Btn> : null}</div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{catalog.map(field => <Card key={field.id} className="flex min-w-0 flex-col gap-4"><div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileText className="size-5" aria-hidden="true"/></span><div className="min-w-0 flex-1"><h3 className="break-words text-base font-bold">{field.label}</h3><div className="mt-2"><Badge label={field.is_active ? "فعال" : "غیرفعال"} variant={field.is_active ? "success" : "muted"} dot/></div></div></div><dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-muted-foreground">نوع داده</dt><dd className="mt-1 font-semibold">{TYPE_LABELS[field.type]}</dd></div><div><dt className="text-xs text-muted-foreground">واحد</dt><dd className="mt-1 font-semibold">{field.unit || "بدون واحد"}</dd></div></dl><p className="text-xs leading-6 text-muted-foreground">{USAGE_LABELS[field.usage || "both"]}</p>{field.help_text ? <p className="break-words text-sm leading-7 text-muted-foreground">{field.help_text}</p> : null}{canManage ? <div className="mt-auto flex justify-end border-t border-border pt-3"><Btn color="light" disabled={busy} onClick={() => setFieldForm(field)}>ویرایش تعریف {field.label}</Btn></div> : null}</Card>)}</div>{!catalog.length ? <Card><p className="text-sm text-muted-foreground">هنوز فیلدی تعریف نشده است.</p></Card> : null}</div> : null}
        {section === "types" && activeType ? <div className="space-y-5">

          {selected ? <DealVersionBuilder key={selected.id} version={selected} versionControl={<div className="max-w-md"><Field label={`نسخهٔ فرمِ نوع معاملهٔ «${dealTypeLabel(activeType)}»`}><UnifiedSelect className={inputCls} disabled={busy} value={selectedId || ""} onChange={event => select(Number(event.target.value))}>{filtered.sort((a,b)=>b.version_number-a.version_number).map(version=><option key={version.id} value={version.id}>نسخهٔ {version.version_number.toLocaleString("fa-IR")} فرمِ نوع معاملهٔ «{dealTypeLabel(activeType)}» · {STATUS_LABELS[version.status]}</option>)}</UnifiedSelect></Field></div>} onRequestEdit={async()=>{
            setUsage([]); setUsageError("");
            try {
              const responses=await Promise.all([apiFetch(`${VERSIONS_URL}${selected.id}/`,{method:"GET",cache:"no-store"},csrfToken),apiFetch(`${VERSIONS_URL}usage/`,{method:"GET",cache:"no-store"},csrfToken)]);
              const bodies=await Promise.all(responses.map(response=>readJson(response)));
              if(responses.some(response=>!response.ok))throw new Error("دریافت تازه نسخه و وضعیت استفاده انجام نشد.");
              const current=bodies[0] as BuilderVersion;
              const entries=bodies[1] as VersionUsage[];
              const metadata=Array.isArray(entries)?entries.find(item=>item.id===current.id):undefined;
              if(!metadata||current.id!==selected.id||!current.updated_at||metadata.updated_at!==current.updated_at)throw new Error("نسخه و وضعیت استفاده هماهنگ نیستند؛ دوباره دریافت کنید.");
              setAdopted(previous=>({...previous,[current.id]:current}));setUsage(entries);
              return {version:current,usage:metadata};
            }catch(caught){setUsage([]);setUsageError(caught instanceof Error?caught.message:"دریافت وضعیت استفاده انجام نشد.");throw caught;}
          }} usage={usage.find(item=>item.id===selected.id)} usageError={usageError} onRefreshUsage={()=>{void reload();void refreshUsage();}} behaviorRevisions={behaviorRevisions} behaviors={behaviors} catalog={catalog} canManage={canManage} busy={busy} onDirty={trackDirty} onSave={async (body: SaveVersionForm) => {
            setBusy(true); setMutationError("");
            try {
              const response = await apiFetch(`${VERSIONS_URL}${selected.id}/save_form/`, { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": newIdempotencyKey() } }, csrfToken);
              const result = await readJson(response);
              if (!response.ok) throw Object.assign(new Error(apiErrorMessage(result, "ذخیره فرم انجام نشد.")), {code: result?.code, status: response.status});
              const saved = result as BuilderVersion;
              setAdopted(previous=>({...previous,[saved.id]:saved})); setSelectedId(saved.id); setDirty(false);
              // Adopt the authoritative save response before optional background refreshes.
              void reload(); void refreshUsage(); return saved;
            } finally { setBusy(false); }
          }}/> : <Card><p className="text-sm text-muted-foreground">یک نسخه را برای تنظیم فرم انتخاب کنید.</p></Card>}
        </div> : null}
    {pendingNavigation ? <AccessibleModal open title="تغییرهای ذخیره‌نشده" onClose={() => setPendingNavigation(null)}><p className="mb-4 text-sm">با خروج از این فرم، تغییرهای ذخیره‌نشده کنار گذاشته می‌شوند.</p><div className="flex gap-2"><Btn color="light" onClick={() => setPendingNavigation(null)}>ادامه ویرایش</Btn><Btn color="danger" onClick={() => { setDirty(false); pendingNavigation(); setPendingNavigation(null); }}>کنارگذاشتن تغییرها و ادامه</Btn></div></AccessibleModal> : null}
    {typeEdit ? <AccessibleModal open title="ویرایش نوع معامله" onClose={() => { if (!busy) setTypeEdit(null); }}><form noValidate className="space-y-3" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); const label = String(form.get("displayName") || "").trim(); if (!label) { setMutationError("نام فارسی را وارد کنید."); return; } void mutate(`/basics/api/deal-types/${typeEdit.id}/`, { displayName: label, isActive: form.get("isActive") === "on" }, "patch", "نوع معامله ویرایش شد.").then(() => setTypeEdit(null)).catch(() => {}); }}>{mutationError ? <p role="alert" className="text-sm text-destructive">{mutationError}</p> : null}<Field label="نام فارسی"><input className={inputCls} name="displayName" defaultValue={dealTypeLabel(typeEdit)} /></Field><p className="text-xs text-muted-foreground">رفتار نسخه‌های منتشرشده ثابت است؛ تنظیم تازه را در نسخه تازه انتخاب کنید.</p><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={typeEdit.isActive !== false} />فعال باشد</label><Btn type="submit" disabled={busy}>ذخیره نوع معامله</Btn></form></AccessibleModal> : null}
    </TabsContent>
    </Tabs>
  </Shell>;
}
