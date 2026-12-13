import { INQUIRY_STAGE_LABELS } from "./commercialDomain";
import { STAGE_LABELS_FA } from "./supplyDomain";
import type { Row } from "../types";

export function caseTimelineDetail(event: Row, subjectType: "property_case" | "inquiry"): string {
  const detail = String(event.detail ?? "");
  if (event.type !== "stage.changed") return detail;
  // Only the server-generated prefix is translated; the reason after · is user content.
  const stages = subjectType === "inquiry" ? INQUIRY_STAGE_LABELS : STAGE_LABELS_FA;
  const labels: Record<string, string> = stages;
  return detail.replace(/^([^·←]+?)\s*←\s*([^·←]+?)(?=\s*·|$)/, (_prefix, from: string, to: string) => {
    const label = (value: string) => {
      const key = value.trim();
      return labels[key.toLowerCase()] || (key === "—" ? "—" : "مرحله نامشخص");
    };
    return `${label(from)} ← ${label(to)}`;
  });
}
