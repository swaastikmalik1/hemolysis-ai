import { useNavigate } from "react-router-dom";
import { Activity, AlertOctagon, CheckCircle2, Droplets, Gauge, RefreshCcw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, Loading, PageHeader, Panel, StatCard } from "@/components/common";
import { RiskDonut } from "@/charts/Charts";
import { useApi } from "@/hooks/useApi";
import { MODEL_NAMES, pct } from "@/lib/format";

const ComparisonTable = ({ rows }) => (
  <div className="overflow-x-auto">
    <Table data-testid="model-comparison-table">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Model</TableHead><TableHead className="text-right">Samples</TableHead><TableHead className="text-right">High risk</TableHead>
          <TableHead className="text-right">Moderate</TableHead><TableHead className="text-right">Low risk</TableHead><TableHead className="text-right">Average risk</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.model_type} data-testid={`comparison-row-${r.model_type}`}>
            <TableCell className="font-medium">{MODEL_NAMES[r.model_type]}</TableCell>
            <TableCell className="text-right">{r.total}</TableCell>
            <TableCell className="text-right">{r.high}</TableCell>
            <TableCell className="text-right">{r.moderate}</TableCell>
            <TableCell className="text-right">{r.low}</TableCell>
            <TableCell className="text-right">{r.avg_probability === null ? "—" : pct(r.avg_probability, 1)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

const ComparisonChart = ({ rows }) => {
  const data = rows.map((r) => ({ name: MODEL_NAMES[r.model_type], High: r.high, Moderate: r.moderate, Low: r.low }));
  return (
    <div className="h-64" data-testid="model-comparison-chart">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#F1F5F9" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} tickLine={false} axisLine={{ stroke: "#E2E8F0" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="High" stackId="a" fill="#E11D48" maxBarSize={70} />
          <Bar dataKey="Moderate" stackId="a" fill="#D97706" maxBarSize={70} />
          <Bar dataKey="Low" stackId="a" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={70} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default function Overview() {
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi("/overview");
  if (loading) return <Loading label="Loading dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Overview"
        actions={<Button variant="outline" className="rounded-full" onClick={reload} data-testid="overview-refresh-btn"><RefreshCcw className="mr-2 h-4 w-4" />Refresh</Button>} />
      {data.total === 0 ? (
        <Panel>
          <EmptyState icon={Droplets} title="No predictions yet" testId="overview-empty-state" description="Run a sample quality assessment to see results here."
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
            <Panel title="Model comparison"><ComparisonChart rows={data.comparison} /></Panel>
          </div>
          <Panel title="Model comparison summary"><ComparisonTable rows={data.comparison} /></Panel>
        </div>
      )}
    </>
  );
}
