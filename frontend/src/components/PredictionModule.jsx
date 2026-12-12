import { useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading, Notice, Panel } from "@/components/common";
import PredictionResult from "@/components/PredictionResult";
import SchemaForm, { validateClient } from "@/components/SchemaForm";
import { useApi } from "@/hooks/useApi";
import { api, errMsg } from "@/lib/api";

export default function PredictionModule({ modelType, defaults, formTitle, formSubtitle, notice, submitLabel }) {
  const schema = useApi(`/models/${modelType}/schema`);
  const settings = useApi("/settings");
  const [values, setValues] = useState(defaults);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const errs = validateClient(schema.data.fields, values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error("Please correct the highlighted fields");
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const res = await api.post(`/predict/${modelType}`, values);
      setResult(res.data);
      toast.success(`Prediction ${res.data.id} saved`);
      setTimeout(() => document.getElementById("result-anchor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (err) {
      const d = err?.response?.data?.detail;
      if (d?.errors) setErrors(Object.fromEntries(d.errors.map((x) => [x.column, x.error])));
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  if (schema.loading) return <Loading label="Loading model schema…" />;
  if (schema.error) return <ErrorState message={schema.error} onRetry={schema.reload} />;

  return (
    <div className="space-y-8">
      <form onSubmit={submit} noValidate>
        <Panel title={formTitle} subtitle={formSubtitle} testId={`${modelType}-form`}>
          <SchemaForm fields={schema.data.fields} values={values} onChange={setValues} errors={errors} />
          <div className="mt-8 flex flex-col gap-4 border-t border-slate-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">{notice && <Notice>{notice}</Notice>}</div>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" className="rounded-full" onClick={() => { setValues(defaults); setErrors({}); setResult(null); }} data-testid="prediction-form-reset-btn">
                <RotateCcw className="mr-1.5 h-4 w-4" /> Reset
              </Button>
              <Button type="submit" disabled={busy} className="rounded-full bg-slate-900 px-6 hover:bg-slate-800" data-testid="prediction-form-submit-btn">
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {busy ? "Running model…" : submitLabel}
              </Button>
            </div>
          </div>
        </Panel>
      </form>
      <div id="result-anchor" />
      {result && (
        <PredictionResult key={result.id} result={result}
          aiEnabled={modelType === "pre_analytical" && !!settings.data?.ai_summary_enabled}
          aiAuto={!!settings.data?.ai_summary_auto} />
      )}
    </div>
  );
}
