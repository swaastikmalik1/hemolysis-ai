import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errMsg } from "@/lib/api";
import { GroupTable, Pick, Section, SimpleBar, Status, Td, Th, hi, num, pct } from "./shared";

export const Overview = ({ o, useRate, records }) => {
  const items = [
    ["Total specimens analysed", num(o.specimens), `${num(records)} test results`],
    ["Hemolysis-positive specimens", useRate ? num(o.positive) : "—", useRate ? `of ${num(o.assessable)} with a cutoff` : "Set an HI cutoff to count"],
    ["Overall observed hemolysis rate", useRate ? pct(o.rate) : "—", useRate && o.rate_ci ? `95% CI ${pct(o.rate_ci[0])}–${pct(o.rate_ci[1])}` : ""],
    ["Average hemolysis index", hi(o.mean_hi), `Median ${hi(o.median_hi)}`],
  ];
  return (
    <Section n={2} title="Overall Hospital Quality Overview" testId="section-overview">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {items.map(([l, v, h], i) => (
          <div key={l} className="bg-white p-4" data-testid={`kpi-${i}`}>
            <div className="text-xs text-slate-500">{l}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{v}</div>
            <div className="mt-0.5 text-xs text-slate-400">{h}</div>
          </div>
        ))}
      </div>
    </Section>
  );
};

export const GroupSection = ({ n, title, note, block, useRate, avg, label, testId }) => (
  <Section n={n} title={title} testId={testId}
    note={[note, block.missing ? `${block.missing.toLocaleString()} specimens without a value are excluded.` : ""].filter(Boolean).join(" ")}>
    {block.rows.length ? (
      <>
        <SimpleBar rows={block.rows.slice(0, 12)} useRate={useRate} avg={avg} testId={`${testId}-chart`} />
        <div className="mt-4"><GroupTable rows={block.rows} useRate={useRate} label={label} testId={`${testId}-table`} /></div>
      </>
    ) : <p className="text-sm text-slate-400">This column is not available in the dataset.</p>}
  </Section>
);

export const EncounterSection = ({ block, useRate, avg }) => (
  <Section n={6} title="Encounter Type Analysis" testId="section-encounter"
    note={block.missing ? `${block.missing.toLocaleString()} specimens without an encounter type are excluded.` : ""}>
    {!block.rows.length ? <p className="text-sm text-slate-400">This column is not available in the dataset.</p> : (
      <>
        <SimpleBar rows={block.rows} useRate={useRate} avg={avg} height={220} testId="encounter-chart" />
        <GroupTable rows={block.rows} useRate={useRate} label="Encounter type" testId="encounter-table" />
        <div className="mt-5 text-xs font-medium text-slate-600">HI distribution (share of specimens)</div>
        <div className="overflow-x-auto">
          <table className="mt-1 w-full text-sm" data-testid="encounter-bands">
            <thead><tr><Th>Encounter type</Th>{block.rows[0].bands.map((b) => <Th key={b.band} right>HI {b.band}</Th>)}</tr></thead>
            <tbody>{block.rows.map((r) => (
              <tr key={r.code}><Td>{r.name}</Td>{r.bands.map((b) => <Td key={b.band} right>{pct(b.share)}</Td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </>
    )}
  </Section>
);

export const TestSection = ({ tests, useRate }) => (
  <Section n={7} title="Test-wise Analysis" testId="section-tests" note="Per test result, ordered by average HI (tests with enough results first).">
    {!tests.length ? <p className="text-sm text-slate-400">Orderable / test column is not available in the dataset.</p> : (
      <div className="max-h-[480px] overflow-auto">
        <table className="w-full text-sm" data-testid="tests-table">
          <thead className="sticky top-0 bg-white"><tr>
            <Th>Test</Th><Th right>Total results</Th><Th right>Average HI</Th><Th right>Median HI</Th>
            {useRate && <><Th right>Cutoff</Th><Th right>Hemolysis-positive</Th><Th right>Rate</Th></>}<Th>Compared with average</Th>
          </tr></thead>
          <tbody>{tests.map((t) => (
            <tr key={t.name} data-testid="tests-row">
              <Td>{t.name}</Td><Td right>{num(t.results)}</Td><Td right>{hi(t.mean_hi)}</Td><Td right>{hi(t.median_hi)}</Td>
              {useRate && <><Td right>{t.cutoff ?? "—"}</Td><Td right>{num(t.positive)}</Td><Td right>{pct(t.rate)}</Td></>}
              <Td><Status s={t.status} /></Td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    )}
  </Section>
);

export const Findings = ({ items }) => {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 6);
  return (
    <Section n={8} title="Key Findings and Recommendations" testId="section-findings"
      note="Generated from the calculations above. A higher observed level shows where to look, not who or what caused it.">
      {!items.length ? <p className="text-sm text-slate-500">No area has an observed hemolysis level clearly above the hospital average.</p> : (
        <div className="space-y-3">
          {shown.map((f) => (
            <div key={`${f.kind}-${f.area}`} className="rounded-md border border-slate-200 p-4 text-sm leading-relaxed" data-testid="finding-item">
              <p><span className="text-xs font-semibold tracking-wide text-slate-500">FINDING: </span>{f.finding}</p>
              <p><span className="text-xs font-semibold tracking-wide text-slate-500">EVIDENCE: </span>{f.evidence}</p>
              <p><span className="text-xs font-semibold tracking-wide text-slate-500">AREA REQUIRING ATTENTION: </span>{f.area}</p>
              <p><span className="text-xs font-semibold tracking-wide text-slate-500">SUGGESTED INVESTIGATION: </span>{f.suggested}</p>
            </div>
          ))}
          {items.length > 6 && <Button variant="outline" size="sm" onClick={() => setAll(!all)} data-testid="findings-toggle">{all ? "Show fewer" : `Show all ${items.length} findings`}</Button>}
        </div>
      )}
    </Section>
  );
};

const fmt = (v, useRate) => (useRate ? pct(v) : hi(v));
const diff = (r, useRate) => (r.diff === null ? "—" : useRate ? `${r.diff > 0 ? "+" : ""}${(r.diff * 100).toFixed(1)} pts` : `${r.diff > 0 ? "+" : ""}${r.diff.toFixed(1)}`);
const TONE = { Improved: "text-emerald-700 font-medium", Worsened: "text-rose-700 font-medium", "No clear change": "text-slate-600", "Too few specimens": "text-slate-400" };

export const Tracking = ({ datasets, settingsKey }) => {
  const own = datasets.filter((d) => !d.demo);
  const [prev, setPrev] = useState("");
  const [curr, setCurr] = useState("");
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setRes(null); }, [settingsKey, datasets]);
  const run = async () => {
    setBusy(true);
    setRes(null);
    try {
      const { data } = await api.post("/quality/compare", { previous_id: prev, current_id: curr });
      setRes(data);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const opts = own.map((d) => ({ value: d.id, label: `${d.label}${d.analyser ? ` · ${d.analyser}` : ""}` }));
  const Row = ({ name, r, u }) => (
    <tr data-testid="tracking-row">
      <Td>{name}</Td><Td right>{fmt(r.prev, u)} <span className="text-xs text-slate-400">n={num(r.prev_n)}</span></Td>
      <Td right>{fmt(r.curr, u)} <span className="text-xs text-slate-400">n={num(r.curr_n)}</span></Td>
      <Td right>{diff(r, u)}</Td><Td><span className={`text-xs ${TONE[r.status]}`}>{r.status}</span></Td>
    </tr>
  );
  return (
    <Section n={9} title="Quality Improvement Tracking" testId="section-tracking"
      note="Compare two uploaded periods using the same HI settings. Periods recorded with different analysers / HI methods are not compared. A change counts as improved or worsened only when its 95% confidence interval excludes zero.">
      {own.length < 2 ? <p className="text-sm text-slate-500">Upload at least two periods (for example two months or quarters) to compare them.</p> : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Pick label="Previous period" value={prev} allLabel={null} options={opts} onChange={(v) => { setPrev(v); setRes(null); }} testId="tracking-prev" className="min-w-[220px]" />
            <Pick label="Current period" value={curr} allLabel={null} options={opts} onChange={(v) => { setCurr(v); setRes(null); }} testId="tracking-curr" className="min-w-[220px]" />
            <Button onClick={run} disabled={!prev || !curr || prev === curr || busy} className="h-9 bg-slate-900 hover:bg-slate-800" data-testid="tracking-run">{busy ? "Comparing…" : "Compare"}</Button>
          </div>
          {res && (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-sm" data-testid="tracking-table">
                <thead><tr><Th>{res.use_rate ? "Observed hemolysis rate" : "Average HI"}</Th><Th right>{res.previous.label}</Th><Th right>{res.current.label}</Th><Th right>Change</Th><Th>Result</Th></tr></thead>
                <tbody>
                  <Row name="Whole hospital" r={res.overall} u={res.use_rate} />
                  {res.departments.map((d) => <Row key={d.name} name={d.name} r={d} u={res.use_rate} />)}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-slate-500">Department source: {res.department_source}. Minimum {res.min_specimens} specimens in each period.</p>
            </div>
          )}
        </>
      )}
    </Section>
  );
};
