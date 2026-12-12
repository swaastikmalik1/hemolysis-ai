import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, Loading, Notice, PageHeader, Panel } from "@/components/common";
import { RiskDonut, StackedCategoryBar, TrendChart, ValueBar } from "@/charts/Charts";
import { ImportanceBar } from "@/charts/Shap";
import { useApi } from "@/hooks/useApi";
import { MODEL_NAMES, pct } from "@/lib/format";

const ALL = "__all__";
const FilterSelect = ({ label, value, onChange, options, testId }) => (
  <div className="space-y-1">
    <div className="eyebrow">{label}</div>
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)}>
      <SelectTrigger className="h-9 w-44 rounded-lg bg-white" data-testid={testId}><SelectValue /></SelectTrigger>
      <SelectContent className="bg-white">
        <SelectItem value={ALL}>All</SelectItem>
        {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
);

const ChartOrEmpty = ({ data, children, label }) => (data?.length ? children : <EmptyState title="Insufficient data" description={`No matching records for ${label}.`} />);

const RecordsTab = ({ d }) => (
  <div className="space-y-6">
    <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
      <Panel title="Overall risk distribution" subtitle={`${d.total} records`}><RiskDonut data={d.distribution} /></Panel>
      <Panel title="Risk trend over time"><TrendChart data={d.trend} /></Panel>
    </div>
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Risk by specimen type" subtitle="Model A"><ChartOrEmpty data={d.by_specimen} label="specimen type"><StackedCategoryBar data={d.by_specimen} testId="analytics-specimen-chart" /></ChartOrEmpty></Panel>
      <Panel title="Risk by nursing unit" subtitle="Model A · top units by record count"><ChartOrEmpty data={d.by_nursing_unit} label="nursing unit"><StackedCategoryBar data={d.by_nursing_unit} layout="vertical" height={300} testId="analytics-unit-chart" /></ChartOrEmpty></Panel>
      <Panel title="Risk by collection method" subtitle="Model B"><ChartOrEmpty data={d.by_collection_method} label="collection method"><StackedCategoryBar data={d.by_collection_method} testId="analytics-method-chart" /></ChartOrEmpty></Panel>
      <Panel title="Risk by transport method" subtitle="Model B"><ChartOrEmpty data={d.by_transport} label="transport method"><StackedCategoryBar data={d.by_transport} testId="analytics-transport-chart" /></ChartOrEmpty></Panel>
      <Panel title="Risk by needle gauge" subtitle="Model B"><ChartOrEmpty data={d.by_needle_gauge} label="needle gauge"><StackedCategoryBar data={d.by_needle_gauge.map((r) => ({ ...r, category: `${r.category}G` }))} testId="analytics-gauge-chart" /></ChartOrEmpty></Panel>
      <Panel title="Risk by processing delay" subtitle="Model B · minutes"><ChartOrEmpty data={d.by_delay} label="processing delay"><StackedCategoryBar data={d.by_delay} testId="analytics-delay-chart" /></ChartOrEmpty></Panel>
      <Panel title="Risk by collection attempts" subtitle="Model B"><ChartOrEmpty data={d.by_attempts} label="collection attempts"><StackedCategoryBar data={d.by_attempts} testId="analytics-attempts-chart" /></ChartOrEmpty></Panel>
      <Panel title="Feature importance ranking" subtitle="Global mean |SHAP| (model behaviour, not causation)">
        {d.feature_importance.hemolysis ? (
          <Tabs defaultValue="hemolysis">
            <TabsList className="mb-3"><TabsTrigger value="hemolysis">Model A</TabsTrigger><TabsTrigger value="pre">Model B</TabsTrigger></TabsList>
            <TabsContent value="hemolysis"><ImportanceBar importance={d.feature_importance.hemolysis} /></TabsContent>
            <TabsContent value="pre">{d.feature_importance.pre_analytical && <ImportanceBar importance={d.feature_importance.pre_analytical} />}</TabsContent>
          </Tabs>
        ) : <EmptyState title="Importance unavailable" description="Global SHAP values have not been computed." />}
      </Panel>
    </div>
  </div>
);

const ObservedTab = () => {
  const { data, loading, error } = useApi("/analytics/observed");
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;
  const block = (key, title, sub) => (
    <Panel key={key} title={title} subtitle={sub}>
      <ValueBar data={data[key]} dataKey="rate" name="Observed positive rate" color={key === key.toUpperCase() ? "#0F172A" : "#E11D48"} format={(v) => pct(v, 1)} height={Math.max(160, data[key].length * 26 + 40)} testId={`observed-${key}`} />
    </Panel>
  );
  return (
    <div className="space-y-6">
      <Notice>Observed label rates in the training datasets (categories with ≥ 30 records for Model A). These are associations in historical/synthetic data, not causal effects. Model B rates are from simulated data.</Notice>
      <div className="grid gap-6 lg:grid-cols-2">
        {block("SPECIMEN_TYPE", "Hemolysis flag rate by specimen type", "prepared_data.csv")}
        {block("ENCOUNTER_TYPE", "Hemolysis flag rate by encounter type", "prepared_data.csv")}
        {block("MEDICAL_SERVICE", "Hemolysis flag rate by medical service", "prepared_data.csv · top 15")}
        {block("NURSING_UNIT", "Hemolysis flag rate by nursing unit", "prepared_data.csv · top 15")}
        {block("collection_method", "Simulated flag rate by collection method", "synthetic")}
        {block("transport_method", "Simulated flag rate by transport method", "synthetic")}
        {block("needle_gauge", "Simulated flag rate by needle gauge", "synthetic")}
        {block("processing_delay_min", "Simulated flag rate by processing delay", "synthetic")}
        {block("collection_attempts", "Simulated flag rate by collection attempts", "synthetic")}
        {block("tube_fill", "Simulated flag rate by tube fill", "synthetic")}
      </div>
    </div>
  );
};

export default function Analytics() {
  const [f, setF] = useState({ model_type: "", risk_category: "", specimen_type: "", collection_method: "", date_from: "", date_to: "" });
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const { data, loading, error, reload } = useApi("/analytics", params);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  return (
    <>
      <PageHeader eyebrow="Analytics" title="Research analytics" description="Interactive breakdowns of saved prediction records, plus observed rates in the training datasets. Associations shown here do not imply causation." />
      <Tabs defaultValue="records">
        <TabsList className="mb-6"><TabsTrigger value="records" data-testid="analytics-tab-records">Prediction records</TabsTrigger><TabsTrigger value="observed" data-testid="analytics-tab-observed">Training data (observed)</TabsTrigger></TabsList>
        <TabsContent value="records">
          <div className="panel mb-6 flex flex-wrap items-end gap-4 p-5" data-testid="analytics-filters">
            <FilterSelect label="Model" value={f.model_type} onChange={set("model_type")} options={Object.entries(MODEL_NAMES)} testId="filter-model-type" />
            <FilterSelect label="Risk category" value={f.risk_category} onChange={set("risk_category")} options={["Low", "Moderate", "High"].map((c) => [c, c])} testId="filter-risk-category" />
            <FilterSelect label="Specimen type" value={f.specimen_type} onChange={set("specimen_type")} options={["Blood", "FLUID", "UR/BLD"].map((c) => [c, c])} testId="filter-specimen-type" />
            <FilterSelect label="Collection method" value={f.collection_method} onChange={set("collection_method")} options={["Straight needle", "Butterfly", "IV catheter"].map((c) => [c, c])} testId="filter-collection-method" />
            <div className="space-y-1"><div className="eyebrow">From</div><Input type="date" value={f.date_from} onChange={(e) => set("date_from")(e.target.value)} className="h-9 w-40 bg-white" data-testid="filter-date-from" /></div>
            <div className="space-y-1"><div className="eyebrow">To</div><Input type="date" value={f.date_to} onChange={(e) => set("date_to")(e.target.value)} className="h-9 w-40 bg-white" data-testid="filter-date-to" /></div>
            <Button variant="ghost" className="rounded-full" onClick={() => setF({ model_type: "", risk_category: "", specimen_type: "", collection_method: "", date_from: "", date_to: "" })} data-testid="filter-clear-btn">Clear</Button>
          </div>
          {loading ? <Loading /> : error ? <ErrorState message={error} onRetry={reload} /> : data.total === 0 ? (
            <Panel><EmptyState icon={BarChart3} title="No records match these filters" description="Run predictions or widen the filters to see analytics." testId="analytics-empty-state" /></Panel>
          ) : <RecordsTab d={data} />}
        </TabsContent>
        <TabsContent value="observed"><ObservedTab /></TabsContent>
      </Tabs>
    </>
  );
}
