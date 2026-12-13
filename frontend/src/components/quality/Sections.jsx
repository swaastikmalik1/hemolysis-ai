import { useState } from "react";
import { Activity, AlertOctagon, Gauge, Percent } from "lucide-react";
import { StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { GroupTable, Pick, Section, SimpleBar, Status, Td, Th, hi, num, pct } from "./shared";

export const Overview = ({ o, useRate }) => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="section-overview">
    <StatCard label="Total specimens" value={num(o.specimens)} icon={Activity} testId="kpi-0" />
    <StatCard label="Hemolysis-positive" value={useRate ? num(o.positive) : "—"} icon={AlertOctagon} accent testId="kpi-1" />
    <StatCard label="Hemolysis rate" value={useRate ? pct(o.rate) : "—"} icon={Percent} testId="kpi-2" />
    <StatCard label="Average HI" value={hi(o.mean_hi)} icon={Gauge} testId="kpi-3" />
  </div>
);

export const GroupSection = ({ title, note, block, useRate, avg, label, testId }) => (
  <Section title={title} testId={testId}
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
  <Section title="Encounter Type Analysis" testId="section-encounter"
    note={block.missing ? `${block.missing.toLocaleString()} specimens without an encounter type are excluded.` : ""}>
    {!block.rows.length ? <p className="text-sm text-slate-400">This column is not available in the dataset.</p> : (
      <>
        <SimpleBar rows={block.rows} useRate={useRate} avg={avg} height={220} testId="encounter-chart" />
        <GroupTable rows={block.rows} useRate={useRate} label="Encounter type" testId="encounter-table" />
      </>
    )}
  </Section>
);

export const TestSection = ({ tests, useRate }) => (
  <Section title="Test-wise Analysis" testId="section-tests" note="Per test result, ordered by average HI (tests with enough results first).">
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
    <Section title="Key Findings and Recommendations" testId="section-findings"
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
