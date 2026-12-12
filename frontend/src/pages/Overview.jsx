import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PredictionDetailDialog from "@/components/PredictionDetailDialog";
import { Activity, AlertOctagon, CheckCircle2, ClipboardList, Droplets, Gauge, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, Loading, PageHeader, Panel, RiskBadge, StatCard, Tag } from "@/components/common";
import { RiskDonut, StackedCategoryBar, TrendChart, ValueBar } from "@/charts/Charts";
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
        eyebrow="Overview"
        title="Laboratory quality overview"
        description="All metrics below are computed from the prediction records saved in this workspace. No live hospital statistics are shown."
        actions={<Button variant="outline" className="rounded-full" onClick={reload} data-testid="overview-refresh-btn"><RefreshCcw className="mr-2 h-4 w-4" />Refresh</Button>}
      />
      {empty ? (
        <Panel>
          <EmptyState icon={Droplets} title="No predictions yet" testId="overview-empty-state"
            description="Run your first assessment to populate the dashboard. Every prediction is stored with its inputs, threshold and model version."
            action={<div className="flex flex-wrap justify-center gap-2">
              <Button className="rounded-full bg-slate-900" onClick={() => navigate("/predict")} data-testid="run-first-prediction-btn">Run first hemolysis prediction</Button>
              <Button variant="outline" className="rounded-full" onClick={() => navigate("/quality")}>Assess sample quality</Button>
            </div>} />
        </Panel>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <StatCard label="Samples analyzed" value={data.total} icon={Activity} hint={`${data.by_model.hemolysis} Model A · ${data.by_model.pre_analytical} Model B`} testId="kpi-total-samples" />
            <StatCard label="High-risk samples" value={data.high} icon={AlertOctagon} accent hint="At or above decision threshold" testId="kpi-high-risk" />
            <StatCard label="Low-risk samples" value={data.low} icon={CheckCircle2} hint={`${data.moderate} moderate`} testId="kpi-low-risk" />
            <StatCard label="Average predicted risk" value={pct(data.avg_probability, 1)} icon={Gauge} hint="Mean model probability" testId="kpi-avg-risk" />
            <StatCard label="Flagged for review" value={data.flagged_for_review} icon={ClipboardList} hint={`${data.reviewed} reviewed`} testId="kpi-flagged-review" />
            <StatCard label="Recollection risk indicator" value={pct(data.recollection_indicator, 1)} icon={RefreshCcw} accent
              hint={data.redraw_exposure ? `Est. redraw exposure ${data.redraw_exposure.amount.toFixed(0)} (redraw_costs.csv)` : "Share of high-risk records"} testId="kpi-recollection-indicator" />
          </div>
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
            <Panel title="Hemolysis risk distribution" subtitle="Records by configurable risk category"><RiskDonut data={data.distribution} /></Panel>
            <Panel title="Risk trend" subtitle="Predictions per day, high-risk count and average probability"><TrendChart data={data.trend} /></Panel>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Risk by specimen type" subtitle="Model A records">
              {data.by_specimen.length ? <StackedCategoryBar data={data.by_specimen} testId="risk-by-specimen-chart" /> : <EmptyState title="No Model A records" description="Run a hemolysis prediction to compare specimen types." />}
            </Panel>
            <Panel title="Pre-analytical risk factors" subtitle="Share of Model B records triggering each transparent handling rule">
              {data.pre_factors.length ? (
                <ValueBar data={data.pre_factors.map((f) => ({ ...f, category: f.label }))} dataKey="share" name="Share of records" color="#E11D48" format={(v) => pct(v, 0)} testId="pre-factors-chart" />
              ) : <EmptyState title="No Model B records" description="Assess a sample's collection parameters to see factor prevalence." />}
            </Panel>
          </div>
          <Panel title="Prediction activity" subtitle="Most recent records — click a row for details">
            <RecentTable rows={data.recent} onOpen={setOpenId} />
          </Panel>
          <PredictionDetailDialog id={openId} onClose={() => setOpenId(null)} onChanged={reload} />
        </div>
      )}
    </>
  );
}
