import { useEffect, useState } from "react";
import { apiFetch, readJson, apiErrorMessage } from "../../../shared/lib/apiClient";
import { toast } from "../../../shared/lib/utils";
import { useErrorState } from "../../../shared/lib/useErrorState";
import { Btn } from "../../../shared/components/ui/Btn";

export function CRMEntrySettings({ csrfToken }: { csrfToken: string }) {
  const [path, setPath] = useState("");
  const [saved, setSaved] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setMessage] = useErrorState("");
  useEffect(() => {
    let active = true;
    apiFetch("/accounts/crm-entry-settings/", {}, csrfToken).then(async response => {
      if (response.status === 403) return;
      const data = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, "دریافت مسیر ورودی انجام نشد."));
      if (active) { setAllowed(true); setPath(data.path); setSaved(data.path); }
    }).catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [csrfToken, setMessage]);
  const save = async () => {
    setBusy(true); setMessage("");
    try {
      const response = await apiFetch("/accounts/crm-entry-settings/", { method: "PATCH", body: JSON.stringify({ path }) }, csrfToken);
      const data = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, "ذخیره مسیر ورودی انجام نشد."));
      setSaved(data.path); setPath(data.path); toast({type:"success",message:"مسیر ورودی ذخیره شد. کاربران دیگر باید از مسیر تازه وارد شوند."});
    } catch (error) { toast({type:"error",message:error instanceof Error ? error.message : "ذخیره انجام نشد."}); } finally { setBusy(false); }
  };
  if (!allowed) return null;
  return <section className="space-y-4">
    <h2 className="text-sm font-semibold">دروازهٔ ورود خصوصی CRM</h2>
    <p className="text-sm leading-7 text-muted-foreground">ابتدا این آدرس را باز کنید، سپس وارد حساب شوید. تغییر مسیر، اجازهٔ ورودی قبلی سایر کاربران را باطل می‌کند؛ نشست فعلی شما حفظ می‌شود.</p>
    <label className="block text-sm" htmlFor="crm-entry-path">مسیر ورودی (۴ تا ۸۰ حرف لاتین، عدد، خط تیره یا زیرخط)</label>
    <input id="crm-entry-path" dir="ltr" autoComplete="off" spellCheck={false} value={path} onChange={event => setPath(event.target.value)} className="w-full rounded-xl border border-input bg-input-background px-3 py-3" />
    <p dir="ltr" className="break-all text-sm text-muted-foreground">{window.location.origin}{saved}</p>
    <div className="flex justify-end border-t border-border pt-4">
      <Btn variant="primary" disabled={busy || path === saved || !path.trim()} onClick={save}>{busy ? "در حال ذخیره…" : "ذخیره مسیر ورودی"}</Btn>
    </div>
    
  </section>;
}
