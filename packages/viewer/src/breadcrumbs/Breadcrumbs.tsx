import { Fragment } from "react";
import { Mark } from "../icons";

export function Breadcrumbs({ trail, onGo }: { trail: { label: string; path: string[] }[]; onGo: (path: string[]) => void }) {
  return (
    <nav className="crumbs" aria-label="Zoom level">
      {trail.map((t, i) => (
        <Fragment key={t.path.join("/") || "root"}>
          {i > 0 && <Mark name="next" size={16} />}
          {i === trail.length - 1 ? <b aria-current="page">{t.label}</b> : <button onClick={() => onGo(t.path)}>{t.label}</button>}
        </Fragment>
      ))}
    </nav>
  );
}
