import { useState } from "react";
import PredictionDetailDialog from "@/components/PredictionDetailDialog";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, Loading, PageHeader, Panel, RiskBadge } from "@/components/common";
import { useApi } from "@/hooks/useApi";
import { download, errMsg } from "@/lib/api";
import { MODEL_NAMES, fmtDate, pct } from "@/lib/format";

const PdfButton = ({ path, name, testId }) => {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await download(path, name);
      toast.success("Report downloaded");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="sm" variant="outline" className="h-8 rounded-full text-xs" onClick={go} disabled={busy} data-testid={testId}>
      {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FileText className="mr-1.5 h-3.5 w-3.5" />}PDF
    </Button>
  );
};

export default function Reports() {
  const [openId, setOpenId] = useState(null);
  const preds = useApi("/predictions", { source: "single", page_size: 30 });
  const jobs = useApi("/batch");
  const done = (jobs.data || []).filter((j) => j.status === "completed");
  return (
    <>
      <PageHeader eyebrow="Reports" title="PDF report generation"
        description="Download polished PDF reports for individual predictions and batch analyses. Each report includes inputs, probability, threshold, SHAP chart where available, rule-based observations, review recommendation, limitations and disclaimer." />
      <div className="space-y-6">
        <Panel title="Individual prediction reports" subtitle="30 most recent individual predictions">
          {preds.loading ? <Loading /> : preds.error ? <ErrorState message={preds.error} /> : !preds.data.items.length ? <EmptyState title="No individual predictions" description="Run a prediction to create a report." /> : (
            <Table data-testid="reports-predictions-table">
              <TableHeader><TableRow><TableHead>Prediction</TableHead><TableHead>Created</TableHead><TableHead>Model</TableHead><TableHead className="text-right">Probability</TableHead><TableHead>Category</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {preds.data.items.map((p) => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => setOpenId(p.id)} data-testid={`report-row-${p.id}`}>
                    <TableCell className="font-mono text-xs">{p.id}</TableCell>
                    <TableCell className="text-xs text-slate-500">{fmtDate(p.created_at)}</TableCell>
                    <TableCell className="text-xs">{MODEL_NAMES[p.model_type]}</TableCell>
                    <TableCell className="text-right">{pct(p.probability, 2)}</TableCell>
                    <TableCell><RiskBadge category={p.risk_category} /></TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}><PdfButton path={`/reports/prediction/${p.id}`} name={`report_${p.id}.pdf`} testId={`report-pdf-${p.id}`} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
        <PredictionDetailDialog id={openId} onClose={() => setOpenId(null)} onChanged={preds.reload} />
        <Panel title="Batch analysis reports" subtitle="Executive summary, distribution chart and top-probability rows">
          {jobs.loading ? <Loading /> : !done.length ? <EmptyState title="No completed batches" description="Complete a batch analysis to generate its report." /> : (
            <Table data-testid="reports-batches-table">
              <TableHeader><TableRow><TableHead>Batch</TableHead><TableHead>Created</TableHead><TableHead>Model</TableHead><TableHead>File</TableHead><TableHead className="text-right">High / processed</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {done.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="font-mono text-xs">{j.id}</TableCell>
                    <TableCell className="text-xs text-slate-500">{fmtDate(j.created_at)}</TableCell>
                    <TableCell className="text-xs">{MODEL_NAMES[j.model_type]}</TableCell>
                    <TableCell className="max-w-[180px] truncate text-xs">{j.filename}</TableCell>
                    <TableCell className="text-right text-xs">{j.summary?.high} / {j.summary?.processed}</TableCell>
                    <TableCell className="text-right"><PdfButton path={`/reports/batch/${j.id}`} name={`report_${j.id}.pdf`} testId={`report-batch-pdf-${j.id}`} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
