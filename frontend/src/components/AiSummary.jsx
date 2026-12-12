import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { streamPost } from "@/lib/api";

export const AiSummary = ({ prediction, auto = false, enabled = true }) => {
  const [text, setText] = useState(prediction.ai_summary?.text || "");
  const [busy, setBusy] = useState(false);
  const [meta, setMeta] = useState(prediction.ai_summary || null);
  const [started, setStarted] = useState(false);

  const run = async () => {
    setBusy(true);
    setStarted(true);
    setText("");
    try {
      await streamPost(`/predictions/${prediction.id}/ai-summary`, (ev) => {
        if (ev.delta) setText((t) => t + ev.delta);
        if (ev.done) setMeta(ev.summary);
        if (ev.error) toast.error(ev.error);
      });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (auto && enabled && !started && !meta) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5" data-testid="ai-summary-panel">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-slate-700" />
          <span className="font-display text-sm font-medium text-slate-900">Plain-language summary</span>
          <span className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">AI-generated</span>
        </div>
        {enabled && (
          <Button size="sm" variant="outline" onClick={run} disabled={busy} data-testid="ai-summary-generate-btn" className="h-8 rounded-full text-xs">
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            {meta ? "Regenerate" : busy ? "Writing…" : "Generate summary"}
          </Button>
        )}
      </div>
      {text ? (
        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700" data-testid="ai-summary-text">{text}</p>
      ) : (
        <p className="text-xs text-slate-500">
          {enabled ? "Generate a short, cautious explanation of this output written by an AI model from the inputs, probability, SHAP values and rule observations." : "AI summaries are disabled in Settings."}
        </p>
      )}
      <p className="mt-3 text-[11px] text-slate-400">
        Written by an AI language model{meta?.model ? ` (${meta.model})` : ""}. It may contain errors and is not a clinical interpretation.
      </p>
    </div>
  );
};
