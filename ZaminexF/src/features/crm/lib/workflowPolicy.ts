import { useEffect, useState } from "react";
import { apiFetch } from "../../../shared/lib/apiClient";

export type WorkflowPolicy = {
  auto_accept_property_leads?: boolean;
  auto_accept_inquiries?: boolean;
  default_assignment_due_days?: number;
};
export const POLICY_EVENT = "zaminex:workflow-policy-changed";
export function manualReception(policy: WorkflowPolicy | null, kind: "property" | "inquiry") {
  return !(kind === "property" ? policy?.auto_accept_property_leads : policy?.auto_accept_inquiries);
}
export function showReception(policy: WorkflowPolicy | null) {
  return manualReception(policy, "property") || manualReception(policy, "inquiry");
}
export function useWorkflowPolicy() {
  const [policy, setPolicy] = useState<WorkflowPolicy | null>(null);
  useEffect(() => {
    let live = true;
    let sequence = 0;
    const load = async () => {
      const request = ++sequence;
      try {
        const response = await apiFetch("/crm/api/workflow-settings/policy/", {method: "GET"});
        if (response.ok) {
          const data = await response.json();
          if (live && request === sequence && typeof data.auto_accept_property_leads === "boolean" && typeof data.auto_accept_inquiries === "boolean") setPolicy(data);
        }
      } catch { /* Keep the last known UI; server authorization remains authoritative. */ }
    };
    void load();
    const onStorage = (event: StorageEvent) => { if (event.key === POLICY_EVENT) void load(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(POLICY_EVENT, load);
    window.addEventListener("focus", load);
    const timer = window.setInterval(load, 30000);
    return () => { live = false; window.clearInterval(timer); window.removeEventListener("storage", onStorage); window.removeEventListener(POLICY_EVENT, load); window.removeEventListener("focus", load); };
  }, []);
  return policy;
}
export function refreshWorkflowPolicy() {
  window.dispatchEvent(new Event(POLICY_EVENT));
  try { window.localStorage.setItem(POLICY_EVENT, String(Date.now())); } catch { /* Storage can be disabled. */ }
}
