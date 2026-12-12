import { useNavigate } from "react-router-dom";
import { ClipboardCheck, Download, ExternalLink, ListChecks, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InfoTip, Notice, Panel, RiskBadge, Tag } from "@/components/common";
import { AiSummary } from "@/components/AiSummary";
import { RiskGauge } from "@/charts/RiskGauge";
import { ShapBar, ShapWaterfall } from "@/charts/Shap";
import { download, errMsg } from "@/lib/api";
import { MODEL_NAMES, fmtValue, pct } from "@/lib/format";

const Row = ({ k, v, tip, testId }) => (
  <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-2.5 text-sm last:border-0">
    <span className="flex items-center gap-1.5 text-slate-500">{k}{tip && <InfoTip text={tip} />}</span>
    <span className="text-right font-medium text-slate-900" data-testid={testId}>{v}</span>
  </div>
);

export const Observations = ({ items, modelType }) => (
  <div data-testid="rule-guidance-panel">
    <div className="mb-3 flex items-center gap-2">
      <ListChecks className="h-4 w-4 text-slate-700" />
      <span className="font-display text-sm font-medium text-slate-900">Collection & handling observations</span>
      <Tag>General educational guidance · not an SOP</Tag>
    </div>
    {modelType === "hemolysis" ? (
      <p className="text-sm text-slate-500">Model A uses patient and encounter context only, so collection-handling rules do not apply. Use the Sample Quality module to review handling parameters.</p>
    ) : items.length === 0 ? (
      <p className="text-sm text-slate-500" data-testid="no-observations">No transparent handling rules were triggered by these inputs.</p>
    ) : (
      <ul className="space-y-2.5">
        {items.map((o) => (
          <li key={o.id} className="rounded-lg border border-amber-200/70 bg-amber-50/60 px-4 py-3" data-testid={`observation-${o.id}`}>
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-amber-900">
              {o.label} <span className="font-mono text-[10.5px] font-normal text-amber-700">rule: {o.rule}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-amber-800/90">{o.text}</p>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export default function PredictionResult({ result, aiEnabled = false, aiAuto = false }) {
  const navigate = useNavigate();
  const expl = result.explanation;
  const top = expl ? expl.contributions.filter((c) => !c.sensitive).slice(0, 3) : [];
  const pdf = async () => {
    try {
      await download(`/reports/prediction/${result.id}`, `HemoGuard_${result.id}.pdf`);
      toast.success("Report downloaded");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-6" data-testid="prediction-result">
      <Panel
        title="Prediction result"
        subtitle={`${MODEL_NAMES[result.model_type]} · ${result.id}`}
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="h-8 rounded-full text-xs" onClick={pdf} data-testid="pdf-generate-btn"><Download className="mr-1.5 h-3.5 w-3.5" />PDF report</Button>
            <Button size="sm" variant="ghost" className="h-8 rounded-full text-xs" onClick={() => navigate(`/history?open=${result.id}`)} data-testid="view-in-history-btn"><ExternalLink className="mr-1.5 h-3.5 w-3.5" />History</Button>
          </div>
        }
      >
        <div className="grid gap-8 md:grid-cols-[280px_1fr]">
          <div>
            <RiskGauge probability={result.probability} threshold={result.threshold} moderate={result.moderate_cutoff} category={result.risk_category} />
            <div className="mt-2 flex justify-center"><RiskBadge category={result.risk_category} testId="result-risk-category" /></div>
          </div>
          <div>
            <Row k="Predicted probability" v={pct(result.probability, 2)} testId="result-probability-value"
              tip="The model's estimated probability that the sample belongs to the positive (hemolysis-flag) class. It is a model output, not a confirmed diagnosis." />
            <Row k="Decision threshold" v={result.threshold.toFixed(4)} tip={result.threshold_source} testId="result-threshold" />
            <Row k="Threshold-based prediction" v={result.predicted_label ? "At / above threshold — flag" : "Below threshold"} testId="result-label" />
            <Row k="Risk category cut-offs" v={`Moderate ≥ ${pct(result.moderate_cutoff, 0)} · High ≥ ${pct(result.threshold, 1)}`}
              tip="Configurable in Settings. These are demonstration cut-offs, not clinically validated." />
            <Row k="Suggested review status" v={result.review_status} testId="result-review-status" />
            <Row k="Model version" v={<span className="font-mono text-xs">{result.model_version.label}</span>} />
          </div>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <Notice icon={ClipboardCheck}>{result.recommendation}</Notice>
          <Notice tone="amber" icon={ShieldAlert}>
            This probability is a statistical model estimate. Hemolysis can only be confirmed with a laboratory hemolysis index or another validated measurement.
          </Notice>
        </div>
      </Panel>

      {expl && (
        <Panel title="Why the model produced this output" subtitle={expl.method} testId="local-explanation-panel">
          {top.length > 0 && (
            <p className="mb-5 text-sm leading-relaxed text-slate-600" data-testid="top-factors-text">
              Largest model contributions: {top.map((c, i) => (
                <span key={c.feature}>
                  <b className="text-slate-900">{c.label} ({fmtValue(c.feature, c.value)})</b> {c.contribution > 0 ? "raised" : "lowered"} the output by {Math.abs(c.contribution * 100).toFixed(2)} pts{i < top.length - 1 ? "; " : "."}
                </span>
              ))}{" "}
              These describe how the model used the inputs, not causes.
            </p>
          )}
          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              <div className="eyebrow mb-2">Waterfall · baseline → output</div>
              <ShapWaterfall explanation={expl} probability={result.probability} />
            </div>
            <div>
              <div className="eyebrow mb-2">Feature impact</div>
              <ShapBar contributions={expl.contributions} />
              <p className="mt-2 text-[11px] text-slate-400"><span className="text-rose-600">■</span> raises output · <span className="text-sky-600">■</span> lowers output · <span className="text-slate-300">■</span> demographic attribute (not interpreted)</p>
            </div>
          </div>
        </Panel>
      )}

      <Panel testId="observations-panel">
        <Observations items={result.observations || []} modelType={result.model_type} />
      </Panel>

      {aiEnabled && <AiSummary prediction={result} auto={aiAuto} enabled={aiEnabled} />}
    </div>
  );
}
