import { formatJalaliDateTime } from "../../../shared/lib/jdate";
import { usePermissions } from "../../../shared/lib/permissions";
import { refreshWorkflowPolicy } from "../lib/workflowPolicy";
import { useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { patch } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls } from "../components/CrmUIKit";
import type { Row, CrmNavigate } from "../types";

export function CrmSettings({ csrfToken, navigate, embedded = false }: { csrfToken: string; navigate: CrmNavigate; embedded?: boolean }) {
  const { can } = usePermissions();
  const { data, error, loading, reload } = useLoad(["/crm/api/workflow-settings/current/"], csrfToken);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const settings: Row = data["/crm/api/workflow-settings/current/"] || {};
  async function save(body: Row) {
    if (saving || loading || error) return;
    setSaving(true);
    try {
      await patch(csrfToken, "/crm/api/workflow-settings/current/", body);
      refreshWorkflowPolicy();
      setMsg("تنظیمات ذخیره شد.");
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "خطا در ذخیره تنظیمات");
    } finally { setSaving(false); }
  }
  return (
    <Shell title={embedded ? "تنظیمات گردش کار" : "تنظیمات CRM"} subtitle="تنظیمات پذیرش و ارجاع پرونده‌ها برای کاربران دارای دسترسی مدیریت گردش کار." error={error} loading={loading && !Object.keys(data).length} onReload={reload} embedded={embedded}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <div className="mx-auto w-full max-w-4xl space-y-8">
        <section aria-labelledby="workflow-settings-heading">
          <h3 id="workflow-settings-heading" className="mb-4 font-bold">جریان ارجاع و پذیرش</h3>
          <form key={Object.keys(settings).length ? String(settings.updated_at || "loaded") : "loading"} onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); save({ prevent_duplicate_contact_mobile: fd.get("prevent_duplicate_contact_mobile") === "on", auto_accept_property_leads: fd.get("auto_accept_property_leads") === "on", auto_accept_inquiries: fd.get("auto_accept_inquiries") === "on", hide_supply_during_negotiation: fd.get("hide_supply_during_negotiation") === "on", default_assignment_due_days: Number(fd.get("default_assignment_due_days")) }); }} className="space-y-4">
            <Card className="!p-0 overflow-hidden">
              <div className="divide-y divide-border">
                <section aria-labelledby="contact-settings-heading" className="grid gap-4 p-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 lg:p-6">
                  <h4 id="contact-settings-heading" className="font-bold">اطلاعات اشخاص</h4>
                  <div className="space-y-2">
                    <label className="flex cursor-pointer items-start gap-3 text-sm font-medium leading-6"><input name="prevent_duplicate_contact_mobile" type="checkbox" aria-describedby="contact-settings-help" defaultChecked={settings.prevent_duplicate_contact_mobile !== false} className="mt-1 size-4 shrink-0 accent-primary" />جلوگیری از ثبت موبایل تکراری اشخاص</label>
                    <p id="contact-settings-help" className="text-sm leading-7 text-muted-foreground">برای موبایل تکراری، شخص موجود را انتخاب کنید یا شماره دیگری وارد کنید. تلفن ثابت مشترک مجاز است؛ شماره‌های مشترک قبلی حذف یا ادغام نمی‌شوند.</p>
                  </div>
                </section>
                <section aria-labelledby="acceptance-settings-heading" className="grid gap-4 p-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 lg:p-6">
                  <h4 id="acceptance-settings-heading" className="font-bold">پذیرش خودکار پرونده‌ها</h4>
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-x-6 gap-y-3">
                      <label className="flex cursor-pointer items-start gap-3 text-sm font-medium leading-6"><input name="auto_accept_property_leads" type="checkbox" aria-describedby="acceptance-settings-help" defaultChecked={!!settings.auto_accept_property_leads} className="mt-1 size-4 shrink-0 accent-primary" />تأیید خودکار سرنخ ملک</label>
                      <label className="flex cursor-pointer items-start gap-3 text-sm font-medium leading-6"><input name="auto_accept_inquiries" type="checkbox" aria-describedby="acceptance-settings-help" defaultChecked={!!settings.auto_accept_inquiries} className="mt-1 size-4 shrink-0 accent-primary" />تأیید خودکار تقاضای ملک</label>
                    </div>
                    <p id="acceptance-settings-help" className="text-sm leading-7 text-muted-foreground">مشاور مجاز، مسئول پرونده خودش می‌شود و مهلت پیش‌فرض اعمال می‌شود. مدیر هنگام ثبت، مشاور همان رنج و مهلت را انتخاب می‌کند.</p>
                    <details className="text-sm leading-7 text-muted-foreground">
                      <summary className="w-fit cursor-pointer text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">اثر تغییر بر پرونده‌ها</summary>
                      <p className="mt-2">ابتدا پرونده‌های منتظر پذیرش را تعیین تکلیف کنید. خاموش‌کردن این گزینه‌ها فقط پذیرش ثبت‌های جدید را دستی می‌کند؛ پرونده‌های قبلی تغییر نمی‌کنند.</p>
                    </details>
                  </div>
                </section>
                <section aria-labelledby="assignment-settings-heading" className="grid gap-4 p-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 lg:p-6">
                  <h4 id="assignment-settings-heading" className="font-bold">ارجاع و مهلت انجام</h4>
                  <div className="space-y-3">
                    <div className="max-w-64">
                      <Field label="مهلت پیش‌فرض انجام ارجاع (روز)"><input name="default_assignment_due_days" type="number" min={1} required aria-describedby="assignment-settings-help" defaultValue={settings.default_assignment_due_days ?? 5} className={inputCls} /></Field>
                    </div>
                    <p id="assignment-settings-help" className="text-sm leading-7 text-muted-foreground">ارجاع مستقیم و الزامی است؛ کارشناس امکان قبول، رد یا درخواست انصراف ندارد. فقط مدیر می‌تواند کارشناس یا مهلت را تغییر دهد؛ درخواست یا تأیید جداگانه لازم نیست.</p>
                  </div>
                </section>
                <section aria-labelledby="supply-settings-heading" className="grid gap-4 p-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 lg:p-6">
                  <h4 id="supply-settings-heading" className="font-bold">عرضه ملک هنگام مذاکره</h4>
                  <div className="space-y-2">
                    <label className="flex cursor-pointer items-start gap-3 text-sm font-medium leading-6"><input name="hide_supply_during_negotiation" type="checkbox" aria-describedby="supply-settings-help" defaultChecked={settings.hide_supply_during_negotiation !== false} className="mt-1 size-4 shrink-0 accent-primary" />پنهان‌کردن ملک از عرضه هنگام مذاکره</label>
                    <p id="supply-settings-help" className="text-sm leading-7 text-muted-foreground">با فعال‌بودن این گزینه، همه انواع معامله ملک در حال مذاکره از عرضه به دیگران پنهان می‌شوند؛ وضعیت فایل‌ها تغییر نمی‌کند.</p>
                    <p className="text-sm leading-7 text-muted-foreground">پس از قرارداد قطعی، عرضه همه فایل‌های فعال ملک همیشه متوقف می‌شود.</p>
                  </div>
                </section>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border bg-surface-muted px-5 py-4 lg:px-6">
                <div className="space-y-1 text-xs leading-6 text-muted-foreground">
                  <p>ذخیره برای همه تنظیمات این فرم اعمال می‌شود.</p>
                  {settings.updated_at ? <p>آخرین ویرایش: <bdi>{formatJalaliDateTime(String(settings.updated_at)).full}</bdi>{settings.updated_by_name ? <> · {settings.updated_by_name}</> : null}</p> : null}
                </div>
                <Btn type="submit" disabled={saving || loading || !!error}>{saving ? "در حال ذخیره…" : "ذخیره تنظیمات"}</Btn>
              </div>
            </Card>
          </form>
        </section>
        <section aria-labelledby="related-settings-heading" className="space-y-4">
        <div>
          <h3 id="related-settings-heading" className="font-bold">تنظیمات مرتبط</h3>
          <p className="mt-1 text-sm leading-7 text-muted-foreground">هر بخش در صفحه خودش مدیریت و ذخیره می‌شود.</p>
        </div>
        <div className="space-y-4">
        {(can("finance.view") || can("dealtype.manage")) && <Card className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="min-w-0 flex-1 basis-72"><h4 className="mb-2 font-semibold">{can("finance.view") ? "سیاست‌های مالی و انواع معامله" : "انواع معامله"}</h4>
          {can("finance.view") && <p className="text-sm leading-7 text-muted-foreground">نرخ و درصد کمیسیون از نسخه سیاست منتشرشده مدیر کل خوانده می‌شود.</p>}</div>
          <div className="flex flex-wrap gap-2">
            {can("finance.view") && <Btn color="light" onClick={() => navigate("crm-finance")}>سیاست‌های کمیسیون و وجوه</Btn>}
            {can("dealtype.manage") && <Btn color="light" onClick={() => navigate("crm-deal-types")}>نسخه‌های انواع معامله</Btn>}
          </div>
        </Card>}
        <Card className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="min-w-0 flex-1 basis-72">
            <h4 className="mb-2 font-semibold">ساختار سازمانی و گزارش‌ها</h4>
            <p className="text-sm leading-7 text-muted-foreground">مدیریت رنج‌ها، عضویت مدیر و مشاور، انتقال پرونده و مشاهده گزارش‌های عملیات.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn color="light" onClick={() => navigate("settings-ranges")}>رنج‌ها</Btn>
            <Btn color="light" onClick={() => navigate("crm-reports")}>گزارش‌های عملیات</Btn>
          </div>
        </Card>
        </div>
        </section>
      </div>
    </Shell>
  );
}
