import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const pct = (v, d = 1) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(d)}%`);
export const num = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString());
export const hi = (v) => (v === null || v === undefined ? "—" : Number(v).toFixed(1));

export const Section = ({ n, title, note, action, children, testId }) => (
  <section className="rounded-lg border border-slate-200 bg-white p-6" data-testid={testId}>
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{n}. {title}</h2>
        {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const STATUS = {
  "Higher than hospital average": "text-rose-700 font-medium",
  "Lower than hospital average": "text-emerald-700",
  "Similar to hospital average": "text-slate-600",
  "Too few specimens": "text-slate-400",
  "No applicable cutoff": "text-slate-400",
};
export const Status = ({ s }) => <span className={cn("whitespace-nowrap text-xs", STATUS[s])}>{s}</span>;

export const Th = ({ children, right }) => (
  <th className={cn("border-b border-slate-200 px-3 py-2 text-xs font-medium text-slate-500", right ? "text-right" : "text-left")}>{children}</th>
);
export const Td = ({ children, right, className }) => (
  <td className={cn("border-b border-slate-100 px-3 py-2", right && "text-right tabular-nums", className)}>{children}</td>
);

export const GroupTable = ({ rows, useRate, label, testId }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm" data-testid={testId}>
      <thead>
        <tr>
          <Th>{label}</Th><Th right>Total specimens</Th>
          {useRate && <><Th right>Hemolysis-positive</Th><Th right>Observed rate (95% CI)</Th></>}
          <Th right>Average HI</Th><Th right>Median HI</Th><Th>Compared with hospital average</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.code} data-testid={`${testId}-row`}>
            <Td>{r.name}{r.name !== r.code && <span className="ml-1 text-xs text-slate-400">({r.code})</span>}</Td>
            <Td right>{num(r.specimens)}</Td>
            {useRate && <><Td right>{num(r.positive)}</Td>
              <Td right>{pct(r.rate)} <span className="text-xs text-slate-400">{r.rate_ci ? `(${pct(r.rate_ci[0])}–${pct(r.rate_ci[1])})` : ""}</span></Td></>}
            <Td right>{hi(r.mean_hi)}</Td><Td right>{hi(r.median_hi)}</Td><Td><Status s={r.status} /></Td>
          </tr>
        ))}
        {!rows.length && <tr><Td className="text-center text-slate-400">No data</Td></tr>}
      </tbody>
    </table>
  </div>
);

export const SimpleBar = ({ rows, useRate, avg, height = 260, testId }) => {
  const data = rows.filter((r) => !useRate || r.rate !== null).map((r) => ({ name: r.name, value: useRate ? +((r.rate ?? 0) * 100).toFixed(2) : +r.mean_hi.toFixed(2), n: r.specimens }));
  const unit = useRate ? "%" : "";
  return (
    <div style={{ height }} data-testid={testId}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="#F1F5F9" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} tickLine={false} axisLine={{ stroke: "#E2E8F0" }} interval={0}
            {...(data.length > 5 ? { angle: -25, textAnchor: "end", height: 70 } : {})} />
          <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} unit={unit} />
          <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={{ borderRadius: 6, border: "1px solid #E2E8F0", fontSize: 12 }}
            formatter={(v, _k, p) => [`${v}${unit} · ${p.payload.n.toLocaleString()} specimens`, useRate ? "Observed rate" : "Average HI"]} />
          <ReferenceLine y={avg} stroke="#E11D48" strokeDasharray="4 4" label={{ value: "Hospital average", position: "insideTopRight", fontSize: 10, fill: "#E11D48" }} />
          <Bar dataKey="value" fill="#334155" radius={[3, 3, 0, 0]} maxBarSize={48} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const Pick = ({ label, value, options, onChange, testId, allLabel = "All", className }) => (
  <div className={cn("min-w-[170px]", className)}>
    <div className="mb-1 text-xs font-medium text-slate-600">{label}</div>
    <Select value={value || "__all__"} onValueChange={(v) => onChange(v === "__all__" ? "" : v)}>
      <SelectTrigger className="h-9 bg-white" data-testid={testId}><SelectValue /></SelectTrigger>
      <SelectContent className="max-h-72 bg-white">
        {allLabel && <SelectItem value="__all__">{allLabel}</SelectItem>}
        {options.map((o) => <SelectItem key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
);
