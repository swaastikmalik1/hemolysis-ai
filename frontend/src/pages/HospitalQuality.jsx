import { useCallback, useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading } from "@/components/common";
import HiSettings from "@/components/quality/HiSettings";
import { EncounterSection, Findings, GroupSection, Overview, TestSection, Tracking } from "@/components/quality/Sections";
import UnitSection from "@/components/quality/UnitSection";
import UploadSection from "@/components/quality/UploadSection";
import { Pick } from "@/components/quality/shared";
import { api, download, errMsg } from "@/lib/api";

const FILTERS = [["encounter_type", "Encounter type"], ["specimen_type", "Specimen type"], ["medical_service", "Medical service"]];

export default function HospitalQuality() {
  const [fields, setFields] = useState([]);
  const [datasets, setDatasets] = useState([]);
  const [settings, setSettings] = useState(null);
  const [selected, setSelected] = useState("");
  const [filters, setFilters] = useState({});
  const [res, setRes] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    Promise.all([api.get("/quality/fields"), api.get("/quality/datasets"), api.get("/quality/settings")])
      .then(([f, d, s]) => { setFields(f.data); setDatasets(d.data); setSettings(s.data); setSelected(d.data[0]?.id || ""); })
      .catch((e) => setError(errMsg(e)));
  }, []);

  const run = useCallback(async () => {
    if (!selected || !settings) return;
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post("/quality/analyze", { dataset_id: selected, filters });
      if (id === seq.current) setRes(data);
    } catch (e) {
      if (id === seq.current) { setError(errMsg(e)); setRes(null); }
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [selected, filters, settings]);

  useEffect(() => { run(); }, [run]);

  const select = (id) => { setSelected(id); setFilters({}); setRes(null); };
  const created = (ds) => { setDatasets([ds, ...datasets]); select(ds.id); };
  const deleted = async (id) => {
    try {
      await api.delete(`/quality/datasets/${id}`);
      const rest = datasets.filter((d) => d.id !== id);
      setDatasets(rest);
      select(rest[0]?.id || "");
      toast.success("Dataset deleted");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const report = async () => {
    try {
      await download(`/quality/report/${selected}?${new URLSearchParams(filters)}`, "recollect-quality-report.pdf");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const useRate = res?.use_rate;
  const avg = res ? (useRate ? (res.overall.rate ?? 0) * 100 : res.overall.mean_hi) : 0;
  const ready = res && !res.empty && res.dataset?.id === selected;

  return (
    <div className="space-y-5" data-testid="hospital-quality-page">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900" data-testid="page-title">ReCollect AI — Hospital Hemolysis Quality Intelligence</h1>
        <p className="mt-1 text-sm text-slate-500">Upload your laboratory results to see where observed hemolysis is higher across departments, wards, services and tests.</p>
      </div>

      <UploadSection fields={fields} datasets={datasets} selected={selected} onSelect={select} onCreated={created} onDeleted={deleted}
        validation={res?.dataset?.id === selected ? res.validation : null} />
      {settings && <HiSettings settings={settings} orderables={res?.orderables || []} onSaved={setSettings} />}

      {res && res.dataset?.id === selected && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4" data-testid="quality-filters">
          {FILTERS.map(([k, l]) => (
            <Pick key={k} label={l} value={filters[k]} options={res.options[k] || []} onChange={(v) => setFilters({ ...filters, [k]: v })} testId={`filter-${k}`} />
          ))}
          {Object.values(filters).some(Boolean) && <Button variant="ghost" size="sm" onClick={() => setFilters({})} data-testid="clear-filters">Clear filters</Button>}
          <Button variant="outline" className="ml-auto h-9" onClick={report} disabled={!ready || loading} data-testid="download-report"><Download className="mr-1 h-4 w-4" />Download PDF report</Button>
        </div>
      )}

      {loading && !res && <Loading label="Analysing laboratory records…" />}
      {error && <ErrorState message={error} onRetry={run} />}
      {res?.empty && res.dataset?.id === selected && <p className="text-sm text-slate-500">No specimens match these filters.</p>}
      {ready && (
        <div className={`space-y-5 ${loading ? "opacity-60" : ""}`}>
          <Overview o={res.overall} useRate={useRate} records={res.test_records} />
          <GroupSection n={3} title="Department-wise Analysis" label="Department" block={res.department} useRate={useRate} avg={avg} testId="section-department"
            note={`Department source: ${res.department_source}.`} />
          <UnitSection block={res.nursing_unit} useRate={useRate} codes={res.unit_codes} settings={settings} onSettings={setSettings} />
          <GroupSection n={5} title="Medical Service Analysis" label="Medical service" block={res.medical_service} useRate={useRate} avg={avg} testId="section-service"
            note={res.medical_service.rows.length > 12 ? "Chart shows the 12 services with the most specimens; the table lists all." : ""} />
          <EncounterSection block={res.encounter_type} useRate={useRate} avg={avg} />
          <TestSection tests={res.tests} useRate={useRate} />
          <Findings items={res.findings} />
        </div>
      )}
      <Tracking datasets={datasets} settingsKey={JSON.stringify(settings)} />
    </div>
  );
}
