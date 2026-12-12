import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, Loading, PageHeader, Panel } from "@/components/common";
import { ImportanceBar, ShapBar } from "@/charts/Shap";
import { useApi } from "@/hooks/useApi";
import { api } from "@/lib/api";
import { MODEL_NAMES, fmtValue, pct } from "@/lib/format";

const FactorList = ({ title, items, positive, testId }) => (
  <Panel title={title} testId={testId}>
    {items.length ? items.map((c) => (
      <div key={c.feature} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0">
        <span>{c.label} = {fmtValue(c.feature, c.value)}</span>
        <span className={positive ? "font-mono text-rose-600" : "font-mono text-sky-600"}>{positive ? "+" : ""}{(c.contribution * 100).toFixed(2)} pts</span>
      </div>
    )) : <p className="text-sm text-slate-500">None</p>}
  </Panel>
);

const ThisPrediction = () => {
  const [items, setItems] = useState(null);
  const [pid, setPid] = useState("");
  const [rec, setRec] = useState(null);
  useEffect(() => {
    api.get("/predictions", { params: { source: "single", page_size: 50 } }).then((r) => {
      setItems(r.data.items);
      if (r.data.items[0]) setPid(r.data.items[0].id);
    }).catch(() => setItems([]));
  }, []);
  useEffect(() => {
    if (!pid) return;
    let active = true;
    setRec(null);
    api.get(`/predictions/${pid}`).then((r) => active && setRec(r.data)).catch(() => {});
    return () => { active = false; };
  }, [pid]);
  if (items === null) return <Loading />;
  if (!items.length) return <EmptyState icon={Sparkles} title="No predictions yet" description="Run a prediction first, then come back to see what influenced it." />;
  const contribs = rec?.explanation?.contributions || [];
  const up = contribs.filter((c) => c.contribution > 0 && !c.sensitive);
  const down = contribs.filter((c) => c.contribution < 0 && !c.sensitive);
  return (
    <div className="space-y-6">
      <Select value={pid} onValueChange={setPid}>
        <SelectTrigger className="h-10 w-full max-w-md bg-white" data-testid="xai-prediction-select"><SelectValue /></SelectTrigger>
        <SelectContent className="bg-white">{items.map((i) => <SelectItem key={i.id} value={i.id}>{i.id} · {MODEL_NAMES[i.model_type]} · {pct(i.probability, 1)}</SelectItem>)}</SelectContent>
      </Select>
      {rec?.explanation && (
        <>
          <Panel title="Feature impact" subtitle={`Predicted risk ${pct(rec.probability, 1)} — red bars pushed it up, blue bars pulled it down`}>
            <ShapBar contributions={contribs} />
          </Panel>
          <div className="grid gap-6 md:grid-cols-2">
            <FactorList title="Increased the risk" items={up} positive testId="xai-positive-list" />
            <FactorList title="Decreased the risk" items={down} testId="xai-negative-list" />
          </div>
        </>
      )}
    </div>
  );
};

const Overall = ({ modelType }) => {
  const { data, loading, error } = useApi(`/xai/global/${modelType}`);
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;
  if (data.status !== "ready") return <EmptyState title="Not available yet" description="Overall feature importance is still being prepared." />;
  return <ImportanceBar importance={data.importance} />;
};

export default function ExplainableAI() {
  return (
    <>
      <PageHeader eyebrow="Explainable AI" title="What influenced the prediction"
        description="See which inputs pushed a prediction's risk up or down, and which features matter most to each model overall." />
      <div className="space-y-8">
        <ThisPrediction />
        <Panel title="Most important features overall" subtitle="Average impact across many samples">
          <Tabs defaultValue="hemolysis">
            <TabsList className="mb-4">
              <TabsTrigger value="hemolysis" data-testid="xai-tab-global-a">{MODEL_NAMES.hemolysis}</TabsTrigger>
              <TabsTrigger value="pre_analytical" data-testid="xai-tab-global-b">{MODEL_NAMES.pre_analytical}</TabsTrigger>
            </TabsList>
            <TabsContent value="hemolysis"><Overall modelType="hemolysis" /></TabsContent>
            <TabsContent value="pre_analytical"><Overall modelType="pre_analytical" /></TabsContent>
          </Tabs>
        </Panel>
      </div>
    </>
  );
}
