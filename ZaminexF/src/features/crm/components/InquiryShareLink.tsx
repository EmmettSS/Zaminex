import { toast } from '../../../shared/lib/utils';
import { useEffect, useState, useRef } from "react";
import { usePermissions } from "../../../shared/lib/permissions";
import { apiFetch, readJson, apiErrorMessage } from "../../../shared/lib/apiClient";
import { formatJalaliDateTime } from "../../../shared/lib/jdate";
import { post } from "../lib/crmApi";
import { Btn, Card } from "./CrmUIKit";

type Share = { url: string | null; expires_at?: string; count?: number };
type Props = { inquiryId: number; csrfToken: string; preferenceId: number };

export function InquiryShareLink(props: Props) {
  const { can } = usePermissions();
  return can("inquiry.share") ? <InquiryShareLinkContent {...props} /> : null;
}

function InquiryShareLinkContent({ inquiryId, csrfToken, preferenceId }: Props) {
  const url = `/crm/api/inquiries/${inquiryId}/share-link/?preference=${preferenceId}`;
  const [share, setShare] = useState<Share | null>(null);
  const [busy, setBusy] = useState(false);
  
  const generation = useRef(0);
  useEffect(() => {
    const readGeneration = ++generation.current;
    setShare(null);
    setBusy(false);
    let active = true;
    apiFetch(url, {}, csrfToken).then(async response => {
      const data = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, "دریافت وضعیت لینک انجام نشد."));
      if (active && generation.current === readGeneration) setShare(data);
    }).catch(error => { if (active && generation.current === readGeneration) toast({type: 'error', message: error.message}); });
    return () => { active = false; generation.current++; };
  }, [url, csrfToken]);
  const update = async (remove = false) => {
    const currentGeneration = ++generation.current;
    const current = () => generation.current === currentGeneration;
    setBusy(true); 
    try {
      if (remove) {
        const response = await apiFetch(url, { method: "DELETE" }, csrfToken);
        if (!response.ok) throw new Error(apiErrorMessage(await readJson(response), "لغو لینک انجام نشد."));
        if (!current()) return;
        setShare({ url: null }); toast({type: 'success', message: "لینک غیرفعال شد."});
      } else { const result = await post(csrfToken, url); if (!current()) return; setShare(result); toast({type: 'success', message: "لینک پنج‌روزه آماده است. آن را برای متقاضی بفرستید."}); }
    } catch (error) { if (!current()) return; toast({type: 'error', message: error instanceof Error ? error.message : "عملیات انجام نشد."}); } finally { if (current()) setBusy(false); }
  };
  const fullUrl = share?.url ? new URL(share.url, window.location.origin).href : "";
  return <Card className="space-y-3 p-4">
    <h3 className="font-bold">لینک اختصاصی این نیاز</h3>
    <p className="text-sm text-muted-foreground">فقط فایل‌های معرفی‌شدهٔ همین نیاز، همراه نام و تلفن مشاور راهنما نمایش داده می‌شوند. لینک ۵ روز اعتبار دارد؛ ساخت دوباره، لینک قبلی را غیرفعال می‌کند.</p>
    {fullUrl ? <><label className="block text-sm" htmlFor={`inquiry-share-${inquiryId}`}>آدرس قابل ارسال</label><input id={`inquiry-share-${inquiryId}`} readOnly dir="ltr" value={fullUrl} onFocus={event => event.target.select()} className="w-full rounded-xl border border-input bg-input-background p-3" /><p className="text-sm text-muted-foreground">اعتبار تا {formatJalaliDateTime(share!.expires_at!).full} · {Number(share!.count || 0).toLocaleString("fa-IR")} فایل</p></> : null}
    <div className="flex flex-wrap gap-2"><Btn disabled={busy} onClick={() => update()}>{busy ? "در حال انجام…" : fullUrl ? "ساخت لینک تازه" : "ساخت لینک اختصاصی"}</Btn>{fullUrl ? <><Btn color="light" onClick={async () => { try { await navigator.clipboard.writeText(fullUrl); toast({type: 'success', message: "لینک کپی شد."}); } catch { toast({type: 'error', message: "آدرس را از کادر بالا انتخاب و کپی کنید."}); } }}>کپی لینک</Btn><Btn color="danger" disabled={busy} onClick={() => update(true)}>غیرفعال‌کردن لینک</Btn></> : null}</div>
    
  </Card>;
}
