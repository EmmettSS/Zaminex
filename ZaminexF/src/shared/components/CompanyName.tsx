import { useEffect, useState } from "react";
import { apiFetch, readJson } from "../lib/apiClient";

export function CompanyName() {
  const [name, setName] = useState("");
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await apiFetch("/common/api/company-settings/");
        if (!response.ok) return;
        const data = await readJson(response);
        if (active && typeof data.companyName === "string") setName(data.companyName.trim());
      } catch {
        // An unavailable optional heading must not prevent using the page.
      }
    })();
    return () => { active = false; };
  }, []);
  return name || null;
}
