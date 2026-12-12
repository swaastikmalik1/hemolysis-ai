import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ErrorState, Loading, Notice, PageHeader, Panel, StatCard, Tag } from "@/components/common";
import { useApi } from "@/hooks/useApi";
import { api } from "@/lib/api";
import { pct } from "@/lib/format";

const Curve = ({ points, xLabel, yLabel, diagonal, testId, baseline }) => (
  <div className="h-64" data-testid={testId}>
    <ResponsiveContainer>
      <LineChart data={points} margin={{ top: 8, right: 16, left: -8, bottom: 8 }}>
        <CartesianGrid stroke="#F1F5F9" />
        <XAxis type="number" dataKey="x" domain={[0, 1]} tick={{ fontSize: 11, fill: "#64748B" }} label={{ value: xLabel, position: "insideBottom", offset: -4, fontSize: 11, fill: "#94A3B8" }} />
        <YAxis type="number" domain={[0, "auto"]} tick={{ fontSize: 11, fill: "#64748B" }} />
        <Tooltip formatter={(v) => v.toFixed(3)} labelFormatter={(v) => `${xLabel} ${Number(v).toFixed(3)}`} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
        {diagonal && <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#CBD5E1" strokeDasharray="4 4" />}
        {baseline !== undefined && <ReferenceLine y={baseline} stroke="#CBD5E1" strokeDasharray="4 4" />}
        <Line type="monotone" dataKey="y" name={yLabel} stroke="#E11D48" dot={false} strokeWidth={1.8} />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

const Confusion = ({ cm }) => {
  const cells = [["TN", cm[0][0], "Actual 0 · Pred 0"], ["FP", cm[0][1], "Actual 0 · Pred 1"], ["FN", cm[1][0], "Actual 1 · Pred 0"], ["TP", cm[1][1], "Actual 1 · Pred 1"]];
  return (
    <div className="grid max-w-sm grid-cols-2 gap-2" data-testid="confusion-matrix">
      {cells.map(([k, v, d]) => (
        <div key={k} className={`rounded-xl border p-4 ${k === "TP" || k === "TN" ? "border-slate-200 bg-slate-50" : "border-rose-100 bg-rose-50/50"}`}>
          <div className="eyebrow">{k}</div>
          <div className="mt-1 font-display text-2xl font-semibold">{v.toLocaleString()}</div>
          <div className="text-[11px] text-slate-500">{d}</div>
        </div>
      ))}
    </div>
  );
};

const OriginalPR = () => {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let url;
    api.get("/models/hemolysis/original-pr-curve", { responseType: "blob" }).then((r) => { url = URL.createObjectURL(r.data); setSrc(url); }).catch(() => {});
    return () => url && URL.revokeObjectURL(url);
  }, []);
  return src ? <img src={src} alt="Original precision-recall curve from train_model.py" className="w-full rounded-lg border border-slate-200" data-testid="original-pr-curve-img" /> : null;
};

const ModelCard = ({ m }) => (
  <Panel title={m.name} subtitle={m.algorithm} testId={`model-card-${m.model_type}`}
    action={m.status === "ready" ? <Tag tone="green">Loaded</Tag> : <Tag tone="rose">{m.status}</Tag>}>
    <div className="space-y-4 text-sm">
      <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
        {[
          ["Artifact in use", m.variant_label], ["Original artifact", m.original_artifact], ["Original sklearn version", m.original_sklearn_version || "unknown"],
          ["Runtime sklearn version", m.runtime_sklearn_version], ["Artifact SHA-256 (short)", m.artifact_sha256], ["Training script", m.training_script],
          ["Threshold", m.threshold?.toFixed(4)], ["Threshold source", m.threshold_source], ["Explainer", m.explainer || "—"], ["Training data", m.training_data],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-slate-100 py-1.5"><span className="text-slate-500">{k}</span><span className="text-right font-medium text-slate-900">{v}</span></div>
        ))}
      </div>
      <div className="text-xs text-slate-500">Features ({m.features.length}): <span className="font-mono">{m.features.join(", ")}</span></div>
      {m.original_load_error && (
        <Notice tone="amber" icon={AlertTriangle} testId={`original-load-notice-${m.model_type}`}>
          <b>Your original artifact could not be loaded in this runtime.</b> It was saved with scikit-learn {m.original_sklearn_version}, which requires Python ≥ 3.12; this server runs scikit-learn {m.runtime_sklearn_version} (Python 3.11), and the tree format is incompatible
          (<span className="font-mono">{m.original_load_error}</span>). The app is using a rebuild produced by running your own {m.training_script} logic (same data, features, preprocessing, hyper-parameters and random seed). The original file is preserved untouched and is loaded automatically when the runtime supports it.
        </Notice>
      )}
      {m.synthetic_training_data && <Notice tone="amber" icon={AlertTriangle}>Trained on synthetic data (SYNTHETIC_NOT_CLINICAL). Outputs are illustrative only.</Notice>}
    </div>
  </Panel>
);

export default function ModelInfo() {
  const { data, loading, error, reload } = useApi("/models/info");
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const [hemo, pre] = data.models;
  const ev = hemo.evaluation;
  const at = ev?.at_original_threshold;
  return (
    <>
      <PageHeader eyebrow="Model information" title="Model metadata & evaluation" description="Only metadata and metrics that are actually available are shown. No performance figures are invented." />
      <div className="space-y-6">
        <div className="grid gap-6 xl:grid-cols-2"><ModelCard m={hemo} /><ModelCard m={pre} /></div>

        <Panel title="Model A · hold-out evaluation" subtitle={hemo.evaluation_note} testId="model-a-evaluation">
          {!ev ? <Notice>Evaluation metadata is unavailable.</Notice> : (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                <Tag>{ev.split}</Tag><Tag>train {ev.train_records.toLocaleString()} · test {ev.test_records.toLocaleString()}</Tag>
                <Tag>test positives {ev.test_positives} ({pct(ev.prevalence, 2)})</Tag><Tag tone={ev.patient_overlap === 0 ? "green" : "rose"}>patient overlap {ev.patient_overlap}</Tag>
              </div>
              <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
                <StatCard label="ROC-AUC" value={ev.roc_auc.toFixed(3)} testId="metric-roc-auc" />
                <StatCard label="PR-AUC" value={ev.pr_auc.toFixed(3)} hint={`baseline ≈ ${ev.prevalence.toFixed(3)}`} testId="metric-pr-auc" />
                <StatCard label="Accuracy" value={pct(at.accuracy, 1)} hint="at saved threshold" testId="metric-accuracy" />
                <StatCard label="Precision" value={pct(at.precision, 1)} testId="metric-precision" />
                <StatCard label="Recall" value={pct(at.recall, 1)} testId="metric-recall" />
                <StatCard label="F1-score" value={at.f1.toFixed(3)} testId="metric-f1" />
              </div>
              <Notice tone="amber" icon={AlertTriangle}>
                Interpretation: the dataset is highly imbalanced (~1% positives). Accuracy is dominated by the negative class; ROC-AUC of {ev.roc_auc.toFixed(2)} indicates modest discrimination. These are preliminary, single-split results on one retrospective dataset — not evidence of clinical performance. Metrics are for the rebuilt artifact at the saved threshold {ev.original_threshold.toFixed(4)} (recomputed max-F1 threshold: {ev.recomputed_threshold.toFixed(4)}).
              </Notice>
              <div className="grid gap-6 lg:grid-cols-3">
                <div><div className="eyebrow mb-3">Confusion matrix · saved threshold</div><Confusion cm={at.confusion_matrix} /></div>
                <div><div className="eyebrow mb-1">Precision-recall curve</div><Curve points={ev.pr_curve} xLabel="Recall" yLabel="Precision" baseline={ev.prevalence} testId="pr-curve-chart" /></div>
                <div><div className="eyebrow mb-1">ROC curve</div><Curve points={ev.roc_curve} xLabel="False positive rate" yLabel="True positive rate" diagonal testId="roc-curve-chart" /></div>
              </div>
              <div className="max-w-xl"><div className="eyebrow mb-2">Original PR curve image from your project (precision_recall_curve.png)</div><OriginalPR /></div>
            </div>
          )}
        </Panel>

        <Panel title="Model B · evaluation" testId="model-b-evaluation">
          <Notice icon={AlertTriangle} tone="amber">
            Evaluation unavailable. {pre.evaluation_note} Computing metrics on the same training rows would overstate performance, so none are reported. To evaluate it, add a held-out split to pre_analytical_model.py and retrain.
          </Notice>
        </Panel>
        <Notice icon={CheckCircle2}>{data.disclaimer}</Notice>
      </div>
    </>
  );
}
