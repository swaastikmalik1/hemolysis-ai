import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { fontSize: 11, fill: "#64748B" };
const FLAG_COLORS = { "Training Priority": "#E11D48", "Further Review": "#D97706", "Normal Observation": "#0F172A", "Insufficient Data": "#CBD5E1" };

const Tip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <div className="font-medium text-slate-900">{r.category}</div>
      <div className="mt-1 text-slate-600">Hemolysis rate: <b>{(r.rate * 100).toFixed(1)}%</b></div>
      <div className="text-slate-600">{r.hemolysed} of {r.total} specimens</div>
      <div className="text-slate-500">95% CI {(r.ci_low * 100).toFixed(1)}–{(r.ci_high * 100).toFixed(1)}%</div>
      {r.redraw !== undefined && <div className="text-slate-500">Met redraw criteria: {r.redraw}</div>}
      <div className="mt-1 text-slate-400">{r.flag}</div>
    </div>
  );
};

export const RateBar = ({ rows, labRate, vertical = false, height = 300, testId }) => {
  const data = rows.map((r) => ({ ...r, ratePct: +(r.rate * 100).toFixed(2) }));
  return (
    <div style={{ height }} data-testid={testId}>
      <ResponsiveContainer>
        {vertical ? (
          <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#F1F5F9" vertical={false} />
            <XAxis dataKey="category" tick={axis} tickLine={false} axisLine={false} interval={0} />
            <YAxis tick={axis} tickLine={false} axisLine={false} unit="%" />
            <Tooltip content={<Tip />} cursor={{ fill: "#F8FAFC" }} />
            <ReferenceLine y={labRate * 100} stroke="#E11D48" strokeDasharray="4 4" />
            <Bar dataKey="ratePct" radius={[4, 4, 0, 0]} maxBarSize={22}>
              {data.map((r) => <Cell key={r.category} fill={FLAG_COLORS[r.flag]} />)}
            </Bar>
          </BarChart>
        ) : (
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid stroke="#F1F5F9" horizontal={false} />
            <XAxis type="number" tick={axis} tickLine={false} axisLine={false} unit="%" />
            <YAxis type="category" dataKey="category" tick={axis} tickLine={false} axisLine={false} width={170} interval={0} />
            <Tooltip content={<Tip />} cursor={{ fill: "#F8FAFC" }} />
            <ReferenceLine x={labRate * 100} stroke="#E11D48" strokeDasharray="4 4" />
            <Bar dataKey="ratePct" radius={[0, 4, 4, 0]} barSize={12}>
              {data.map((r) => <Cell key={r.category} fill={FLAG_COLORS[r.flag]} />)}
            </Bar>
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
};

export const CostBar = ({ rows, height = 220, testId }) => (
  <div style={{ height }} data-testid={testId}>
    <ResponsiveContainer>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke="#F1F5F9" horizontal={false} />
        <XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
        <YAxis type="category" dataKey="category" tick={axis} tickLine={false} axisLine={false} width={110} />
        <Tooltip formatter={(v, _n, p) => [`$${Number(v).toLocaleString()} · ${p.payload.events} events`, "Estimated cost"]}
          contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} cursor={{ fill: "#F8FAFC" }} />
        <Bar dataKey="cost" fill="#0F172A" radius={[0, 4, 4, 0]} barSize={14} />
      </BarChart>
    </ResponsiveContainer>
  </div>
);

export { FLAG_COLORS };
