import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PredictionDetailDialog from "@/components/PredictionDetailDialog";
import { Activity, AlertOctagon, CheckCircle2, Droplets, Gauge, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, Loading, PageHeader, Panel, RiskBadge, StatCard, Tag } from "@/components/common";
import { RiskDonut, TrendChart } from "@/charts/Charts";
import { useApi } from "@/hooks/useApi";
import { MODEL_NAMES, fmtDate, pct } from "@/lib/format";

export const RecentTable = ({ rows, onOpen }) => (
  <div className="overflow-x-auto">
    <Table data-testid="recent-predictions-table">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>ID</TableHead><TableHead>Time</TableHead><TableHead>Model</TableHead><TableHead className="text-right">Probability</TableHead><TableHead>Category</TableHead><TableHead>Review</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id} className="cursor-pointer" onClick={() => onOpen(r.id)} data-testid={`recent-row-${r.id}`}>
            <TableCell className="font-mono text-xs">{r.id}</TableCell>
            <TableCell className="text-xs text-slate-500">{fmtDate(r.created_at)}</TableCell>
            <TableCell className="text-xs">{MODEL_NAMES[r.model_type]}{r.source === "batch" && <Tag className="ml-2">batch</Tag>}</TableCell>
            <TableCell className="text-right font-medium">{pct(r.probability, 2)}</TableCell>
            <TableCell><RiskBadge category={r.risk_category} /></TableCell>
            <TableCell className="text-xs text-slate-500">{r.review_status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

export default function Overview() {
  const navigate = useNavigate();
  const [openId, setOpenId] = useState(null);
  const { data, loading, error, reload } = useApi("/overview");
  if (loading) return <Loading label="Loading dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const empty = data.total === 0;
  return (
    <>
      <PageHeader
        title="Overview"
        actions={<Button variant="outline" className="rounded-full" onClick={reload} data-testid="overview-refresh-btn"><RefreshCcw className="mr-2 h-4 w-4" />Refresh</Button>}
      />
      {empty ? (
        <Panel>
          <EmptyState icon={Droplets} title="No predictions yet" testId="overview-empty-state"
            description="Run a sample quality assessment to see results here."
            action={<Button className="rounded-full bg-slate-900" onClick={() => navigate("/quality")} data-testid="run-first-prediction-btn">Assess sample quality</Button>} />
        </Panel>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Samples analyzed" value={data.total} icon={Activity} testId="kpi-total-samples" />
            <StatCard label="High-risk samples" value={data.high} icon={AlertOctagon} accent testId="kpi-high-risk" />
            <StatCard label="Low-risk samples" value={data.low} icon={CheckCircle2} testId="kpi-low-risk" />
            <StatCard label="Average predicted risk" value={pct(data.avg_probability, 1)} icon={Gauge} testId="kpi-avg-risk" />
          </div>
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
            <Panel title="Risk distribution"><RiskDonut data={data.distribution} /></Panel>
            <Panel title="Risk trend"><TrendChart data={data.trend} /></Panel>
          </div>
          <Panel title="Recent predictions">
            <RecentTable rows={data.recent} onOpen={setOpenId} />
          </Panel>
          <PredictionDetailDialog id={openId} onClose={() => setOpenId(null)} onChanged={reload} />
        </div>
      )}
    </>
  );
}
