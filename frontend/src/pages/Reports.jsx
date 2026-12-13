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
  return (
    <>
      <PageHeader title="Reports" />
      <div className="space-y-6">
        <Panel>
          {preds.loading ? <Loading /> : preds.error ? <ErrorState message={preds.error} /> : !preds.data.items.length ? <EmptyState title="No reports yet" /> : (
            <Table data-testid="reports-predictions-table">
              <TableHeader><TableRow><TableHead>ID</TableHead><TableHead>Date</TableHead><TableHead>Model</TableHead><TableHead className="text-right">Risk</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Report</TableHead></TableRow></TableHeader>
              <TableBody>
                {preds.data.items.map((p) => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => setOpenId(p.id)} data-testid={`report-row-${p.id}`}>
                    <TableCell>{p.id}</TableCell>
                    <TableCell>{fmtDate(p.created_at)}</TableCell>
                    <TableCell>{MODEL_NAMES[p.model_type]}</TableCell>
                    <TableCell className="text-right">{pct(p.probability, 1)}</TableCell>
                    <TableCell><RiskBadge category={p.risk_category} /></TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}><PdfButton path={`/reports/prediction/${p.id}`} name={`report_${p.id}.pdf`} testId={`report-pdf-${p.id}`} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
        <PredictionDetailDialog id={openId} onClose={() => setOpenId(null)} onChanged={preds.reload} />
      </div>
    </>
  );
}
