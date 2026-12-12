import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Panel } from "@/components/common";
import { cn } from "@/lib/utils";

export const FLAG_STYLES = {
  "Training Priority": "bg-rose-50 text-rose-700 border-rose-200",
  "Further Review": "bg-amber-50 text-amber-700 border-amber-200",
  "Normal Observation": "bg-slate-50 text-slate-700 border-slate-200",
  "Insufficient Data": "bg-white text-slate-400 border-slate-200",
};
const ORDER = { "Training Priority": 0, "Further Review": 1, "Normal Observation": 2, "Insufficient Data": 3 };
const PAGE = 15;

export const FlagBadge = ({ flag }) => (
  <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium", FLAG_STYLES[flag])}>{flag}</span>
);

export default function CollectorTable({ block, labRate, minSamples }) {
  const [q, setQ] = useState("");
  const [flag, setFlag] = useState("all");
  const [page, setPage] = useState(1);
  const rows = useMemo(() => block.rows
    .filter((r) => (flag === "all" || r.flag === flag) && r.category.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => ORDER[a.flag] - ORDER[b.flag] || b.rate - a.rate || b.total - a.total), [block, q, flag]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const counts = block.rows.reduce((a, r) => ({ ...a, [r.flag]: (a[r.flag] || 0) + 1 }), {});

  return (
    <Panel title="Collector performance" testId="collector-panel"
      subtitle={`Hemolysis rate = hemolysed ÷ total specimens × 100 · lab average ${(labRate * 100).toFixed(1)}% · ${block.missing.toLocaleString()} specimens have no collector recorded`}>
      <div className="mb-4 flex flex-wrap gap-2">
        {Object.keys(ORDER).map((f) => (
          <button key={f} type="button" onClick={() => { setFlag(flag === f ? "all" : f); setPage(1); }} data-testid={`collector-flag-filter-${f.toLowerCase().replace(/ /g, "-")}`}
            className={cn("rounded-full border px-3 py-1 text-xs transition-colors", flag === f ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50")}>
            {f} · {counts[f] || 0}
          </button>
        ))}
        <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search collector ID" className="ml-auto h-8 w-52" data-testid="collector-search-input" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-testid="collector-table">
          <thead className="text-left text-[11px] uppercase tracking-wider text-slate-400">
            <tr>{["Collector ID", "Total samples", "Hemolysed", "Hemolysis rate", "95% CI", "Met redraw criteria", "Recommendation"].map((h) => <th key={h} className="pb-2 pr-4 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.category} className="border-t border-slate-100" data-testid="collector-row">
                <td className="py-2 pr-4 font-mono text-xs">{r.category}</td>
                <td className="py-2 pr-4">{r.total}</td>
                <td className="py-2 pr-4">{r.hemolysed}</td>
                <td className="py-2 pr-4 font-medium">{(r.rate * 100).toFixed(1)}%</td>
                <td className="py-2 pr-4 text-xs text-slate-500">{(r.ci_low * 100).toFixed(1)}–{(r.ci_high * 100).toFixed(1)}%</td>
                <td className="py-2 pr-4">{r.redraw}</td>
                <td className="py-2 pr-4"><FlagBadge flag={r.flag} /></td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={7} className="py-6 text-center text-slate-400">No collectors match.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
        <span>{rows.length.toLocaleString()} collectors</span>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="collector-prev-page">Previous</Button>
          <span>{page} / {pages}</span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)} data-testid="collector-next-page">Next</Button>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Labels: <b>Insufficient Data</b> — fewer than {minSamples} specimens. <b>Training Priority</b> — the lower bound of the 95% confidence interval is above the lab average.{" "}
        <b>Further Review</b> — rate is at least 1.5× the lab average but not statistically clear. <b>Normal Observation</b> — everything else. Labels describe observed rates only and are for review by authorised laboratory staff.
      </p>
    </Panel>
  );
}

export const FilterSelect = ({ label, value, options, onChange, testId }) => (
  <div className="min-w-[160px]">
    <div className="eyebrow mb-1">{label}</div>
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
      <SelectTrigger className="h-9 bg-white" data-testid={testId}><SelectValue /></SelectTrigger>
      <SelectContent className="max-h-72 bg-white">
        <SelectItem value="all">All</SelectItem>
        {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
);
