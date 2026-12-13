import { resolveTaskTarget, workTargetPath, openWorkPath } from "../lib/notificationTarget";

import {usePermissions} from "../lib/permissions";

export function TaskRelatedLink({ task, onOpen }: { task: Record<string, unknown>; onOpen?: () => void }) {
  const {can} = usePermissions();
  const target = resolveTaskTarget(task);
  if (task.supplyFileId && (!can("property.view") || !can("listing.view"))) return null;
  if (!target) return null;
  const path = workTargetPath(target);
  return (
    <a href={path} className="inline-flex mt-2 text-xs font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2" onClick={(event) => {
      event.stopPropagation();
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onOpen?.();
      openWorkPath(path);
    }}>
      {task.supplyFileId ? "مشاهده عرضه در ملک" : target.page === "property-detail" ? "مشاهده ملک" : "مشاهده پرونده"}
    </a>
  );
}
