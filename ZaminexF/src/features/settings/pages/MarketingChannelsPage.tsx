import React, { useRef, useState } from "react";
import { Plus, Pencil, Trash2, Radio, Users } from "lucide-react";
import { Card } from "../../../shared/components/ui/Card";
import { Btn } from "../../../shared/components/ui/Btn";
import { Input } from "../../../shared/components/ui/Input";
import { WorkspaceDialog } from "../../../shared/components/WorkspaceDialog";
import { SettingsSectionTabs } from "../components/SettingsSectionTabs";
import { apiFetch, apiErrorMessage, readJson } from "../../../shared/lib/apiClient";
import { toast } from "../../../shared/lib/utils";
import { refreshMarketingChannels, useMarketingChannels, type MarketingChannel } from "../../../shared/lib/marketingChannels";

import { usePermissions } from "../../../shared/lib/permissions";

type Kind = MarketingChannel["kind"];
type Editor = { kind: Kind; row?: MarketingChannel };
const sections = {
  incoming: { title: "منابع ورودی", singular: "منبع ورودی", description: "راه آشنایی یا تماس مالک؛ در بخش «منبع سرنخ» ثبت ملک استفاده می‌شود.", icon: Users },
  publish: { title: "کانال‌های انتشار", singular: "کانال انتشار", description: "محل انتشار فایل عرضه؛ در فرم عرضه، فیلتر فایل‌ها و گزارش‌ها استفاده می‌شود. افزودن کانال، آگهی را خودکار منتشر نمی‌کند.", icon: Radio },
};
const tabs = (["incoming", "publish"] as const).map(id => ({ id, label: sections[id].title }));

export function MarketingChannelsPage({ csrfToken }: { csrfToken: string }) {
  const { can } = usePermissions();
  const { rows, loading, error } = useMarketingChannels(csrfToken);
  const [kind, setKind] = useState<Kind>("incoming");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [saveError, setSaveError] = useState("");
  const [removing, setRemoving] = useState<MarketingChannel | null>(null);
  const canManageKind = can(kind === "publish" ? "channels.publish" : "channels.incoming");
  const section = sections[kind];
  const visibleRows = rows.filter(row => row.kind === kind && !row.retired);
  const Icon = section.icon;

  function openEditor(row?: MarketingChannel) {
    setSaveError("");
    setName(row?.label ?? "");
    setEditor({ kind, row });
  }
  function closeDialog() {
    if (submitting.current) return;
    setEditor(null);
    setRemoving(null);
    setSaveError("");
  }
  async function save() {
    if (submitting.current || (!editor && !removing)) return;
    const editKind = removing?.kind ?? editor?.kind;
    if (!can(editKind === "publish" ? "channels.publish" : "channels.incoming")) return;
    if (editor && (!name.trim() || name.trim().length > 100)) {
      setSaveError("نامی بین ۱ تا ۱۰۰ نویسه وارد کنید.");
      return;
    }
    const row = removing ?? editor?.row;
    const deleting = !!removing;
    submitting.current = true;
    setBusy(true);
    setSaveError("");
    try {
      const response = await apiFetch(`/basics/api/marketing-channels/${row ? `${row.id}/` : ""}`, {
        method: deleting ? "DELETE" : row ? "PATCH" : "POST",
        ...(deleting ? {} : { body: JSON.stringify(row ? { label: name.trim() } : { kind: editor!.kind, label: name.trim() }) }),
      }, csrfToken);
      if (!response.ok) throw new Error(apiErrorMessage(await readJson(response), "ذخیره تغییر انجام نشد."));
      setEditor(null);
      setRemoving(null);
      await refreshMarketingChannels(csrfToken);
      toast(deleting ? "کانال حذف شد؛ سابقه رکوردها حفظ شد." : row ? "نام با موفقیت ویرایش شد." : "کانال اضافه شد.", "success");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "ذخیره انجام نشد.";
      setSaveError(message);
      toast(message, "error");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-6 p-6" dir="rtl">
    <div><h1 className="text-xl font-bold">کانال‌های انتشار و ورودی</h1><p className="mt-2 text-sm text-muted-foreground">منابع ورود ملک و محل‌های انتشار عرضه را مدیریت کنید.</p></div>
    <SettingsSectionTabs id="marketing-channels" label="نوع کانال" tabs={tabs} value={kind} onChange={value => setKind(value as Kind)} />
    <section role="tabpanel" id={`marketing-channels-${kind}-panel`} aria-labelledby={`marketing-channels-${kind}-tab`} tabIndex={0} className="outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border p-5">
          <div className="flex gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon size="1.25rem" aria-hidden="true" /></div>
            <div><h2 className="font-bold">{section.title}<span className="mr-2 text-sm font-normal text-muted-foreground">{loading ? "" : `(${visibleRows.length.toLocaleString("fa-IR")})`}</span></h2><p className="mt-1 max-w-2xl text-sm leading-7 text-muted-foreground">{section.description}</p></div>
          </div>
          <Btn disabled={!canManageKind || busy || loading || !!error} onClick={() => openEditor()}><Plus size="1rem" aria-hidden="true" />افزودن {section.singular}</Btn>
        </div>
        {error && <div role="alert" className="flex items-center gap-3 border-b border-border p-5 text-sm text-destructive">{error}<Btn variant="secondary" onClick={() => void refreshMarketingChannels(csrfToken)}>تلاش دوباره</Btn></div>}
        {loading ? <p role="status" className="p-8 text-center text-muted-foreground">در حال دریافت کانال‌ها…</p> : <>
          {visibleRows.length ? <ul className="divide-y divide-border px-5">{visibleRows.map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0"><span className="break-words text-sm font-medium">{row.label}</span>{!row.is_active && <span className="mr-2 text-xs text-muted-foreground">غیرفعال</span>}</div>
            <div className="flex shrink-0 items-center gap-2"><Btn variant="secondary" size="sm" disabled={!canManageKind || busy || !!error} onClick={() => openEditor(row)}><Pencil size="1rem" aria-hidden="true" />ویرایش</Btn><Btn variant="ghost" size="sm" className="text-destructive" disabled={!canManageKind || busy || !!error} onClick={() => { setSaveError(""); setRemoving(row); }}><Trash2 size="1rem" aria-hidden="true" />حذف</Btn></div>
          </li>)}</ul> : !error && <div className="space-y-2 p-10 text-center"><p className="font-medium">هنوز {section.singular} ثبت نشده است.</p><p className="text-sm text-muted-foreground">برای شروع، «افزودن {section.singular}» را بزنید.</p></div>}
          <p className="border-t border-border px-5 py-3 text-xs leading-6 text-muted-foreground">حذف، گزینه را فقط از انتخاب‌های جدید کنار می‌گذارد؛ سوابق قبلی حفظ می‌شوند.</p>
        </>}
      </Card>
    </section>
    {editor && <WorkspaceDialog title={`${editor.row ? "ویرایش" : "افزودن"} ${sections[editor.kind].singular}`} onClose={closeDialog} className="max-w-lg">
      <Card className="p-6"><form noValidate onSubmit={event => { event.preventDefault(); void save(); }} className="space-y-5" aria-busy={busy}>
        <div><h2 className="text-lg font-bold">{editor.row ? "ویرایش" : "افزودن"} {sections[editor.kind].singular}</h2><p className="mt-2 text-sm leading-7 text-muted-foreground">{editor.row ? "نام تازه در فرم‌ها و نمایش سوابق قبلی هم دیده می‌شود." : "این نام در فهرست انتخاب‌های مربوط به همین بخش نمایش داده می‌شود."}</p></div>
        <Input ariaLabel={`نام ${sections[editor.kind].singular}`} label={`نام ${sections[editor.kind].singular}`} value={name} onChange={value => { setName(value); setSaveError(""); }} readOnly={busy} placeholder="مثلاً شیپور" required />
        {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
        <div className="flex justify-end gap-2 border-t border-border pt-4"><Btn variant="secondary" disabled={busy} onClick={closeDialog}>انصراف</Btn><Btn type="submit" disabled={busy || !name.trim()}>{busy ? "در حال ذخیره…" : editor.row ? "ذخیره تغییرات" : "افزودن"}</Btn></div>
      </form></Card>
    </WorkspaceDialog>}
    {removing && <WorkspaceDialog title="تأیید حذف کانال" onClose={closeDialog} className="max-w-lg"><Card className="space-y-5 p-6">
      <h2 className="text-lg font-bold">حذف {sections[removing.kind].singular}</h2><p className="text-sm leading-7">«{removing.label}» از انتخاب‌های جدید حذف شود؟ سابقه رکوردهای قبلی حفظ می‌شود.</p>
      {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Btn variant="secondary" disabled={busy} onClick={closeDialog}>انصراف</Btn><Btn variant="danger" disabled={busy} onClick={() => void save()}>{busy ? "در حال حذف…" : "تأیید حذف"}</Btn></div>
    </Card></WorkspaceDialog>}
  </div>;
}
