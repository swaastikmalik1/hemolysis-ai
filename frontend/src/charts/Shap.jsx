import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { fmtValue } from "@/lib/format";

const axis = { fontSize: 11, fill: "#64748B" };
const POS = "#E11D48";
const NEG = "#0284C7";
const SENS = "#CBD5E1";

const fmt = (v) => (v >= 0 ? "+" : "") + v.toFixed(4);

export const ShapWaterfall = ({ explanation, probability, limit = 9 }) => {
  const items = explanation.contributions.slice(0, limit);
  const rest = explanation.contributions.slice(limit).reduce((s, c) => s + c.contribution, 0);
  const steps = [...items.map((c) => ({ ...c, name: `${c.label} = ${fmtValue(c.feature, c.value)}` }))];
  if (explanation.contributions.length > limit) steps.push({ name: `${explanation.contributions.length - limit} other features`, contribution: rest });
  let run = explanation.base_value;
  const data = [{ name: "Baseline E[f(x)]", range: [0, run], total: true, value: run }];
  for (const s of steps) {
    const start = run;
    run += s.contribution;
    data.push({ name: s.name, range: [Math.min(start, run), Math.max(start, run)], contribution: s.contribution, sensitive: s.sensitive });
  }
  data.push({ name: "Model output f(x)", range: [0, run], total: true, value: run });
  return (
    <div style={{ height: 40 + data.length * 30 }} data-testid="shap-waterfall-chart">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
          <CartesianGrid stroke="#F1F5F9" horizontal={false} />
          <XAxis type="number" tick={axis} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickFormatter={(v) => v.toFixed(2)} />
          <YAxis type="category" dataKey="name" tick={{ ...axis, fontSize: 10.5 }} tickLine={false} axisLine={false} width={210} />
          <Tooltip
            cursor={{ fill: "#F8FAFC" }}
            contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12 }}
            formatter={(_, __, p) => (p.payload.total ? [p.payload.value.toFixed(4), "Value"] : [fmt(p.payload.contribution), p.payload.sensitive ? "Contribution (sensitive attribute)" : "Contribution"])}
          />
          <Bar dataKey="range" barSize={16} radius={3}>
            {data.map((d, i) => <Cell key={i} fill={d.total ? "#0F172A" : d.sensitive ? SENS : d.contribution > 0 ? POS : NEG} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {probability !== undefined && (
        <p className="sr-only">Final model output {run.toFixed(4)} versus predicted probability {probability.toFixed(4)}</p>
      )}
    </div>
  );
};

export const ShapBar = ({ contributions, testId = "shap-bar-chart" }) => {
  const data = contributions.map((c) => ({ ...c, name: c.label }));
  return (
    <div style={{ height: 40 + data.length * 28 }} data-testid={testId}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
          <CartesianGrid stroke="#F1F5F9" horizontal={false} />
          <XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => v.toFixed(2)} />
          <YAxis type="category" dataKey="name" tick={axis} tickLine={false} axisLine={false} width={160} />
          <ReferenceLine x={0} stroke="#94A3B8" />
          <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12 }} formatter={(v) => [fmt(v), "SHAP contribution"]} />
          <Bar dataKey="contribution" barSize={14} radius={3}>
            {data.map((d, i) => <Cell key={i} fill={d.sensitive ? SENS : d.contribution > 0 ? POS : NEG} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const ImportanceBar = ({ importance }) => {
  const data = importance.map((d) => ({ ...d, name: d.label }));
  return (
    <div style={{ height: 40 + data.length * 28 }} data-testid="shap-global-importance-chart">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
          <CartesianGrid stroke="#F1F5F9" horizontal={false} />
          <XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => v.toFixed(3)} />
          <YAxis type="category" dataKey="name" tick={axis} tickLine={false} axisLine={false} width={160} />
          <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12 }} formatter={(v) => [v.toFixed(4), "Mean |SHAP|"]} />
          <Bar dataKey="mean_abs_shap" barSize={14} radius={[0, 4, 4, 0]}>
            {data.map((d, i) => <Cell key={i} fill={d.sensitive ? SENS : "#0F172A"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

const lerpColor = (t) => {
  const a = [2, 132, 199];
  const b = [225, 29, 72];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c.join(",")})`;
};

export const ShapSummary = ({ summary, order }) => {
  const feats = order.map((o) => summary.find((s) => s.feature === o.feature)).filter(Boolean);
  const points = [];
  feats.forEach((f, idx) => {
    f.points.forEach((p, j) => {
      const jitter = ((j * 7919) % 100) / 100 - 0.5;
      points.push({ x: p.shap, y: feats.length - idx + jitter * 0.5, value: p.value, norm: p.norm, label: f.label, sensitive: f.feature === "PATIENT_SEX" || f.feature === "PATIENT_RACE" });
    });
  });
  const ticks = feats.map((_, i) => feats.length - i);
  return (
    <div style={{ height: 60 + feats.length * 34 }} data-testid="shap-summary-plot">
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
          <CartesianGrid stroke="#F1F5F9" />
          <XAxis type="number" dataKey="x" tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => v.toFixed(2)} name="SHAP" />
          <YAxis type="number" dataKey="y" ticks={ticks} domain={[0.4, feats.length + 0.6]} tick={axis} tickLine={false} axisLine={false} width={160}
            tickFormatter={(v) => feats[feats.length - v]?.label || ""} />
          <ZAxis range={[18, 18]} />
          <ReferenceLine x={0} stroke="#94A3B8" />
          <Tooltip cursor={false} contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12 }}
            formatter={(v, n, p) => (n === "SHAP" ? [fmt(p.payload.x), `${p.payload.label} = ${p.payload.value}`] : [null, null])} />
          <Scatter data={points} isAnimationActive={false}>
            {points.map((p, i) => <Cell key={i} fill={p.sensitive ? SENS : p.norm === null || p.norm === undefined ? "#475569" : lerpColor(p.norm)} fillOpacity={0.7} />)}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
};
