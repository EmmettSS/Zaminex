import { Building2, FileText, Landmark, Network, ScrollText, ShieldCheck, Users } from "lucide-react";
import { getNavigationGroups } from "../../shared/lib/navigation";
import { usePermissions } from "../../shared/lib/permissions";
import type { Page, Role } from "../../shared/lib/types";

type Props = {
  role: Role;
  navigate: (page: Page, id?: string | number) => void;
};

const ENTITIES: Array<{ title: string; icon: typeof Building2; summary: string; relations: string[] }> = [
  {
    title: "شخص و راه تماس",
    icon: Users,
    summary: "شخص موجودیت مستقل از حساب کاربری است؛ هر شخص چند شماره دارد و یک شماره درون یک شخص تکرار نمی‌شود.",
    relations: ["شخص ← شماره‌ها", "شخص ← مالکیت و طرفیت ملک", "شخص ← درخواست متقاضی", "شخص ← پرونده ثبت ملک"],
  },
  {
    title: "دارایی و طرف‌های آن",
    icon: Building2,
    summary: "مالک، مستأجر و طرف‌های ملک رابطه زمان‌دار دارند و مالک پیشین با پایان دوره حفظ می‌شود. قیمت و نوع معامله روی خود ملک نگهداری نمی‌شود.",
    relations: ["ملک ← طرف‌ها", "ملک ← کارشناسی و بررسی", "ملک ← فایل عرضه", "قیمت خواندنی ← عرضه فروش فعال"],
  },
  {
    title: "فایل عرضه و نسخه",
    icon: FileText,
    summary: "هر فایل عرضه شرایط نسخه‌دار دارد؛ تغییر معتبر نسخه تازه می‌سازد و نسخه پیشین بازنویسی نمی‌شود.",
    relations: ["فایل عرضه ← نوع معامله منتشرشده", "فایل عرضه ← شرایط", "فایل عرضه ← نسخه‌های تغییرناپذیر", "فایل عرضه ← معرفی و بازدید"],
  },
  {
    title: "پرونده و مرحله",
    icon: Network,
    summary: "مرحله از رکوردهای واقعی محاسبه می‌شود؛ تغییر مرحله فقط با فرمان مجاز و ثبت تاریخچه انجام می‌شود.",
    relations: ["پرونده ← نسخه‌ها", "پرونده ← ارجاع و پذیرش", "پرونده ← تمدید و انصراف", "پرونده ← کارشناسی و بررسی"],
  },
  {
    title: "رنج و عضویت",
    icon: Landmark,
    summary: "رنج مرجع حوزه داده است؛ عضویت بازه زمانی دارد و مجوز از عضویت فعال خوانده می‌شود، نه از فهرست موازی.",
    relations: ["رنج ← عضویت‌های زمان‌دار", "رنج ← پرونده و درخواست", "کاربر ← عضویت فعال", "گروه ← مجوزها"],
  },
  {
    title: "نوع معامله و نسخه",
    icon: ScrollText,
    summary: "هر نوع معامله نسخه منتشرشده و طرح شرایط دارد؛ عرضه فقط با نسخه منتشرشده معتبر ساخته می‌شود.",
    relations: ["نوع معامله ← نسخه‌ها", "نسخه ← طرح شرایط", "نسخه ← فایل عرضه"],
  },
  {
    title: "قرارداد و مالی",
    icon: ShieldCheck,
    summary: "قرارداد طرفین، امضا، پیوست و اصلاحیه دارد؛ مبالغ عدد صحیح تومان‌اند و تخصیص وجه با مانده کنترل می‌شود.",
    relations: ["مذاکره ← قرارداد", "قرارداد ← پیوست و اصلاحیه", "کمیسیون ← سهم و وجه", "وجه ← تخصیص"],
  },
];

export default function GuidePage({ role, navigate }: Props) {
  const { permissions } = usePermissions();
  const groups = getNavigationGroups(role, permissions);
  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6" dir="rtl">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">راهنمای ساختار</h1>
        <p className="mt-1 text-xs text-muted-foreground md:text-sm">مرجع یک‌صفحه‌ای روابط موجودیت‌ها و مسیرهای فعال. هر پیوند مقصد واقعی همین برنامه است و بر اساس نقش و مجوز شما نمایش داده می‌شود.</p>
      </header>

      <section className="mb-6 rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="mb-3 font-bold">قواعد مشترک</h2>
        <ul className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
          <li>ذخیره تاریخ به‌صورت استاندارد و نمایش به وقت تهران است.</li>
          <li>مبلغ به عدد صحیح تومان ذخیره می‌شود و اعشار پذیرفته نیست.</li>
          <li>هر تغییر نسخه دارد؛ تعارض نسخه با پاسخ ۴۰۹ و پیام فارسی گزارش می‌شود.</li>
          <li>فرمان‌های تکرارپذیر کلید Idempotency-Key و رسید فرمان دارند.</li>
          <li>دسترسی داده در سرور و رابط کاربری از رنج و عضویت خوانده می‌شود.</li>
          <li>وضعیت‌های نمایشی از یک مرجع مرکزی می‌آیند و برچسب محلی ندارند.</li>
        </ul>
      </section>

      <section className="mb-6 grid gap-4 md:grid-cols-2">
        {ENTITIES.map((entity) => {
          const Icon = entity.icon;
          return (
            <article key={entity.title} className="rounded-2xl border bg-card p-4 shadow-sm">
              <h2 className="mb-2 flex items-center gap-2 font-bold"><Icon size={18} aria-hidden />{entity.title}</h2>
              <p className="text-sm text-muted-foreground">{entity.summary}</p>
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                {entity.relations.map((relation) => <li key={relation}>{relation}</li>)}
              </ul>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="mb-3 font-bold">مسیرهای فعال</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => (
            <div key={group.id}>
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{group.heading}</h3>
              <ul className="space-y-1">
                {group.items.filter((item) => !item.auxiliary).map((item) => (
                  <li key={`${group.id}-${item.page}`}>
                    <button type="button" onClick={() => navigate(item.page)} className="w-full rounded-lg px-2 py-1.5 text-right text-sm hover:bg-secondary">
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
