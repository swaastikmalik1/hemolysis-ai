import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Download, History as HistoryIcon, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, Loading, PageHeader, Panel, RiskBadge, Tag } from "@/components/common";
import PredictionDetailDialog from "@/components/PredictionDetailDialog";
import { useApi } from "@/hooks/useApi";
import { download, errMsg } from "@/lib/api";
import { MODEL_NAMES, fmtDate, pct } from "@/lib/format";

const ALL = "__all__";
const Filter = ({ value, onChange, options, placeholder, testId }) => (
  <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)}>
    <SelectTrigger className="h-9 w-44 bg-white" data-testid={testId}><SelectValue placeholder={placeholder} /></SelectTrigger>
    <SelectContent className="bg-white"><SelectItem value={ALL}>{placeholder}</SelectItem>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
  </Select>
);

export default function History() {
  const [sp, setSp] = useSearchParams();
  const [search, setSearch] = useState(sp.get("q") || "");
  const [f, setF] = useState({ q: sp.get("q") || "", model_type: "", risk_category: "", review_status: "", source: "" });
  const [page, setPage] = useState(1);
  const params = { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, page_size: 20 };
  const { data, loading, error, reload } = useApi("/predictions", params);
  const openId = sp.get("open");
  const set = (k) => (v) => { setF((s) => ({ ...s, [k]: v })); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / 20)) : 1;
  const exportCsv = () => {
    const qs = new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v))).toString();
    download(`/predictions/export?${qs}`, "hemoguard_predictions.csv").then(() => toast.success("Export downloaded")).catch((e) => toast.error(errMsg(e)));
  };

  return (
    <>
      <PageHeader eyebrow="Prediction history" title="Saved predictions"
        description="Every prediction is stored with its inputs, probability, threshold and model version. Reviewers can add notes and mark records reviewed — the original model output is never editable."
        actions={<Button variant="outline" className="rounded-full" onClick={exportCsv} data-testid="history-export-btn"><Download className="mr-2 h-4 w-4" />Export CSV</Button>} />
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-5">
          <form onSubmit={(e) => { e.preventDefault(); set("q")(search); }} className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by prediction ID" className="h-9 w-60 pl-9" data-testid="history-search-input" />
          </form>
          <Filter value={f.model_type} onChange={set("model_type")} options={Object.entries(MODEL_NAMES)} placeholder="All models" testId="history-filter-model" />
          <Filter value={f.risk_category} onChange={set("risk_category")} options={["Low", "Moderate", "High"].map((c) => [c, c])} placeholder="All categories" testId="history-filter-category" />
          <Filter value={f.review_status} onChange={set("review_status")} options={["Pending review", "Reviewed", "Not flagged"].map((c) => [c, c])} placeholder="All review states" testId="history-filter-review" />
          <Filter value={f.source} onChange={set("source")} options={[["single", "Individual"], ["batch", "Batch"]]} placeholder="All sources" testId="history-filter-source" />
        </div>
        {loading ? <div className="px-5"><Loading /></div> : error ? <div className="p-5"><ErrorState message={error} onRetry={reload} /></div> : data.items.length === 0 ? (
          <div className="p-6"><EmptyState icon={HistoryIcon} title="No predictions found" description="Run a prediction or adjust the filters." testId="history-empty-state" /></div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table data-testid="history-table">
                <TableHeader><TableRow><TableHead className="pl-5">Prediction ID</TableHead><TableHead>Timestamp</TableHead><TableHead>Model</TableHead><TableHead className="text-right">Probability</TableHead><TableHead className="text-right">Threshold</TableHead><TableHead>Category</TableHead><TableHead>Review</TableHead><TableHead>Version</TableHead></TableRow></TableHeader>
                <TableBody>
                  {data.items.map((r) => (
                    <TableRow key={r.id} className="cursor-pointer" onClick={() => setSp({ open: r.id })} data-testid={`history-row-${r.id}`}>
                      <TableCell className="pl-5 font-mono text-xs">{r.id}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-slate-500">{fmtDate(r.created_at)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{MODEL_NAMES[r.model_type]}{r.source === "batch" && <Tag className="ml-2">batch</Tag>}</TableCell>
                      <TableCell className="text-right font-medium">{pct(r.probability, 2)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.threshold.toFixed(3)}</TableCell>
                      <TableCell><RiskBadge category={r.risk_category} /></TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{r.review_status}</TableCell>
                      <TableCell className="font-mono text-[10.5px] text-slate-400">{r.model_version.sha256}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between p-5 text-xs text-slate-500">
              <span data-testid="history-total">{data.total} records · page {page} of {pages}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="history-prev-page"><ChevronLeft className="h-4 w-4" /></Button>
                <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)} data-testid="history-next-page"><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </>
        )}
      </Panel>
      <PredictionDetailDialog id={openId} onClose={() => setSp({})} onChanged={reload} />
    </>
  );
}
