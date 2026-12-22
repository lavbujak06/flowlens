import type { ReactElement } from "react";
import type { IconType } from "@flowlens/schema";

/** One simple 24x24 stroke icon per registry key. Add a key to ICONS and TypeScript
 *  forces an entry here, so the viewer can never lack an icon the schema allows. */
const paths: Record<IconType, ReactElement> = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  screen: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  api: <><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14" /></>,
  service: <><rect x="3" y="4" width="18" height="6" rx="1.5" /><rect x="3" y="14" width="18" height="6" rx="1.5" /><path d="M7 7h.01M7 17h.01" /></>,
  "ai-model": <><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" /></>,
  database: <><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>,
  storage: <><path d="M3 8l2-4h14l2 4v11a1 1 0 01-1 1H4a1 1 0 01-1-1z" /><path d="M3 8h18M10 12h4" /></>,
  auth: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></>,
  "external-api": <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" /></>,
  "file-module": <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /></>,
  decision: <><path d="M12 3l9 9-9 9-9-9z" /></>,
  webhook: <><circle cx="7" cy="17" r="3" /><circle cx="17" cy="17" r="3" /><circle cx="12" cy="6" r="3" /><path d="M12 9l-4 5M10 17h4M14 9l3 5" /></>,
  queue: <><rect x="3" y="7" width="5" height="10" rx="1" /><rect x="10" y="7" width="5" height="10" rx="1" /><path d="M18 9l3 3-3 3" /></>,
  job: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" /></>,
  config: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></>,
};

export function Icon({ name, size = 24 }: { name: IconType; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden>{paths[name]}</svg>
  );
}

/** Small marks for buttons and rows. */
const marks = {
  close: "M4.5 4.5l9 9M13.5 4.5l-9 9",
  tick: "M3.5 9.5l3.7 3.7 7.3-8",
  down: "M4.5 7L9 11.5 13.5 7",
  next: "M7 4.5L11.5 9 7 13.5",
  copy: "M6.5 6.5h8v8h-8zM11.5 6.5v-3h-8v8h3",
  info: "M9 8v5M9 5.2v.1",
  plus: "M9 3.5v11M3.5 9h11",
  minus: "M3.5 9h11",
  fit: "M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4",
};

export function Mark({ name, size = 18 }: { name: keyof typeof marks; size?: number }) {
  return <svg className="mark" width={size} height={size} viewBox="0 0 18 18" aria-hidden><path d={marks[name]} /></svg>;
}
