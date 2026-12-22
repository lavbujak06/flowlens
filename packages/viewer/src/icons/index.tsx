import type { IconType } from "@flowlens/schema";
import { ICON_SHAPES } from "./shapes";

export function Icon({ name, size = 24 }: { name: IconType; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden dangerouslySetInnerHTML={{ __html: ICON_SHAPES[name] }} />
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
  play: "M6 4.2v9.6L13.8 9z",
  pause: "M6.5 4.5v9M11.5 4.5v9",
  back: "M11 4.5L6.5 9l4.5 4.5",
  again: "M14.5 9a5.5 5.5 0 11-1.8-4.1M13.2 2v3.4H9.8",
  fit: "M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4",
};

export function Mark({ name, size = 18 }: { name: keyof typeof marks; size?: number }) {
  return <svg className="mark" width={size} height={size} viewBox="0 0 18 18" aria-hidden><path d={marks[name]} /></svg>;
}
