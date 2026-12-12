import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Droplets, FlaskConical, RotateCcw, TestTubes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState, Loading, PageHeader, StatCard, Tag } from "@/components/common";
import CollectorTable, { FilterSelect } from "@/components/recollect/CollectorTable";
import { CostPanel, PatternPanel, Priorities } from "@/components/recollect/Panels";
import UploadMapper from "@/components/recollect/UploadMapper";
import { api, errMsg } from "@/lib/api";

const Summary = ({ s }) => (
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="recollect-summary">
    <StatCard label="Specimens analysed" value={s.specimens.toLocaleString()} hint={`${s.tests.toLocaleString()} test results`} icon={TestTubes} testId="stat-specimens" />
    <StatCard label="Hemolysis-positive" value={s.hemolysed.toLocaleString()} hint="HI at or above the cut-off" icon={Droplets} accent testId="stat-hemolysed" />
    <StatCard label="Overall hemolysis rate" value={`${(s.rate * 100).toFixed(1)}%`} hint={`${s.hemolysed.toLocaleString()} of ${s.specimens.toLocaleString()}`} icon={Activity} testId="stat-rate" />
    <StatCard label="Exceeding redraw threshold" value={s.redraw_specimens === null ? "—" : s.redraw_specimens.toLocaleString()}
      hint={s.redraw_specimens === null ? "No redraw thresholds available" : `${(s.redraw_rate * 100).toFixed(2)}% of ${s.with_threshold.toLocaleString()} specimens with a threshold`} icon={FlaskConical} testId="stat-redraw" />
    <StatCard label="Potential recollections" value={s.potential_recollections === null ? "—" : s.potential_recollections.toLocaleString()} hint="Estimate · one per specimen" icon={RotateCcw} accent testId="stat-recollections" />
  </div>
);

export default function ReCollect() {
  const [source, setSource] = useState("aacc");
  const [meta, setMeta] = useState(null);
  const [cutoff, setCutoff] = useState(50);
  const [minSamples, setMinSamples] = useState(30);
  const [filters, setFilters] = useState({});
  const [upload, setUpload] = useState(null);
  const [res, setRes] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  useEffect(() => { api.get("/recollect/fields").then((r) => setMeta(r.data)).catch(() => {}); }, []);

  const run = useCallback(async () => {
    if (source === "upload" && !upload) { setRes(null); return; }
    const id = ++seq.current;
    const params = { cutoff: Number(cutoff) || 50, min_samples: Number(minSamples) || 30, filters };
    setLoading(true);
    setError(null);
    try {
      let data;
      if (source === "aacc") ({ data } = await api.post("/recollect/aacc", params));
      else {
        const fd = new FormData();
        fd.append("file", upload.file);
        fd.append("mapping", JSON.stringify(upload.mapping));
        fd.append("params", JSON.stringify(params));
        if (upload.threshold) fd.append("single_threshold", upload.threshold);
        if (upload.cost) fd.append("cost_per_redraw", upload.cost);
        ({ data } = await api.post("/recollect/upload/analyze", fd));
      }
      if (id === seq.current) setRes(data);
    } catch (e) {
      if (id === seq.current) { setError(errMsg(e)); setRes(null); }
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [source, upload, cutoff, minSamples, filters]);

  useEffect(() => { const t = setTimeout(run, 300); return () => clearTimeout(t); }, [run]);

  const switchSource = (v) => { setSource(v); setFilters({}); setRes(null); };
  const isUpload = res?.source === "upload";
  const costNote = isUpload ? `Cost: ${res.validation.cost_source}. Threshold: ${res.validation.threshold_source}.` : "Costs from the AACC redraw_costs.csv by encounter type; thresholds from redraw_thresholds.csv.";

  return (
    <>
      <PageHeader eyebrow="Model A · Hemolysis prevention intelligence" title="ReCollect AI"
        description="Understand observed hemolysis patterns, see where collection quality may need attention, and estimate the cost of potential recollections from your laboratory records." />

      <div className="mb-6 flex flex-wrap items-end gap-4">
        <Tabs value={source} onValueChange={switchSource}>
          <TabsList>
            <TabsTrigger value="aacc" data-testid="source-aacc-tab">AACC demonstration dataset</TabsTrigger>
            <TabsTrigger value="upload" data-testid="source-upload-tab">My laboratory dataset</TabsTrigger>
          </TabsList>
        </Tabs>
        {res && <Tag tone={isUpload ? "rose" : "slate"} testId="source-badge">{isUpload ? "Results from your uploaded dataset" : "AACC demonstration results"}</Tag>}
      </div>

      {source === "upload" && meta && <div className="mb-6"><UploadMapper fields={meta.fields} onReady={(u) => { setFilters({}); setUpload(u); }} onFileChange={() => { setUpload(null); setRes(null); }} /></div>}

      {(source === "aacc" || upload) && (
        <div className="panel mb-6 flex flex-wrap items-end gap-4 p-5" data-testid="recollect-controls">
          <div className="w-40">
            <div className="eyebrow mb-1">Hemolysis cut-off (HI ≥)</div>
            <Input type="number" min="1" value={cutoff} onChange={(e) => setCutoff(e.target.value)} className="h-9" data-testid="cutoff-input" />
          </div>
          <div className="w-40">
            <div className="eyebrow mb-1">Minimum specimens</div>
            <Input type="number" min="1" value={minSamples} onChange={(e) => setMinSamples(e.target.value)} className="h-9" data-testid="min-samples-input" />
          </div>
          {res && [["encounter_type", "Encounter type"], ["specimen_type", "Specimen type"], ["nursing_unit", "Nursing unit"]].map(([k, l]) => (
            <FilterSelect key={k} label={l} value={filters[k]} options={res.options[k]} testId={`filter-${k}`}
              onChange={(v) => setFilters({ ...filters, [k]: v })} />
          ))}
          {Object.values(filters).some(Boolean) && <Button variant="ghost" size="sm" onClick={() => setFilters({})} data-testid="clear-filters">Clear filters</Button>}
          <p className="basis-full text-xs text-slate-500">
            Hemolysis-positive = specimen hemolysis index at or above this cut-off (set by your laboratory). Redraw criteria use each test's own threshold and are counted separately.
            {isUpload && ` Upload check: ${res.validation.rows.toLocaleString()} rows, ${res.validation.blank_hi} blank and ${res.validation.invalid_hi} invalid hemolysis index values excluded.`}
          </p>
        </div>
      )}

      {loading && !res && <Loading label="Analysing specimens…" />}
      {error && <ErrorState message={error} onRetry={run} />}
      {res && (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {res.summary.specimens === 0 ? <ErrorState message="No specimens match these filters." /> : (
            <>
              <Summary s={res.summary} />
              <Priorities items={res.priorities} minSamples={res.params.min_samples} />
              <CollectorTable block={res.collectors} labRate={res.summary.rate} minSamples={res.params.min_samples} />
              <PatternPanel patterns={res.patterns} labRate={res.summary.rate} minSamples={res.params.min_samples} />
              {res.summary.redraw_specimens === null ? <ErrorState message="Redraw and cost analysis is unavailable: no redraw threshold was mapped or entered." /> : <CostPanel cost={res.cost} sourceNote={costNote} />}
            </>
          )}
        </div>
      )}
    </>
  );
}
