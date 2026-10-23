import { useMemo, useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, inputCls, SearchBar } from "../components/CrmUIKit";
import type { Row } from "../types";

export function Scopes({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/scopes/?search=${query}`, `/crm/api/scope-memberships/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const scopes: Row[] = data[urls[0]] || [];
  const members: Row[] = data[urls[1]] || [];
  return (
    <Shell title="رنج‌ها و عضویت" subtitle="گروه مجوز عمل را می‌دهد و عضویت فعال رنج، دامنه داده را مشخص می‌کند." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس نام رنج یا عضو…" />
      <div className="grid gap-4 md:grid-cols-2">
        {scopes.map((s) => (
          <Card key={s.id}>
            <strong>{s.name}</strong>
            <div className="mt-3 space-y-2">{members.filter((m) => m.scope === s.id).map((m) => <div key={m.id} className="flex justify-between rounded-xl border p-2 text-sm"><span>{m.user_name} · {m.membership_role} {m.ended_at ? "· پایان‌یافته" : "· فعال"}</span>{!m.ended_at ? <Btn color="light" onClick={() => run(`/crm/api/scopes/${s.id}/change_membership/`, { user: m.user, membership_role: m.membership_role, end: true, version: s.version })}>پایان عضویت</Btn> : null}</div>)}</div>
            <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/scopes/${s.id}/change_membership/`, { user: Number(fd.get("user")), membership_role: fd.get("membership_role"), version: s.version }); }} className="mt-3 grid grid-cols-3 gap-2">
              <input name="user" type="number" placeholder="شناسه کاربر" required className={inputCls} />
              <select name="membership_role" className={inputCls}><option value="MEMBER">عضو</option><option value="MANAGER">مدیر رنج</option></select>
              <Btn type="submit" color="light">افزودن عضویت</Btn>
            </form>
          </Card>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run("/crm/api/scopes/", { name: fd.get("name") }); }} className="mt-4"><Card><div className="flex gap-2"><input name="name" placeholder="نام رنج جدید" required className={inputCls} /><Btn type="submit">ساخت رنج</Btn></div></Card></form>
    </Shell>
  );
}
