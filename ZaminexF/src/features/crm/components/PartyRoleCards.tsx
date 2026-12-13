import { useEffect, useState } from "react";
import { PencilLine, Power, UsersRound } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import { AccessibleModal } from "./AccessibleModal";
import { Btn, Card, Field, inputCls } from "./CrmUIKit";
import { RuleHelp } from "./RuleHelp";
import type { CentralPartyRole } from "../lib/dealBehavior";

export function PartyRoleCards({ roles, canManage, busy, error, onSave, onDirty }: {
  roles: CentralPartyRole[]; canManage: boolean; busy: boolean; error: string;
  onSave: (role: CentralPartyRole, body: Record<string, unknown>) => Promise<boolean>;
  onDirty: (dirty: boolean) => void;
}) {
  const [editor, setEditor] = useState<{ role: CentralPartyRole; kind: "edit" | "status" } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [invalid, setInvalid] = useState("");
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  function close() { if (busy) return; if (dirty) setConfirm(true); else setEditor(null); }
  function open(role: CentralPartyRole, kind: "edit" | "status") { setInvalid(""); setDirty(false); setEditor({ role, kind }); }
  return <>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{roles.map(role => <Card key={role.id} className="flex min-w-0 flex-col gap-4">
      <div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><UsersRound className="size-5" aria-hidden="true" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="break-words text-base font-bold">{role.display_name}</h3>{canManage ? <Btn color="light" disabled={busy} aria-label={`ویرایش نام نقش ${role.display_name}`} onClick={() => open(role, "edit")}><PencilLine className="size-4" aria-hidden="true" />ویرایش نام</Btn> : null}</div><div className="mt-2"><Badge label={role.is_active ? "فعال" : "غیرفعال"} variant={role.is_active ? "success" : "muted"} dot /></div></div></div>
      <p className="text-sm leading-7 text-muted-foreground">این نقش را در قواعد نوع پایه انتخاب کنید؛ تعداد افراد و نیاز به امضا در همان‌جا تعیین می‌شود.</p>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3"><RuleHelp title={`نقش ${role.display_name}`}>اینجا نام و وضعیت یک نقش مشترک را مدیریت می‌کنید، مثل فروشنده یا خریدار. این نقش با دسترسی کارکنان فرق دارد. جایگاه، تعداد افراد و الزام امضا در قواعد هر پایه تنظیم می‌شوند.</RuleHelp>{canManage ? <Btn color="light" disabled={busy} aria-label={`${role.is_active ? "غیرفعال‌کردن" : "فعال‌کردن"} نقش ${role.display_name}`} onClick={() => open(role, "status")}><Power className="size-4" aria-hidden="true" />{role.is_active ? "غیرفعال‌کردن" : "فعال‌کردن"}</Btn> : null}</div>
    </Card>)}</div>
    {editor ? <AccessibleModal open title={editor.kind === "edit" ? `ویرایش نقش ${editor.role.display_name}` : `${editor.role.is_active ? "غیرفعال‌کردن" : "فعال‌کردن"} نقش ${editor.role.display_name}`} onClose={close}>
      {invalid || error ? <p role="alert" className="mb-4 text-sm text-destructive">{invalid || error}</p> : null}
      {editor.kind === "edit" ? <form noValidate className="space-y-5" onChange={() => setDirty(true)} onSubmit={async event => {
        event.preventDefault(); if (busy) return;
        const values = new FormData(event.currentTarget), title = String(values.get("title") || "").trim();
        if (!title) { setInvalid("نام فارسی نقش را وارد کنید."); return; }
        const body: Record<string, unknown> = { display_name: title };
        if (editor.role.identifier_editable !== false) body.code = String(values.get("code") || "").trim();
        if (await onSave(editor.role, body)) { setDirty(false); setEditor(null); }
      }}>
        <Field label="نام فارسی نقش"><input name="title" className={inputCls} defaultValue={editor.role.display_name} disabled={busy} /></Field>
        <details className="rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">شناسهٔ فنی نقش</summary><div className="space-y-3 pt-3"><p className="text-xs leading-6 text-muted-foreground">این شناسه برای اتصال اطلاعات است؛ برای تغییر نام نمایشی، فقط نام فارسی را ویرایش کنید. شناسهٔ نقش استفاده‌شده قابل تغییر نیست.</p><Field label="نام انگلیسی نقش"><input name="code" dir="ltr" className={inputCls} defaultValue={editor.role.code} disabled={busy || editor.role.identifier_editable === false} /></Field></div></details>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4"><Btn type="submit" disabled={busy}>ذخیره تغییرات نقش</Btn><Btn color="light" disabled={busy} onClick={close}>انصراف</Btn></div>
      </form> : <div className="space-y-5"><p className="text-sm leading-8">{editor.role.is_active ? "این نقش از فهرست افزودن نقش تازه به قواعد کنار می‌رود؛ تعریف نقش و اطلاعات قبلی حذف نمی‌شوند." : "این نقش دوباره برای افزودن به قواعد نوع‌های پایه قابل انتخاب می‌شود."}</p><div className="flex gap-2 border-t border-border pt-4"><Btn disabled={busy} onClick={async () => { if (await onSave(editor.role, { is_active: !editor.role.is_active })) setEditor(null); }}>{editor.role.is_active ? "غیرفعال‌کردن نقش" : "فعال‌کردن نقش"}</Btn><Btn color="light" disabled={busy} onClick={close}>انصراف</Btn></div></div>}
    </AccessibleModal> : null}
    {confirm ? <AccessibleModal open title="تغییرهای ذخیره‌نشدهٔ نقش" onClose={() => setConfirm(false)}><p className="text-sm leading-7">با بستن پنجره، تغییرهای این نقش کنار گذاشته می‌شوند.</p><div className="mt-5 flex gap-2"><Btn color="light" onClick={() => setConfirm(false)}>ادامه ویرایش</Btn><Btn color="danger" onClick={() => { setConfirm(false); setDirty(false); setEditor(null); }}>کنارگذاشتن تغییرها و بستن</Btn></div></AccessibleModal> : null}
  </>;
}
