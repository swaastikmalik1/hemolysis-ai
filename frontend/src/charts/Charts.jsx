import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORY_COLORS, pct } from "@/lib/format";

const axis = { fontSize: 11, fill: "#64748B" };
const tooltipStyle = { contentStyle: { borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12, boxShadow: "0 4px 16px rgba(15,23,42,0.06)" } };

export const RiskDonut = ({ data, height = 240 }) => {
  const total = data.reduce((s, d) => s + d.count, 0);
  return (
    <div className="relative" style={{ height }} data-testid="risk-donut-chart">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="count" nameKey="category" innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="none">
            {data.map((d) => <Cell key={d.category} fill={CATEGORY_COLORS[d.category]} />)}
          </Pie>
          <Tooltip {...tooltipStyle} formatter={(v, n) => [`${v} (${total ? ((v / total) * 100).toFixed(1) : 0}%)`, n]} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
        <div className="font-display text-2xl font-semibold text-slate-900">{total}</div>
        <div className="text-[11px] text-slate-400">records</div>
      </div>
    </div>
  );
};

export const TrendChart = ({ data, height = 240 }) => (
  <div style={{ height }} data-testid="risk-trend-chart">
    <ResponsiveContainer>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="gCount" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0F172A" stopOpacity={0.12} />
            <stop offset="100%" stopColor="#0F172A" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#F1F5F9" vertical={false} />
        <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} />
        <YAxis yAxisId="l" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis yAxisId="r" orientation="right" tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => pct(v, 0)} />
        <Tooltip {...tooltipStyle} formatter={(v, n) => (n === "Avg. probability" ? pct(v, 2) : v)} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Area yAxisId="l" type="monotone" dataKey="count" name="Predictions" stroke="#0F172A" strokeWidth={1.8} fill="url(#gCount)" />
        <Area yAxisId="l" type="monotone" dataKey="high" name="High risk" stroke="#E11D48" strokeWidth={1.6} fill="none" />
        <Area yAxisId="r" type="monotone" dataKey="avg_probability" name="Avg. probability" stroke="#0284C7" strokeDasharray="4 3" strokeWidth={1.4} fill="none" />
      </AreaChart>
    </ResponsiveContainer>
  </div>
);

export const StackedCategoryBar = ({ data, height = 240, testId, layout = "horizontal" }) => {
  const vertical = layout === "vertical";
  return (
    <div style={{ height }} data-testid={testId}>
      <ResponsiveContainer>
        <BarChart data={data} layout={vertical ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, left: vertical ? 8 : -16, bottom: 0 }}>
          <CartesianGrid stroke="#F1F5F9" vertical={vertical} horizontal={!vertical} />
          {vertical ? (
            <>
              <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="category" tick={axis} tickLine={false} axisLine={false} width={110} />
            </>
          ) : (
            <>
              <XAxis dataKey="category" tick={axis} tickLine={false} axisLine={false} />
              <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
            </>
          )}
          <Tooltip {...tooltipStyle} cursor={{ fill: "#F8FAFC" }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="low" name="Low" stackId="a" fill={CATEGORY_COLORS.Low} />
          <Bar dataKey="moderate" name="Moderate" stackId="a" fill={CATEGORY_COLORS.Moderate} />
          <Bar dataKey="high" name="High" stackId="a" fill={CATEGORY_COLORS.High} radius={vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const ValueBar = ({ data, dataKey, nameKey = "category", height = 240, color = "#0F172A", format = (v) => v, testId, name }) => (
  <div style={{ height }} data-testid={testId}>
    <ResponsiveContainer>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke="#F1F5F9" horizontal={false} />
        <XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={format} />
        <YAxis type="category" dataKey={nameKey} tick={axis} tickLine={false} axisLine={false} width={150} />
        <Tooltip {...tooltipStyle} cursor={{ fill: "#F8FAFC" }} formatter={(v) => [format(v), name || dataKey]} />
        <Bar dataKey={dataKey} name={name} fill={color} radius={[0, 4, 4, 0]} barSize={14} />
      </BarChart>
    </ResponsiveContainer>
  </div>
);
