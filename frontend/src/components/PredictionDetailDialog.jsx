import { useState } from "react";
import { useUser } from "@clerk/react";
import { CheckCircle2, Download, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, Loading, Notice, RiskBadge, Tag } from "@/components/common";
import { ConfirmButton } from "@/components/ConfirmButton";
import { AiSummary } from "@/components/AiSummary";
import { Observations } from "@/components/PredictionResult";
import { ShapWaterfall } from "@/charts/Shap";
import { useApi } from "@/hooks/useApi";
import { api, download, errMsg } from "@/lib/api";
import { LABELS, fmtDate, fmtValue, pct } from "@/lib/format";

const Field = ({ k, v }) => (
  <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 text-[13px] last:border-0">
    <span className="text-slate-500">{k}</span><span className="text-right font-medium text-slate-900">{v}</span>
  </div>
);

const Body = ({ id, onChanged, onDeleted }) => {
  const { user } = useUser();
  const { data, loading, error, setData } = useApi(`/predictions/${id}`);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;
  const author = user?.fullName || user?.primaryEmailAddress?.emailAddress || "Reviewer";

  const review = async (status) => {
    setBusy(true);
    try {
      const res = await api.patch(`/predictions/${id}/review`, { review_status: status, note: note || null, author });
      setData(res.data);
      setNote("");
      toast.success(status === "Reviewed" ? "Marked as reviewed" : "Returned to pending review");
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const addNote = async () => {
    if (!note.trim()) return;
    setBusy(true);
    try {
      const res = await api.post(`/predictions/${id}/notes`, { note, author });
      setData({ ...data, notes: [...data.notes, res.data] });
      setNote("");
      toast.success("Note added");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="prediction-detail">
      <div className="flex flex-wrap items-center gap-2">
        <RiskBadge category={data.risk_category} testId="detail-risk-category" />
        <Tag>{data.model_label}</Tag>
        <Tag tone={data.review_status === "Reviewed" ? "green" : data.review_status === "Pending review" ? "amber" : "slate"} testId="detail-review-status">{data.review_status}</Tag>
        {data.source === "batch" && <Tag>batch {data.batch_id}</Tag>}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <div className="eyebrow mb-2">Model output (read-only)</div>
          <Field k="Probability" v={pct(data.probability, 2)} />
          <Field k="Threshold" v={data.threshold.toFixed(4)} />
          <Field k="Threshold prediction" v={data.predicted_label ? "At / above threshold" : "Below threshold"} />
          <Field k="Model version" v={<span className="font-mono text-xs">{data.model_version.label}</span>} />
          <Field k="Timestamp" v={fmtDate(data.created_at)} />
        </div>
        <div>
          <div className="eyebrow mb-2">Input features</div>
          {Object.entries(data.inputs).map(([k, v]) => <Field key={k} k={LABELS[k] || k} v={fmtValue(k, v)} />)}
        </div>
      </div>
      {data.explanation ? (
        <div><div className="eyebrow mb-2">SHAP explanation</div><ShapWaterfall explanation={data.explanation} /></div>
      ) : <Notice>Batch predictions store probabilities only; SHAP explanations are computed for individual predictions.</Notice>}
      <Observations items={data.observations || []} modelType={data.model_type} />
      <Notice>{data.recommendation}</Notice>
      {data.model_type === "pre_analytical" && data.source === "single" && <AiSummary prediction={data} enabled />}
      <div className="rounded-xl border border-slate-200 p-5">
        <div className="eyebrow mb-3">Review notes</div>
        {data.notes.length === 0 && <p className="mb-3 text-sm text-slate-500">No notes yet.</p>}
        <ul className="mb-4 space-y-2">
          {data.notes.map((n) => <li key={n.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm" data-testid={`note-${n.id}`}><div className="text-[11px] text-slate-400">{n.author} · {fmtDate(n.created_at)}</div>{n.note}</li>)}
        </ul>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a review note (the original model output cannot be changed)" className="mb-3" data-testid="review-note-input" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="rounded-full" onClick={addNote} disabled={busy || !note.trim()} data-testid="add-note-btn">Add note</Button>
          {data.review_status !== "Reviewed" ? (
            <Button size="sm" className="rounded-full bg-slate-900" onClick={() => review("Reviewed")} disabled={busy} data-testid="mark-reviewed-btn">
              {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}Mark as reviewed
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => review("Pending review")} disabled={busy} data-testid="reopen-review-btn"><RotateCcw className="mr-1.5 h-3.5 w-3.5" />Reopen review</Button>
          )}
          <Button size="sm" variant="outline" className="rounded-full" onClick={() => download(`/reports/prediction/${id}`, `HemoGuard_${id}.pdf`).catch((e) => toast.error(errMsg(e)))} data-testid="detail-pdf-btn"><Download className="mr-1.5 h-3.5 w-3.5" />PDF</Button>
          <div className="ml-auto">
            <ConfirmButton title="Delete this prediction?" description="The record and its review notes will be permanently removed." testId="detail-delete-btn"
              onConfirm={async () => { try { await api.delete(`/predictions/${id}`); toast.success("Prediction deleted"); onDeleted(); } catch (e) { toast.error(errMsg(e)); } }}>
              <Trash2 className="mr-1 h-3.5 w-3.5" />Delete
            </ConfirmButton>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function PredictionDetailDialog({ id, onClose, onChanged }) {
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto bg-white" data-testid="prediction-detail-dialog">
        <DialogHeader>
          <DialogTitle className="font-mono text-base">{id}</DialogTitle>
          <DialogDescription>Prediction details, explanation and review</DialogDescription>
        </DialogHeader>
        {id && <Body id={id} onChanged={onChanged} onDeleted={() => { onChanged(); onClose(); }} />}
      </DialogContent>
    </Dialog>
  );
}
