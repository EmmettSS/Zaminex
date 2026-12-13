import React, { useState } from "react";
import { AccessibleModal } from "../../../shared/components/ui/AccessibleModal";
import { Input } from "../../../shared/components/ui/Input";
import { Btn } from "../../../shared/components/ui/Btn";
import { apiFetch, apiErrorMessage, readJson } from "../../../shared/lib/apiClient";

export function StaffUsernameModal({ staff, csrfToken, onClose, onSaved }: {
  staff: { id: string; name: string; username: string };
  csrfToken?: string;
  onClose: () => void;
  onSaved: (username: string) => void;
}) {
  const [username, setUsername] = useState(staff.username);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!username.trim()) { setError("نام کاربری الزامی است."); return; }
    setBusy(true);
    setError(null);
    try {
      const response = await apiFetch(`/accounts/staff/${staff.id}/set-username/`, {
        method: "POST", body: JSON.stringify({ username: username.trim() }),
      }, csrfToken);
      const data = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, "تغییر نام کاربری انجام نشد."));
      onSaved(data.username);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در ارتباط با سرور");
    } finally { setBusy(false); }
  };
  return <AccessibleModal open title="تغییر نام کاربری" subtitle={staff.name} onClose={onClose} dismissible={!busy} maxWidthClass="max-w-md">
    <form onSubmit={save} className="space-y-4">
      <p className="text-xs text-muted-foreground">نام ورود فعلی: <span dir="ltr">{staff.username}</span></p>
      <Input label="نام کاربری جدید" value={username} onChange={setUsername} required disabled={busy} />
      <p className="text-xs text-muted-foreground">کارمند در ورود بعدی از نام جدید استفاده می‌کند؛ رمز عبور و سایر مشخصات تغییر نمی‌کنند.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Btn variant="secondary" onClick={onClose} disabled={busy}>انصراف</Btn>
        <Btn variant="primary" type="submit" disabled={busy || username.trim() === staff.username}>{busy ? "در حال ذخیره…" : "ذخیره نام کاربری"}</Btn>
      </div>
    </form>
  </AccessibleModal>;
}
