import { buildAppPath } from "../../../shared/lib/appRouting";
import { tehranCalendarDate } from "../../../shared/lib/jdate";

/** A metric's destination must describe the same set that was counted. */
export function reportMetricTarget(key: string, role: string, range: {from: string; to: string}, now = new Date()): string | null {
  if (key === "today_activity") {
    const day = tehranCalendarDate(now.toISOString());
    return `${buildAppPath("activity")}?tab=activity&from=${day}&to=${day}&mine=1`;
  }
  if (key === "open_deals" || key === "my_open_deals") return `${buildAppPath("crm-deals")}?active=1${key === "my_open_deals" ? "&mine=1" : ""}`;
  if (key === "open_inquiries") return `${buildAppPath("crm-inquiries")}?status=ACTIVE`;
  if (key === "unassigned_inquiries") return `${buildAppPath("crm-pipelines")}?kind=inquiries&unassigned=1`;
  if (key === "unassigned_leads") return `${buildAppPath("crm-pipelines")}?kind=leads&unassigned=1`;
  if (key === "active_listings") return `${buildAppPath("property-files")}?status=ACTIVE&responsibility=${["admin", "general_manager", "internal_manager"].includes(role) ? "all" : role === "range_manager" ? "range" : "mine"}`;
  if (key === "new_contracts") return `${buildAppPath("crm-contracts")}?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  if (key === "overdue_followups" || key === "overdue_tasks") return `${buildAppPath("my-tasks")}?view=board&scope=${role === "consultant" ? "mine" : "team"}&overdue=1`;
  return null;
}
