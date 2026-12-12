import { useState } from "react";
import { Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmButton } from "@/components/ConfirmButton";
import { api, errMsg } from "@/lib/api";
import { Pick, Section, num } from "./shared";

const NONE = "__none__";

const Mapper = ({ fields, info, mapping, setMapping }) => (
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    {fields.map((f) => (
      <Pick key={f.key} label={`${f.label}${f.required ? " *" : ""}`} value={mapping[f.key] || NONE} allLabel={null} testId={`map-${f.key}`}
        options={[{ value: NONE, label: "Not in file" }, ...info.columns.map((c) => ({ value: c, label: c }))]}
        onChange={(v) => setMapping({ ...mapping, [f.key]: v === NONE ? null : v })} />
    ))}
  </div>
);

const Validation = ({ v }) => {
  const items = [
    ["Total uploaded records", v.total_records], ["Accepted records", v.accepted_records], ["Excluded records", v.excluded_records],
    ["Unique specimens", v.unique_specimens],
  ];
  const ex = [["Duplicate records", v.duplicate_records], ["Missing specimen ID", v.missing_specimen_id],
    ["Missing hemolysis index", v.missing_hi], ["Invalid hemolysis index", v.invalid_hi]];
  const missing = Object.entries(v.missing || {}).filter(([, c]) => c > 0);
  return (
    <div className="mt-5 border-t border-slate-100 pt-4 text-sm" data-testid="validation-summary">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(([l, c]) => <div key={l}><div className="text-xs text-slate-500">{l}</div><div className="text-lg font-semibold text-slate-900">{num(c)}</div></div>)}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Excluded: {ex.map(([l, c]) => `${l.toLowerCase()} ${num(c)}`).join(" · ")}.
        {" "}Multiple test results from one specimen are counted as one specimen (highest HI used); {num(v.specimens_with_multiple_hi)} specimens had differing HI values across tests.
        {missing.length > 0 && ` Blank values (excluded only from that section): ${missing.map(([f, c]) => `${f.replace(/_/g, " ")} ${num(c)}`).join(", ")}.`}
      </p>
    </div>
  );
};

export default function UploadSection({ fields, datasets, selected, onSelect, onCreated, onDeleted, validation }) {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState(null);
  const [mapping, setMapping] = useState({});
  const [label, setLabel] = useState("");
  const [analyser, setAnalyser] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (f) => {
    if (!f) return;
    setInfo(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const { data } = await api.post("/quality/inspect", fd);
      setFile(f);
      setInfo(data);
      setMapping(data.suggested);
      setLabel(f.name.replace(/\.csv$/i, ""));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mapping", JSON.stringify(mapping));
      fd.append("label", label);
      fd.append("analyser", analyser);
      const { data } = await api.post("/quality/datasets", fd);
      toast.success(`Uploaded ${data.validation.accepted_records.toLocaleString()} records`);
      setFile(null);
      setInfo(null);
      onCreated(data);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const current = datasets.find((d) => d.id === selected);
  return (
    <Section n={1} title="CSV Upload" testId="section-upload"
      note="Upload your hospital's historical laboratory results. Each upload is kept as a separate dataset (for example one month or quarter).">
      <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-slate-300 px-4 py-4 text-sm text-slate-600 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-slate-400">
        <Upload className="h-4 w-4 text-slate-400" />
        <span>{busy && !info ? "Reading file…" : file ? `${file.name} · ${info?.rows.toLocaleString()} rows · ${info?.columns.length} columns detected` : "Choose a hospital laboratory CSV (max 20 MB)"}</span>
        <input type="file" accept=".csv" className="sr-only" data-testid="quality-upload-input" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </label>

      {info && (
        <div className="mt-5 space-y-4" data-testid="mapping-panel">
          <p className="text-xs text-slate-500">Match your file's columns to these fields. Fields marked * are required.</p>
          <Mapper fields={fields} info={info} mapping={mapping} setMapping={setMapping} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><Label htmlFor="ds-label" className="text-xs">Period / dataset label *</Label>
              <Input id="ds-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Q1 2026" className="mt-1 h-9" data-testid="dataset-label-input" /></div>
            <div><Label htmlFor="ds-analyser" className="text-xs">Analyser / HI method</Label>
              <Input id="ds-analyser" value={analyser} onChange={(e) => setAnalyser(e.target.value)} placeholder="Optional, used for period comparison" className="mt-1 h-9" data-testid="dataset-analyser-input" /></div>
          </div>
          <div className="flex gap-2">
            <Button onClick={save} disabled={busy || !mapping.specimen_id || !mapping.hemolysis_index || !label.trim()} className="bg-slate-900 hover:bg-slate-800" data-testid="dataset-save-button">
              {busy ? "Processing…" : "Validate and analyse"}
            </Button>
            <Button variant="ghost" onClick={() => { setFile(null); setInfo(null); }} data-testid="dataset-cancel-button">Cancel</Button>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
        <Pick label="Dataset being analysed" value={selected} allLabel={null} className="min-w-[280px]" testId="dataset-select"
          options={datasets.map((d) => ({ value: d.id, label: d.demo ? `${d.label} (demo)` : `${d.label} · ${d.original_filename}` }))} onChange={onSelect} />
        {current && !current.demo && (
          <ConfirmButton title="Delete this dataset?" description="The uploaded file will no longer be available for analysis." onConfirm={() => onDeleted(current.id)} testId="dataset-delete-button">
            <Trash2 className="mr-1 h-4 w-4" />Delete
          </ConfirmButton>
        )}
        <span className="text-xs text-slate-500" data-testid="dataset-source-label">
          {current?.demo ? "Showing AACC demonstration data — not your hospital's data." : current ? "Showing your hospital's uploaded data." : ""}
        </span>
      </div>
      {validation && <Validation v={validation} />}
    </Section>
  );
}
