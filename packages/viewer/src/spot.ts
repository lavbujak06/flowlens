export type Tab = "map" | "quiz" | "vulns" | "gaps";
const TABS: Tab[] = ["map", "quiz", "vulns", "gaps"];

/** Where the reader is: the level, the tab, and the card that is open. */
export interface Spot { path: string[]; tab: Tab; card: string | null }

/** The place as the last bit of the address, such as #quiz/voice-pipeline or #map/voice-pipeline?size-check. Empty for the start. */
export function hashOf({ path, tab, card }: Spot): string {
  if (tab === "map" && !path.length && !card) return "";
  return `#${[tab, ...path].join("/")}${card ? `?${card}` : ""}`;
}

/** The place in the address now. Parts that are not on the map are dealt with by whoever uses it. */
export function readHash(hash = location.hash): Spot {
  const [place = "", card] = hash.replace(/^#/, "").split("?"), [tab, ...path] = place.split("/").filter(Boolean);
  return TABS.includes(tab as Tab) ? { tab: tab as Tab, path, card: card || null } : { tab: "map", path: [], card: null };
}
