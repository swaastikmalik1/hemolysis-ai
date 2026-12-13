import { Download, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel, RiskBadge } from "@/components/common";
import { AiSummary } from "@/components/AiSummary";
import { RiskGauge } from "@/charts/RiskGauge";
import { ShapBar } from "@/charts/Shap";
import { download, errMsg } from "@/lib/api";
import { fmtValue, pct } from "@/lib/format";

const Row = ({ k, v, testId }) => (
  <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-2.5 text-sm last:border-0">
    <span className="text-slate-500">{k}</span>
    <span className="text-right font-medium text-slate-900" data-testid={testId}>{v}</span>
  </div>
);

export const Observations = ({ items }) => (
  <div data-testid="rule-guidance-panel">
    <div className="mb-3 flex items-center gap-2">
      <ListChecks className="h-4 w-4 text-slate-700" />
      <span className="font-display text-sm font-medium text-slate-900">Points to review</span>
    </div>
    {items.length === 0 ? (
      <p className="text-sm text-slate-500" data-testid="no-observations">No transparent handling rules were triggered by these inputs.</p>
    ) : (
      <ul className="space-y-2.5">
        {items.map((o) => (
          <li key={o.id} className="rounded-lg border border-amber-200/70 bg-amber-50/60 px-4 py-3" data-testid={`observation-${o.id}`}>
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-amber-900">
              {o.label}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-amber-800/90">{o.text}</p>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export default function PredictionResult({ result, aiEnabled = false, aiAuto = false }) {
  const expl = result.explanation;
  const shown = expl ? expl.contributions.filter((c) => !c.sensitive) : [];
  const up = shown.filter((c) => c.contribution > 0).slice(0, 3);
  const down = shown.filter((c) => c.contribution < 0).slice(0, 3);
  const pdf = async () => {
    try {
      await download(`/reports/prediction/${result.id}`, `report_${result.id}.pdf`);
      toast.success("Report downloaded");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-6" data-testid="prediction-result">
      <Panel title="Result"
        action={<Button size="sm" variant="outline" className="h-8 rounded-full text-xs" onClick={pdf} data-testid="pdf-generate-btn"><Download className="mr-1.5 h-3.5 w-3.5" />PDF report</Button>}>
        <div className="grid gap-8 md:grid-cols-[280px_1fr]">
          <div>
            <RiskGauge probability={result.probability} threshold={result.threshold} moderate={result.moderate_cutoff} category={result.risk_category} />
            <div className="mt-2 flex justify-center"><RiskBadge category={result.risk_category} testId="result-risk-category" /></div>
          </div>
          <div>
            <Row k="Predicted risk" v={pct(result.probability, 1)} testId="result-probability-value" />
            <Row k="Threshold" v={pct(result.threshold, 0)} testId="result-threshold" />
            <Row k="Prediction" v={result.predicted_label ? "Above threshold" : "Below threshold"} testId="result-label" />
            <Row k="Review status" v={result.review_status} testId="result-review-status" />
          </div>
        </div>
      </Panel>

      {expl && (
        <Panel title="Why this result" testId="local-explanation-panel">
          <div className="mb-5 grid gap-4 sm:grid-cols-2 text-sm" data-testid="top-factors-text">
            <div><div className="mb-1 font-medium text-rose-700">Increased risk</div>
              {up.length ? up.map((c) => <div key={c.feature} className="text-slate-700">{c.label}: {fmtValue(c.feature, c.value)}</div>) : <div className="text-slate-400">None</div>}</div>
            <div><div className="mb-1 font-medium text-sky-700">Decreased risk</div>
              {down.length ? down.map((c) => <div key={c.feature} className="text-slate-700">{c.label}: {fmtValue(c.feature, c.value)}</div>) : <div className="text-slate-400">None</div>}</div>
          </div>
          <ShapBar contributions={expl.contributions} />
        </Panel>
      )}

      {(result.observations || []).length > 0 && (
        <Panel testId="observations-panel">
          <Observations items={result.observations} />
        </Panel>
      )}

      {aiEnabled && <AiSummary prediction={result} auto={aiAuto} enabled={aiEnabled} />}
    </div>
  );
}
