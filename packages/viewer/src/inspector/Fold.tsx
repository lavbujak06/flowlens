import type { ReactNode } from "react";
import { Mark } from "../icons";

/** A named row that opens. Rows in the same group close each other, so one is open at a time. */
export function Fold({ group, title, side, children }: { group: string; title: string; side?: string; children: ReactNode }) {
  return (
    <details name={group}>
      <summary><b>{title}</b>{side && <span>{side}</span>}<Mark name="down" size={16} /></summary>
      <div>{children}</div>
    </details>
  );
}

export const FileList = ({ files }: { files: string[] }) => <>{files.map((f) => <code key={f}>{f}</code>)}</>;
