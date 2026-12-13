type CreatorTask = { creator?: string | null; createdByRole?: string | null };

const roles: Record<string, string> = {
  ADMIN: "مدیر سیستم",
  GENERAL_MANAGER: "مدیر کل",
  INTERNAL_MANAGER: "مدیر داخلی",
  RANGE_MANAGER: "مدیر رنج",
  AGENT: "کارشناس",
  FINANCE: "مالی",
};

export function TaskCreator({ task }: { task: CreatorTask }) {
  const name = task.creator?.trim();
  const role = roles[task.createdByRole || ""];
  const label = `ایجادکننده: ${name || "ثبت نشده"}${name && role ? ` — ${role}` : ""}`;
  return <p title={label} className="truncate text-[0.75rem] leading-5 text-muted-foreground">{label}</p>;
}
