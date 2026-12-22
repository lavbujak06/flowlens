import type { FlowNode } from "@flowlens/schema";
import { nameList } from "../map/text";

/** Files a part stands for, including those of everything inside it. */
export function filesOf(node: FlowNode): string[] {
  if (node.kind === "module") return node.files;
  if (node.kind === "actor") return [];
  return [...new Set([...(node.files ?? []), ...(node.children ?? []).flatMap(filesOf)])];
}

/** A question the reader can paste into Claude Code. It names real files, so Claude can read them first. */
export function questionFor(node: FlowNode): string {
  if (node.kind === "actor")
    return `Explain how "${node.label}" connects to this project, in plain English. What do they send in, what do they get back, and which parts handle it?`;
  const files = filesOf(node), where = files.length ? ` Start with ${nameList(files)}.` : "";
  const what = node.kind === "module" ? `"${node.label}"` : `the "${node.label}" part of this project`;
  return `Explain ${what} to me in plain English.${where} Tell me what comes in, how it decides, what goes out, and what else could break if I change it.`;
}

/** Some browsers refuse the clipboard. Then the older way is tried, and the caller shows the text either way. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the older way */ }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.cssText = "position:fixed;opacity:0";
  document.body.append(area);
  area.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { area.remove(); }
}
