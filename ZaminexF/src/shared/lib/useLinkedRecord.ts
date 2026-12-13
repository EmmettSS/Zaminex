import { useEffect, useState, useCallback } from "react";
import { apiFetch, readJson, apiErrorMessage, getCsrfToken } from "./apiClient";
import { usePageQuery } from "./pageQuery";

/** Retrieve the exact linked record independently of list filters and pagination. */
export function useLinkedRecord(resource: string, parameter: string, recordId?: string | null) {
  const { query, update } = usePageQuery();
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const rawId = recordId || query.get(parameter);
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? rawId : null;
  const [state, setState] = useState<{ id: string | null; record: Record<string, any> | null; error: string; loading: boolean }>({ id: null, record: null, error: "", loading: false });
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setState({ id, record: null, error: "", loading: true });
    void apiFetch(`${resource}${id}/`, { signal: controller.signal }, getCsrfToken())
      .then(async (response) => {
        const record = await readJson(response);
        if (!response.ok) throw new Error(apiErrorMessage(record, "این مورد در دسترس نیست یا اجازه مشاهده آن را ندارید."));
        if (!controller.signal.aborted) setState({ id, record, error: "", loading: false });
      })
      .catch((error) => { if (!controller.signal.aborted) setState({ id, record: null, error: error instanceof Error ? error.message : "دریافت اطلاعات ناموفق بود.", loading: false }); });
    return () => controller.abort();
  }, [id, resource, revision]);
  return { id, open: (recordId: string) => update({ [parameter]: recordId }), reload, record: state.id === id ? state.record : null, error: state.id === id ? state.error : "", loading: Boolean(id) && (state.id !== id || state.loading), close: () => update({ [parameter]: null }) };
}
