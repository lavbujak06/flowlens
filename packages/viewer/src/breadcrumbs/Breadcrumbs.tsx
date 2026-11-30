export function Breadcrumbs({ trail, onGo }: { trail: { label: string; path: string[] }[]; onGo: (path: string[]) => void }) {
  return (
    <nav aria-label="Zoom level" className="flex flex-wrap items-center gap-1 text-sm">
      {trail.map((t, i) => {
        const last = i === trail.length - 1;
        return (
          <span key={t.path.join("/") || "root"} className="flex items-center gap-1">
            {i > 0 && <span style={{ color: "var(--neon-dim)" }}>›</span>}
            {last
              ? <span aria-current="page" className="neon-text font-semibold tracking-wide">{t.label}</span>
              : <button onClick={() => onGo(t.path)} className="rounded px-1.5 py-0.5 text-[var(--ink-muted)] hover:bg-[var(--neon-faint)] hover:text-[var(--neon)]">{t.label}</button>}
          </span>
        );
      })}
    </nav>
  );
}
