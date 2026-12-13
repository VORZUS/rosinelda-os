import { Info } from "lucide-react";
import type { ReactNode } from "react";

export function StatusNotice({ children }: { children: ReactNode }) {
  return (
    <p
      className="flex items-start gap-2.5 rounded-control border border-accent/20 bg-accent-soft/70 px-4 py-3 text-xs leading-5 text-foreground sm:text-sm"
      role="note"
    >
      <Info aria-hidden="true" className="mt-0.5 shrink-0 text-accent" size={17} />
      <span>{children}</span>
    </p>
  );
}
