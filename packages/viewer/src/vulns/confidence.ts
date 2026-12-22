import type { Vulnerability } from "@flowlens/schema";

/** What each confidence level means to the reader. */
export const CONFIDENCE: Record<Vulnerability["confidence"], { label: string; hint: string }> = {
  high: { label: "Confirmed", hint: "The code was followed all the way and nothing was found that stops this." },
  medium: { label: "Needs checking", hint: "It looks real, but reading the code could not settle it." },
};
