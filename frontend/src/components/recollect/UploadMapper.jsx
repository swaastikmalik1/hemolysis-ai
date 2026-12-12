import { useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Panel } from "@/components/common";
import { api, errMsg } from "@/lib/api";

const NONE = "__none__";

export default function UploadMapper({ fields, onReady, onFileChange }) {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState(null);
  const [mapping, setMapping] = useState({});
  const [threshold, setThreshold] = useState("");
  const [cost, setCost] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (f) => {
    if (!f) return;
    onFileChange();
    setInfo(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const { data } = await api.post("/recollect/upload/columns", fd);
      setFile(f);
      setInfo(data);
      setMapping(data.suggested);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const ready = !!mapping.hemolysis_index && !!mapping.specimen_id;
  return (
    <Panel title="Your laboratory dataset" testId="upload-panel"
      subtitle="Upload a CSV of specimen or test results (max 20 MB), then match its columns to the fields below. The file is analysed in memory and not stored.">
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600 hover:bg-slate-50">
        <Upload className="h-5 w-5 text-slate-400" />
        <span>{file ? `${file.name} · ${info?.rows.toLocaleString()} rows` : busy ? "Reading…" : "Choose a CSV file"}</span>
        <input type="file" accept=".csv" className="hidden" data-testid="recollect-upload-input" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {info && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((f) => (
              <div key={f.key}>
                <div className="eyebrow mb-1">{f.label}{f.required && <span className="text-rose-600"> *</span>}</div>
                <Select value={mapping[f.key] || NONE} onValueChange={(v) => setMapping({ ...mapping, [f.key]: v === NONE ? null : v })}>
                  <SelectTrigger className="h-9 bg-white" data-testid={`map-${f.key}`}><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-72 bg-white">
                    <SelectItem value={NONE}>Not in file</SelectItem>
                    {info.columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
            {!mapping.redraw_threshold && (
              <div>
                <div className="eyebrow mb-1">Single redraw threshold (HI)</div>
                <Input type="number" min="1" value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder="Optional" className="h-9" data-testid="upload-single-threshold" />
              </div>
            )}
            <div>
              <div className="eyebrow mb-1">Cost per redraw</div>
              <Input type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Optional" className="h-9" data-testid="upload-cost" />
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">Without a redraw threshold, redraw and cost analysis is unavailable. Without a cost, only event counts are shown.</p>
          <Button className="mt-5 bg-slate-900 hover:bg-slate-800" disabled={!ready} data-testid="upload-analyze-button"
            onClick={() => onReady({ file, mapping, threshold: threshold ? Number(threshold) : null, cost: cost ? Number(cost) : null })}>
            Analyse my dataset
          </Button>
        </>
      )}
    </Panel>
  );
}
