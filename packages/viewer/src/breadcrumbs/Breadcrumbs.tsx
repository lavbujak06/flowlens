export function Breadcrumbs({ trail, onGo }: { trail: { label: string; path: string[] }[]; onGo: (path: string[]) => void }) {
  return (
    <nav aria-label="Zoom level" className="flex flex-wrap items-center gap-1 text-sm">
      {trail.map((t, i) => {
        const last = i === trail.length - 1;
        return (
          <span key={t.path.join("/") || "root"} className="flex items-center gap-1">
            {i > 0 && <span className="text-slate-300">›</span>}
            {last
              ? <span aria-current="page" className="font-semibold">{t.label}</span>
              : <button onClick={() => onGo(t.path)} className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900">{t.label}</button>}
          </span>
        );
      })}
    </nav>
  );
}
