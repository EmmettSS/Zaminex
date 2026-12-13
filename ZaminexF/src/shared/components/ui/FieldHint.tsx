import { Info } from "lucide-react";
import { cx } from "../../lib/utils";
import type { ReactNode } from "react";

function FieldHint({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <p id={id} className={cx("mt-1 flex items-start gap-2 rounded-md border-r-2 border-primary/35 bg-secondary/45 px-2.5 py-1.5 text-xs leading-5 text-muted-foreground", className)}>
      <Info size="0.875rem" aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
      <span><span className="font-semibold text-primary">راهنما</span><span aria-hidden="true">: </span>{children}</span>
    </p>
  );
}

export { FieldHint };
