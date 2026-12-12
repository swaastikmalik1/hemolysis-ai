import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import { AlertTriangle, Download, FileSpreadsheet, FileText, Loader2, Play, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, Notice, PageHeader, Panel, RiskBadge, StatCard, Tag } from "@/components/common";
import { ConfirmButton } from "@/components/ConfirmButton";
import { RiskDonut } from "@/charts/Charts";
import { useApi } from "@/hooks/useApi";
import { api, download, errMsg } from "@/lib/api";
import { MODEL_NAMES, fmtDate, pct } from "@/lib/format";

const MAX_MB = 5;

const PreviewTable = ({ rows }) => {
  if (!rows?.length) return null;
  const cols = Object.keys(rows[0]);
  return (
    <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
      <Table data-testid="batch-preview-table">
        <TableHeader><TableRow>{cols.map((c) => <TableHead key={c} className="whitespace-nowrap bg-slate-50 font-mono text-[11px]">{c}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.map((r, i) => <TableRow key={i}>{cols.map((c) => <TableCell key={c} className="whitespace-nowrap text-xs">{r[c] ?? <span className="text-rose-500">missing</span>}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    </div>
  );
};

const JobResults = ({ job }) => {
  const s = job.summary;
  const dist = [{ category: "Low", count: s.low }, { category: "Moderate", count: s.moderate }, { category: "High", count: s.high }];
  return (
    <div className="space-y-6" data-testid="batch-results">
      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Uploaded" value={job.total_rows} testId="batch-total-records" />
        <StatCard label="Processed" value={s.processed} testId="batch-processed-records" />
        <StatCard label="Invalid" value={job.invalid_rows} testId="batch-invalid-records" />
        <StatCard label="High risk" value={s.high} accent testId="batch-high-risk" />
        <StatCard label="Avg. probability" value={pct(s.avg_probability, 2)} testId="batch-avg-probability" />
        <StatCard label="Threshold" value={s.threshold.toFixed(3)} testId="batch-threshold" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Panel title="Risk distribution"><RiskDonut data={dist} /></Panel>
        <Panel title="Highest probabilities" subtitle="Top 10 rows">
          <Table>
            <TableHeader><TableRow><TableHead>CSV row</TableHead><TableHead>Prediction ID</TableHead><TableHead className="text-right">Probability</TableHead><TableHead>Category</TableHead></TableRow></TableHeader>
            <TableBody>
              {[...job.results].sort((a, b) => b.probability - a.probability).slice(0, 10).map((r) => (
                <TableRow key={r.prediction_id}><TableCell>{r.row}</TableCell><TableCell className="font-mono text-xs">{r.prediction_id}</TableCell><TableCell className="text-right">{pct(r.probability, 2)}</TableCell><TableCell><RiskBadge category={r.risk_category} /></TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </div>
    </div>
  );
};

export default function BatchAnalysis() {
  const [modelType, setModelType] = useState("hemolysis");
  const [file, setFile] = useState(null);
  const [localPreview, setLocalPreview] = useState(null);
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [colError, setColError] = useState(null);
  const inputRef = useRef();
  const jobs = useApi("/batch");
  const poll = useRef();

  useEffect(() => () => clearInterval(poll.current), []);

  const reset = () => { setFile(null); setLocalPreview(null); setJob(null); setColError(null); };

  const pick = (f) => {
    reset();
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".csv")) return toast.error("Please choose a .csv file");
    if (f.size > MAX_MB * 1024 * 1024) return toast.error(`File exceeds ${MAX_MB} MB`);
    setFile(f);
    Papa.parse(f, { header: true, preview: 10, skipEmptyLines: true, complete: (r) => setLocalPreview(r.data) });
  };

  const validate = async () => {
    setBusy(true);
    setColError(null);
    try {
      const fd = new FormData();
      fd.append("model_type", modelType);
      fd.append("file", file);
      const res = await api.post("/batch/validate", fd);
      setJob(res.data);
      toast.success(`Validated: ${res.data.valid_rows_count} valid, ${res.data.invalid_rows} invalid`);
      jobs.reload();
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (d?.missing_columns) setColError(d);
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const track = (id) => {
    clearInterval(poll.current);
    poll.current = setInterval(async () => {
      try {
        const res = await api.get(`/batch/${id}`);
        setJob(res.data);
        if (res.data.status !== "running") {
          clearInterval(poll.current);
          jobs.reload();
          res.data.status === "completed" ? toast.success("Batch completed") : toast.error(res.data.failure || "Batch failed");
        }
      } catch (e) {
        clearInterval(poll.current);
        toast.error(errMsg(e));
      }
    }, 1000);
  };

  const run = async () => {
    try {
      await api.post(`/batch/${job.id}/run`);
      setJob({ ...job, status: "running", processed: 0 });
      track(job.id);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const open = async (id) => {
    try {
      const res = await api.get(`/batch/${id}`);
      setJob(res.data);
      setModelType(res.data.model_type);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const dl = (path, name) => download(path, name).catch((e) => toast.error(errMsg(e)));
  const progress = job && job.valid_rows_count ? Math.round(((job.processed || 0) / job.valid_rows_count) * 100) : 0;

  return (
    <>
      <PageHeader eyebrow="Batch analysis" title="Batch CSV predictions"
        description="Upload a CSV for one model at a time. Columns are validated against that model's exact schema — features from the two models are never mixed." />
      <div className="space-y-6">
        <Panel title="1 · Choose model and upload" subtitle={`CSV only · max ${MAX_MB} MB · max 5,000 rows`}
          action={<Button size="sm" variant="outline" className="rounded-full text-xs" onClick={() => dl(`/batch/template/${modelType}`, `hemoguard_${modelType}_template.csv`)} data-testid="csv-template-download-btn"><Download className="mr-1.5 h-3.5 w-3.5" />Sample template</Button>}>
          <Tabs value={modelType} onValueChange={(v) => { setModelType(v); reset(); }}>
            <TabsList className="mb-5" data-testid="batch-model-tabs">
              <TabsTrigger value="hemolysis" data-testid="batch-model-hemolysis">{MODEL_NAMES.hemolysis}</TabsTrigger>
              <TabsTrigger value="pre_analytical" data-testid="batch-model-pre">{MODEL_NAMES.pre_analytical}</TabsTrigger>
            </TabsList>
          </Tabs>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}
            onClick={() => inputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center transition-colors hover:border-slate-300 hover:bg-slate-50"
            data-testid="csv-dropzone"
          >
            <UploadCloud className="mb-3 h-7 w-7 text-slate-400" />
            <div className="text-sm font-medium text-slate-800">{file ? file.name : "Drop a CSV file here or click to browse"}</div>
            <div className="mt-1 text-xs text-slate-500">{file ? `${(file.size / 1024).toFixed(1)} KB` : "Use the sample template to see the expected columns"}</div>
            <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} data-testid="csv-dropzone-input" />
          </div>
          {localPreview && !job && (
            <div className="mt-6 space-y-4">
              <div className="eyebrow">Preview (first rows, parsed locally)</div>
              <PreviewTable rows={localPreview} />
              <Button onClick={validate} disabled={busy} className="rounded-full bg-slate-900" data-testid="csv-validate-btn">
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Validate file
              </Button>
            </div>
          )}
          {colError && (
            <div className="mt-4" data-testid="column-error">
              <Notice tone="rose" icon={AlertTriangle}>
                <b>{colError.message}</b><br />Required: <span className="font-mono">{colError.required_columns.join(", ")}</span>
              </Notice>
            </div>
          )}
        </Panel>

        {job && (
          <Panel title="2 · Data quality summary" subtitle={`${job.id} · ${job.filename} · ${MODEL_NAMES[job.model_type]}`} testId="batch-validation-summary"
            action={job.error_count > 0 && <Button size="sm" variant="outline" className="rounded-full text-xs" onClick={() => dl(`/batch/${job.id}/errors.csv`, `${job.id}_validation_errors.csv`)} data-testid="download-validation-errors-btn"><Download className="mr-1.5 h-3.5 w-3.5" />Validation errors</Button>}>
            <div className="grid gap-4 sm:grid-cols-4">
              <StatCard label="Total records" value={job.total_rows} testId="validation-total" />
              <StatCard label="Valid" value={job.valid_rows_count} testId="validation-valid" />
              <StatCard label="Invalid" value={job.invalid_rows} accent={job.invalid_rows > 0} testId="validation-invalid" />
              <StatCard label="Missing values" value={Object.values(job.missing_values || {}).reduce((a, b) => a + b, 0)} hint="Across required columns" testId="validation-missing" />
            </div>
            {job.extra_columns?.length > 0 && <p className="mt-4 text-xs text-slate-500">Ignored extra columns: <span className="font-mono">{job.extra_columns.join(", ")}</span></p>}
            {job.errors?.length > 0 && (
              <div className="mt-5 max-h-64 overflow-auto rounded-lg border border-rose-100">
                <Table data-testid="validation-errors-table">
                  <TableHeader><TableRow><TableHead>Row</TableHead><TableHead>Column</TableHead><TableHead>Value</TableHead><TableHead>Problem</TableHead></TableRow></TableHeader>
                  <TableBody>{job.errors.slice(0, 50).map((e, i) => <TableRow key={i}><TableCell>{e.row}</TableCell><TableCell className="font-mono text-xs">{e.column}</TableCell><TableCell className="text-xs">{e.value || "—"}</TableCell><TableCell className="text-xs text-rose-700">{e.error}</TableCell></TableRow>)}</TableBody>
                </Table>
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {job.status === "validated" && (
                <Button onClick={run} disabled={!job.valid_rows_count} className="rounded-full bg-slate-900" data-testid="csv-run-batch-btn"><Play className="mr-2 h-4 w-4" />Run predictions for {job.valid_rows_count} valid rows</Button>
              )}
              {job.status === "running" && (
                <div className="w-full max-w-md" data-testid="batch-progress">
                  <div className="mb-2 flex justify-between text-xs text-slate-500"><span>Scoring rows…</span><span>{job.processed || 0} / {job.valid_rows_count}</span></div>
                  <Progress value={progress} className="h-2" />
                </div>
              )}
              {job.status === "completed" && (
                <>
                  <Button variant="outline" className="rounded-full" onClick={() => dl(`/batch/${job.id}/results.csv`, `${job.id}_predictions.csv`)} data-testid="export-csv-results-btn"><FileSpreadsheet className="mr-2 h-4 w-4" />Download predictions CSV</Button>
                  <Button variant="outline" className="rounded-full" onClick={() => dl(`/reports/batch/${job.id}`, `HemoGuard_${job.id}.pdf`)} data-testid="batch-pdf-btn"><FileText className="mr-2 h-4 w-4" />Batch PDF report</Button>
                </>
              )}
              {job.status === "failed" && <Tag tone="rose">Failed</Tag>}
            </div>
          </Panel>
        )}

        {job?.status === "completed" && job.summary && <JobResults job={job} />}

        <Panel title="Previous batches" subtitle="Batch jobs in this workspace">
          {!jobs.data?.length ? <EmptyState title="No batches yet" description="Validated and completed batches will appear here." /> : (
            <Table data-testid="batch-jobs-table">
              <TableHeader><TableRow><TableHead>Batch</TableHead><TableHead>Created</TableHead><TableHead>Model</TableHead><TableHead>File</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Rows</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {jobs.data.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell><button className="font-mono text-xs underline-offset-2 hover:underline" onClick={() => open(j.id)} data-testid={`open-batch-${j.id}`}>{j.id}</button></TableCell>
                    <TableCell className="text-xs text-slate-500">{fmtDate(j.created_at)}</TableCell>
                    <TableCell className="text-xs">{MODEL_NAMES[j.model_type]}</TableCell>
                    <TableCell className="max-w-[160px] truncate text-xs">{j.filename}</TableCell>
                    <TableCell><Tag tone={j.status === "completed" ? "green" : j.status === "failed" ? "rose" : "slate"}>{j.status}</Tag></TableCell>
                    <TableCell className="text-right text-xs">{j.valid_rows_count}/{j.total_rows}</TableCell>
                    <TableCell className="text-right">
                      <ConfirmButton title="Delete this batch?" description="The batch job and all of its predictions will be permanently removed from history." onConfirm={async () => {
                        try { await api.delete(`/batch/${j.id}`); toast.success("Batch deleted"); if (job?.id === j.id) reset(); jobs.reload(); } catch (e) { toast.error(errMsg(e)); }
                      }} testId={`delete-batch-${j.id}`}><Trash2 className="h-3.5 w-3.5" /></ConfirmButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
