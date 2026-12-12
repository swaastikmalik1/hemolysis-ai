import { useState } from "react";
import { GraduationCap } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, Panel, StatCard } from "@/components/common";
import { CostBar, RateBar } from "@/charts/RecollectCharts";

const money = (v) => (v === null || v === undefined ? "—" : `$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
const DIMS = ["nursing_unit", "draw_site", "specimen_type", "encounter_type", "collection_day", "collection_hour"];

export const PatternPanel = ({ patterns, labRate, minSamples }) => {
  const [dim, setDim] = useState("nursing_unit");
  const block = patterns[dim];
  const vertical = dim === "collection_day" || dim === "collection_hour";
  const rows = vertical ? block.rows : block.rows.slice(0, 25);
  return (
    <Panel title="Collection pattern analysis" testId="pattern-panel"
      subtitle="Bars show the observed hemolysis rate; hover for specimen counts. Dashed red line = lab average. Red = Training Priority, amber = Further Review, grey = too few specimens.">
      <Tabs value={dim} onValueChange={setDim}>
        <TabsList className="mb-4 flex h-auto flex-wrap">
          {DIMS.map((d) => <TabsTrigger key={d} value={d} data-testid={`pattern-tab-${d}`}>{patterns[d].label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {!block.available ? <EmptyState title="Not available" description={`${block.label} is not recorded in this dataset.`} /> : (
        <>
          <RateBar rows={rows} labRate={labRate} vertical={vertical} height={vertical ? 300 : Math.max(220, rows.length * 22)} testId={`pattern-chart-${dim}`} />
          <p className="mt-3 text-xs text-slate-500">
            {block.missing > 0 && `${block.missing.toLocaleString()} specimens have no ${block.label.toLowerCase()} recorded and are excluded. `}
            {!vertical && block.rows.length > 25 && `Showing the 25 highest-volume of ${block.rows.length} categories. `}
            {dim === "collection_day" && "Collection day is the day number recorded in the dataset (1–31). "}
            Minimum {minSamples} specimens for a category to be labelled. Observed associations do not establish causes.
          </p>
        </>
      )}
    </Panel>
  );
};

export const CostPanel = ({ cost, sourceNote }) => (
  <Panel title="Recollection cost analysis (estimates)" testId="cost-panel"
    subtitle={`One potential redraw per specimen whose hemolysis index exceeded the redraw threshold of at least one ordered test. ${sourceNote}`}>
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Potential redraw events" value={cost.events.toLocaleString()} testId="cost-events" />
      <StatCard label="Estimated redraw cost" value={money(cost.total)} hint={cost.total === null ? "No cost figures available" : `${cost.priced_events} events priced`} accent testId="cost-total" />
      <StatCard label="Average per event" value={cost.priced_events ? money(cost.total / cost.priced_events) : "—"} testId="cost-avg" />
    </div>
    {cost.total !== null && (
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <div className="eyebrow mb-2">Cost by encounter type</div>
          <CostBar rows={cost.by_encounter.filter((r) => r.cost !== null)} testId="cost-by-encounter-chart" />
          <table className="mt-3 w-full text-xs">
            <tbody>
              {cost.by_encounter.map((r) => (
                <tr key={r.category} className="border-t border-slate-100">
                  <td className="py-1.5">{r.category}</td><td>{r.events} events</td>
                  <td>{r.unit_cost ? `${money(r.unit_cost)} each` : "no cost"}</td><td className="text-right font-medium">{money(r.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="eyebrow mb-2">Cost by nursing unit (top 10)</div>
          {cost.by_nursing_unit.length ? <CostBar rows={cost.by_nursing_unit.slice(0, 10)} height={300} testId="cost-by-unit-chart" /> : <p className="text-sm text-slate-400">Nursing unit not available.</p>}
        </div>
      </div>
    )}
  </Panel>
);

const KIND = { collector: "Collector", nursing_unit: "Nursing unit", draw_site: "Draw site" };

export const Priorities = ({ items, minSamples }) => {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 6);
  return (
  <Panel title="Training priorities" testId="training-priorities"
    subtitle={`Shown only where the observed rate is clearly above the lab average (95% CI) and there are at least ${minSamples} specimens. Recommendations should be reviewed by authorised laboratory staff.`}>
    {!items.length ? <EmptyState icon={GraduationCap} title="No training priorities" description="No collector or area has a clearly higher observed rate with enough specimens." /> : (
      <ul className="space-y-3">
        {shown.map((p) => (
          <li key={`${p.kind}-${p.name}`} className="flex gap-3 rounded-xl border border-slate-100 p-4" data-testid="training-priority-item">
            <span className="mt-0.5 h-fit rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">{KIND[p.kind]}</span>
            <p className="text-sm leading-relaxed text-slate-700">{p.text}</p>
          </li>
        ))}
      </ul>
    )}
    {items.length > 6 && (
      <button type="button" onClick={() => setAll(!all)} className="mt-4 text-sm font-medium text-rose-700 hover:underline" data-testid="priorities-toggle">
        {all ? "Show fewer" : `Show all ${items.length}`}
      </button>
    )}
  </Panel>
  );
};
