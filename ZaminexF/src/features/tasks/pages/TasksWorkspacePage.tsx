import { useDeadlineClock } from "../../../shared/lib/useDeadlineClock";
import { SelectField } from "../../../shared/components/ui/SelectField";
import { WORK_CATEGORIES, workCategory, workOrigin } from "../../../shared/lib/workItems";
import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";
import { TaskDetailModal } from "../../../shared/components/TaskDetailModal";
import { useCallback, type ComponentProps } from "react";
import { isTaskOverdue } from "../../../shared/lib/utils";
import { usePageQuery } from "../../../shared/lib/pageQuery";
import type { Page } from "../../../shared/lib/types";
import { MyTasksPage } from "./MyTasksPage";
import { TasksKanban } from "./TasksKanban";
import { TasksCalendar } from "./TasksCalendar";

type ListProps = ComponentProps<typeof MyTasksPage>;
type KanbanProps = ComponentProps<typeof TasksKanban>;
type CalendarProps = ComponentProps<typeof TasksCalendar>;

const VIEWS = [
  { key: "list", label: "فهرست" },
  { key: "board", label: "تخته" },
  { key: "calendar", label: "تقویم" },
] as const;

type TaskView = (typeof VIEWS)[number]["key"];

const DEFAULT_VIEW: Partial<Record<Page, TaskView>> = {
  "my-tasks": "board",
  "tasks-kanban": "board",
  "create-task": "board",
  "tasks-calendar": "calendar",
};

function isTaskView(value: string | null): value is TaskView {
  return value === "list" || value === "board" || value === "calendar";
}

export default function TasksWorkspacePage({
  page,
  list,
  board,
  calendar,
  error,
}: {
  page: Page;
  list: ListProps;
  board: KanbanProps;
  calendar: CalendarProps;
  error?: string | null;
}) {
  const { query, update } = usePageQuery();
  useDeadlineClock();
  const linkedTask = useLinkedRecord("/tasks/api/tasks/", "task");
  const requested = query.get("view");
  const active: TaskView = isTaskView(requested) ? requested : (DEFAULT_VIEW[page] ?? "list");

  const canViewTeam = ["admin", "general_manager", "internal_manager", "range_manager"].includes(list.role || "");
  const scope = canViewTeam && query.get("scope") === "team" ? "team" : "mine";
  const overdue = query.get("overdue") === "1";
  const source = ["self", "assigned", "unknown"].includes(query.get("source") || "") ? query.get("source")! : "all";
  const category = WORK_CATEGORIES.some(([key]) => key === query.get("category")) ? query.get("category")! : "all";
  const selectTasks = useCallback((rows: ListProps["tasks"]) => rows.filter(task =>
    (scope === "team" || (list.consultantId != null && String(task.assigneeId ?? "") === String(list.consultantId))) &&
    (!overdue || isTaskOverdue(task)) &&
    (source === "all" || workOrigin(task) === source) &&
    (category === "all" || workCategory(task) === category)
  ), [scope, list.consultantId, overdue, source, category]);
  const scopedTasks = selectTasks(list.tasks);
  const loadScopedTasks = useCallback(async (filters?: Parameters<ListProps["onLoad"]>[0]) => {
    const rows = await list.onLoad(filters);
    return Array.isArray(rows) ? selectTasks(rows) : rows;
  }, [list.onLoad, selectTasks]);

  function selectView(view: TaskView) {
    update({ view });
  }

  return (
    <div dir="rtl">
      <div className="px-6 pt-6 max-w-7xl mx-auto">
        <div className="flex flex-wrap items-center gap-2 mb-3" aria-label="دامنه کارها">
          <span className="text-sm font-semibold">نمایش:</span>
          {(canViewTeam ? ["mine", "team"] : ["mine"]).map(value => <button key={value} type="button" aria-pressed={scope === value} onClick={() => update({scope: value})} className={`px-3 py-1.5 rounded-full text-xs ${scope === value ? "bg-primary text-primary-foreground" : "border border-border"}`}>{value === "mine" ? "کارهای من" : "کارهای تیمِ مجاز"}</button>)}
          {overdue ? <button type="button" onClick={() => update({overdue: null})} className="text-xs text-destructive">فقط عقب‌افتاده‌ها ×</button> : null}
        </div>
        <div className="flex flex-wrap gap-3 mb-3">
          <SelectField label="منشأ کار" value={source} onChange={value => update({ source: value === "all" ? null : value })} options={[{value:"all",label:"همه منشأها"},{value:"self",label:"ساخته خود کارشناس"},{value:"assigned",label:"واگذارشده به کارشناس"},{value:"unknown",label:"منشأ نامشخص (قدیمی)"}]} />
          <SelectField label="دسته کار" value={category} onChange={value => update({ category: value === "all" ? null : value })} options={WORK_CATEGORIES.map(([value,label]) => ({value,label}))} />
        </div>
        {!board.loading && !error ? <p className="text-xs text-muted-foreground mb-3" role="status">{scopedTasks.length.toLocaleString("fa-IR")} کار در این دامنه؛ باز: {scopedTasks.filter(t => t.status === "PENDING" || t.status === "IN_PROGRESS").length.toLocaleString("fa-IR")} · انجام‌شده: {scopedTasks.filter(t => t.status === "COMPLETED").length.toLocaleString("fa-IR")} · لغوشده: {scopedTasks.filter(t => t.status === "CANCELLED").length.toLocaleString("fa-IR")} — شمارها پیش از فیلترهای داخل نما هستند.</p> : null}
        <div role="tablist" aria-label="نمای وظایف" className="flex flex-wrap gap-1.5 border-b border-border">
          {VIEWS.map((view) => (
            <button
              key={view.key}
              role="tab"
              type="button"
              aria-selected={active === view.key}
              onClick={() => selectView(view.key)}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-[0.0625rem] transition-colors ${active === view.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {view.label}
            </button>
          ))}
        </div>
      </div>
      {error ? <p role="alert" className="p-6 text-destructive">{error}<button type="button" className="mr-3 underline" onClick={() => void list.onLoad().catch(() => undefined)}>تلاش دوباره</button></p> : null}
      {linkedTask.error ? <p role="alert" className="p-6 text-destructive">{linkedTask.error}</p> : null}
      {linkedTask.loading ? <p role="status" className="p-6">در حال دریافت وظیفه…</p> : null}
      {linkedTask.record ? <TaskDetailModal key={linkedTask.id} task={linkedTask.record} onClose={linkedTask.close} onSave={(patch) => list.onSave(linkedTask.id!, patch)} onDelete={() => list.onDelete(linkedTask.id!)} /> : null}
      {active === "list" ? <MyTasksPage {...list} tasks={scopedTasks} onLoad={loadScopedTasks} scope={scope} /> : null}
      {active === "board" && !error ? <TasksKanban {...board} tasks={scopedTasks} scope={scope} /> : null}
      {active === "calendar" && !error ? <TasksCalendar {...calendar} tasks={scopedTasks} onOpenTask={id => linkedTask.open(id)} /> : null}
    </div>
  );
}
