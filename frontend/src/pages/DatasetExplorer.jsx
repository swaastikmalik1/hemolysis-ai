import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, EyeOff, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState, Loading, Notice, PageHeader, Panel, StatCard, Tag } from "@/components/common";
import { ValueBar } from "@/charts/Charts";
import { useApi } from "@/hooks/useApi";
import { download, errMsg } from "@/lib/api";
import { pct } from "@/lib/format";

const heat = (v) => {
  if (v === null) return "#F8FAFC";
  const a = Math.min(1, Math.abs(v));
  return v >= 0 ? `rgba(225,29,72,${0.08 + a * 0.75})` : `rgba(2,132,199,${0.08 + a * 0.75})`;
};

const Heatmap = ({ corr }) => (
  <div className="overflow-x-auto" data-testid="correlation-heatmap">
    <table className="border-separate border-spacing-1 text-[10.5px]">
      <thead><tr><th />{corr.columns.map((c) => <th key={c} className="max-w-[80px] -rotate-0 px-1 text-left font-mono font-normal text-slate-500">{c}</th>)}</tr></thead>
      <tbody>
        {corr.matrix.map((row, i) => (
          <tr key={i}>
            <td className="pr-2 font-mono text-slate-500">{corr.columns[i]}</td>
            {row.map((v, j) => <td key={j} title={`${corr.columns[i]} × ${corr.columns[j]}: ${v}`} className="h-9 w-14 rounded text-center font-mono" style={{ background: heat(v), color: Math.abs(v || 0) > 0.6 ? "#fff" : "#0F172A" }}>{v === null ? "—" : v.toFixed(2)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const ColumnCard = ({ c, onFilter }) => (
  <div className="panel p-5" data-testid={`column-card-${c.name}`}>
    <div className="flex items-start justify-between gap-2">
      <div className="font-mono text-[13px] font-medium text-slate-900">{c.name}</div>
      <div className="flex gap-1">{c.sensitive && <Tag tone="amber">sensitive</Tag>}<Tag>{c.dtype}</Tag></div>
    </div>
    <div className="mt-2 flex gap-4 text-[11.5px] text-slate-500"><span>{c.unique} unique</span><span className={c.missing ? "text-rose-600" : ""}>{c.missing} missing ({c.missing_pct.toFixed(1)}%)</span></div>
    {c.summary && (
      <div className="mt-3 grid grid-cols-4 gap-2 text-[11px]">
        {["mean", "std", "min", "max"].map((k) => <div key={k}><div className="text-slate-400">{k}</div><div className="font-mono text-slate-800">{c.summary[k]?.toFixed(2)}</div></div>)}
      </div>
    )}
    {c.top_values && (
      <div className="mt-3 space-y-1">
        {c.top_values.slice(0, 5).map((t) => (
          <button key={t.value} onClick={() => onFilter(c.name, t.value)} className="flex w-full items-center justify-between rounded px-1 text-left text-[11.5px] hover:bg-slate-50" title="Filter table by this value">
            <span className="truncate text-slate-700">{t.value}</span><span className="font-mono text-slate-400">{t.count}</span>
          </button>
        ))}
      </div>
    )}
  </div>
);

export default function DatasetExplorer() {
  const [key, setKey] = useState("hemolysis");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState({});
  const [sensitive, setSensitive] = useState(false);
  const profile = useApi(`/datasets/${key}/profile`);
  const params = { page, page_size: 25, search: q, filters: JSON.stringify(filters), include_sensitive: sensitive };
  const rows = useApi(`/datasets/${key}/rows`, params);

  const switchKey = (k) => { setKey(k); setPage(1); setFilters({}); setQ(""); setSearch(""); };
  const addFilter = (col, val) => { setFilters((f) => ({ ...f, [col]: val })); setPage(1); };
  const exportCsv = () => {
    const qs = new URLSearchParams({ search: q, filters: JSON.stringify(filters), include_sensitive: sensitive }).toString();
    download(`/datasets/${key}/export?${qs}`, `${key}_dataset_export.csv`).then(() => toast.success("Export downloaded")).catch((e) => toast.error(errMsg(e)));
  };
  const meta = profile.data?.meta;
  const pages = rows.data ? Math.max(1, Math.ceil(rows.data.total / 25)) : 1;
  const numeric = profile.data?.columns.filter((c) => c.histogram) || [];

  return (
    <>
      <PageHeader eyebrow="Dataset explorer" title="Training datasets"
        description="Browse the datasets the models were trained on. These are separate from your prediction history. Identifier columns are never displayed." />
      <Tabs value={key} onValueChange={switchKey}>
        <TabsList className="mb-6">
          <TabsTrigger value="hemolysis" data-testid="dataset-tab-hemolysis">prepared_data.csv</TabsTrigger>
          <TabsTrigger value="pre_analytical" data-testid="dataset-tab-pre">pre_analytical_hemolysis_data.csv</TabsTrigger>
        </TabsList>
      </Tabs>
      {profile.loading ? <Loading label="Profiling dataset…" /> : profile.error ? <ErrorState message={profile.error} /> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Rows" value={meta.rows.toLocaleString()} testId="dataset-rows" />
            <StatCard label="Visible columns" value={meta.columns} testId="dataset-columns" />
            <StatCard label="Positive label rate" value={pct(meta.positive_rate, 2)} hint={meta.target} testId="dataset-positive-rate" />
            <StatCard label="Origin" value={meta.synthetic ? "Synthetic" : "Project data"} hint={meta.synthetic ? "SYNTHETIC_NOT_CLINICAL" : "De-identified codes"} testId="dataset-origin" />
          </div>
          <Notice icon={EyeOff}>{meta.description} Hidden identifier columns: <span className="font-mono">{meta.hidden_identifier_columns.join(", ") || "none"}</span>.{meta.sensitive_columns.length > 0 && " Demographic columns are hidden by default."}</Notice>

          <Panel title="Records" subtitle={rows.data ? `${rows.data.total.toLocaleString()} matching rows` : ""}
            action={<Button size="sm" variant="outline" className="rounded-full text-xs" onClick={exportCsv} data-testid="dataset-export-btn"><Download className="mr-1.5 h-3.5 w-3.5" />Download selection</Button>}>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <form onSubmit={(e) => { e.preventDefault(); setQ(search); setPage(1); }} className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search all columns, press Enter" className="h-9 w-72 pl-9" data-testid="dataset-search-input" />
              </form>
              {Object.entries(filters).map(([c, v]) => (
                <button key={c} onClick={() => { const n = { ...filters }; delete n[c]; setFilters(n); setPage(1); }} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[11px] text-slate-600 hover:border-rose-200 hover:text-rose-700" data-testid={`dataset-filter-chip-${c}`}>
                  {c} = {v} ×
                </button>
              ))}
              {meta.sensitive_columns.length > 0 && (
                <label className="ml-auto flex items-center gap-2 text-xs text-slate-500">
                  <Switch checked={sensitive} onCheckedChange={setSensitive} data-testid="dataset-sensitive-toggle" /> Show demographic columns
                </label>
              )}
            </div>
            {rows.loading ? <Loading /> : rows.error ? <ErrorState message={rows.error} /> : (
              <>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <Table data-testid="dataset-table">
                    <TableHeader><TableRow>{rows.data.columns.map((c) => <TableHead key={c} className="whitespace-nowrap bg-slate-50 font-mono text-[11px]">{c}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>
                      {rows.data.rows.map((r, i) => <TableRow key={i}>{rows.data.columns.map((c) => <TableCell key={c} className="whitespace-nowrap text-xs">{r[c] === null ? <span className="text-slate-300">null</span> : String(r[c])}</TableCell>)}</TableRow>)}
                    </TableBody>
                  </Table>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                  <span data-testid="dataset-page-info">Page {page} of {pages.toLocaleString()}</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="dataset-prev-page"><ChevronLeft className="h-4 w-4" /></Button>
                    <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)} data-testid="dataset-next-page"><ChevronRight className="h-4 w-4" /></Button>
                  </div>
                </div>
              </>
            )}
          </Panel>

          <div>
            <div className="eyebrow mb-3">Columns · types · missing values · distributions (click a value to filter)</div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {profile.data.columns.filter((c) => sensitive || !c.sensitive).map((c) => <ColumnCard key={c.name} c={c} onFilter={addFilter} />)}
            </div>
          </div>

          {numeric.length > 0 && (
            <div className="grid gap-6 lg:grid-cols-2">
              {numeric.slice(0, 4).map((c) => (
                <Panel key={c.name} title={`Distribution · ${c.name}`}>
                  <ValueBar data={c.histogram} dataKey="count" nameKey="bin" name="Rows" color="#334155" height={Math.min(360, c.histogram.length * 16 + 40)} />
                </Panel>
              ))}
            </div>
          )}
          <Panel title="Correlation heatmap" subtitle="Pearson correlation between numeric columns (association only)"><Heatmap corr={profile.data.correlation} /></Panel>
        </div>
      )}
    </>
  );
}
