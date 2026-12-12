import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, Loading, Notice, PageHeader, Panel, Tag } from "@/components/common";
import { ImportanceBar, ShapBar, ShapSummary, ShapWaterfall } from "@/charts/Shap";
import { useApi } from "@/hooks/useApi";
import { api } from "@/lib/api";
import { MODEL_NAMES, fmtValue, pct } from "@/lib/format";

const Concepts = () => (
  <div className="grid gap-4 md:grid-cols-3" data-testid="xai-concepts">
    {[
      ["Correlation", "Two variables move together in the data. It says nothing about why, and can arise from confounding factors."],
      ["Model contribution (SHAP)", "How much an input moved this model's output away from its baseline. It explains the model's behaviour, not the biology."],
      ["Causation", "Changing a factor changes the outcome. Establishing it needs controlled studies — neither correlations nor SHAP values can show it."],
    ].map(([t, d]) => (
      <div key={t} className="panel p-5">
        <div className="font-display text-sm font-medium text-slate-900">{t}</div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{d}</p>
      </div>
    ))}
  </div>
);

const GlobalView = ({ modelType }) => {
  const { data, loading, error } = useApi(`/xai/global/${modelType}`);
  if (loading) return <Loading label="Loading global SHAP values…" />;
  if (error) return <ErrorState message={error} />;
  if (data.status !== "ready") return <EmptyState title={data.status === "computing" ? "Global explanation is being computed" : "Global explanation unavailable"} description="Run scripts/compute_global_shap.py to generate the cache." />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Global feature importance" subtitle={`Mean |SHAP| over ${data.sample_size} rows · ${data.sample_source}`}>
        <ImportanceBar importance={data.importance} />
      </Panel>
      <Panel title="Summary plot" subtitle="Each dot is one sample. Colour: low → high value (numeric features); slate = categorical">
        <ShapSummary summary={data.summary} order={data.importance} />
        <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">low <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg,#0284C7,#E11D48)" }} /> high · <span className="text-slate-300">■</span> demographic (not interpreted)</div>
      </Panel>
    </div>
  );
};

const LocalView = () => {
  const [items, setItems] = useState([]);
  const [pid, setPid] = useState("");
  const [rec, setRec] = useState(null);
  useEffect(() => {
    api.get("/predictions", { params: { source: "single", page_size: 50 } }).then((r) => {
      setItems(r.data.items);
      if (r.data.items[0]) setPid(r.data.items[0].id);
    });
  }, []);
  useEffect(() => {
    if (pid) api.get(`/predictions/${pid}`).then((r) => setRec(r.data));
  }, [pid]);
  if (!items.length) return <EmptyState icon={Sparkles} title="No individual predictions yet" description="Local explanations are computed for single predictions from either module." />;
  const pos = rec?.explanation?.contributions.filter((c) => c.contribution > 0 && !c.sensitive) || [];
  const neg = rec?.explanation?.contributions.filter((c) => c.contribution < 0 && !c.sensitive) || [];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="eyebrow">Prediction</span>
        <Select value={pid} onValueChange={setPid}>
          <SelectTrigger className="h-9 w-80 bg-white" data-testid="xai-prediction-select"><SelectValue /></SelectTrigger>
          <SelectContent className="bg-white">{items.map((i) => <SelectItem key={i.id} value={i.id}>{i.id} · {MODEL_NAMES[i.model_type]} · {pct(i.probability, 1)}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {rec?.explanation && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Waterfall plot" subtitle={`Baseline ${rec.explanation.base_value.toFixed(4)} → output ${rec.probability.toFixed(4)}`}><ShapWaterfall explanation={rec.explanation} /></Panel>
            <Panel title="Feature impact" subtitle="Signed SHAP contribution per input"><ShapBar contributions={rec.explanation.contributions} /></Panel>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <Panel title="Increased the output" testId="xai-positive-list">
              {pos.length ? pos.map((c) => <div key={c.feature} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0"><span>{c.label} = {fmtValue(c.feature, c.value)}</span><span className="font-mono text-rose-600">+{(c.contribution * 100).toFixed(2)} pts</span></div>) : <p className="text-sm text-slate-500">None</p>}
            </Panel>
            <Panel title="Decreased the output" testId="xai-negative-list">
              {neg.length ? neg.map((c) => <div key={c.feature} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0"><span>{c.label} = {fmtValue(c.feature, c.value)}</span><span className="font-mono text-sky-600">{(c.contribution * 100).toFixed(2)} pts</span></div>) : <p className="text-sm text-slate-500">None</p>}
            </Panel>
          </div>
          <Panel title="Encoded-feature detail" subtitle="Top one-hot / numeric columns as seen by the Random Forest">
            <div className="grid gap-x-8 sm:grid-cols-2">
              {rec.explanation.encoded_top.map((e) => <div key={e.name} className="flex justify-between border-b border-slate-100 py-1.5 text-xs"><span className="font-mono text-slate-600">{e.name}</span><span className={e.contribution > 0 ? "text-rose-600" : "text-sky-600"}>{e.contribution.toFixed(4)}</span></div>)}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
};

export default function ExplainableAI() {
  return (
    <>
      <PageHeader eyebrow="Explainable AI" title="How the models reach their outputs"
        description="SHAP (SHapley Additive exPlanations) splits each prediction into additive contributions from every input, starting from the model's average output."
        actions={<Tag tone="blue">SHAP TreeExplainer · interventional</Tag>} />
      <div className="space-y-8">
        <Concepts />
        <Notice>Sex and race belong to Model A's trained schema. Their SHAP values are displayed in grey for transparency and are never presented as meaningful or causal risk factors.</Notice>
        <Tabs defaultValue="local">
          <TabsList className="mb-6">
            <TabsTrigger value="local" data-testid="xai-tab-local">Local explanation</TabsTrigger>
            <TabsTrigger value="global-a" data-testid="xai-tab-global-a">Global · Model A</TabsTrigger>
            <TabsTrigger value="global-b" data-testid="xai-tab-global-b">Global · Model B</TabsTrigger>
          </TabsList>
          <TabsContent value="local"><LocalView /></TabsContent>
          <TabsContent value="global-a"><GlobalView modelType="hemolysis" /></TabsContent>
          <TabsContent value="global-b"><GlobalView modelType="pre_analytical" /></TabsContent>
        </Tabs>
      </div>
    </>
  );
}
