import { useEffect, useState } from "react";
import { Badge } from "../../../shared/components/ui/Badge";
import type { Row } from "../types";

export function useAppraisalExpired(record: Row | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const deadline = record?.due_at ? new Date(record.due_at).getTime() : NaN;
  return record?.stage === "appraisal" && Number.isFinite(deadline) && deadline <= now;
}

export function AppraisalDeadline({ record }: { record: Row }) {
  const expired = useAppraisalExpired(record);
  if (!expired) return null;
  return <Badge label="مهلت کارشناسی گذشته" variant="danger" />;
}
