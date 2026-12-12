import { CATEGORY_STYLES } from "@/lib/format";

const polar = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
const arc = (cx, cy, r, from, to) => {
  const a0 = Math.PI + from * Math.PI;
  const a1 = Math.PI + to * Math.PI;
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${x1} ${y1}`;
};

export const RiskGauge = ({ probability, threshold, moderate, category }) => {
  const p = Math.max(0, Math.min(1, probability));
  const color = CATEGORY_STYLES[category]?.solid || "#0F172A";
  const [nx, ny] = polar(120, 120, 84, Math.PI + p * Math.PI);
  const [tx0, ty0] = polar(120, 120, 70, Math.PI + threshold * Math.PI);
  const [tx1, ty1] = polar(120, 120, 104, Math.PI + threshold * Math.PI);
  return (
    <div className="relative mx-auto w-full max-w-[280px]" data-testid="risk-gauge-container">
      <svg viewBox="0 0 240 140" className="w-full" role="img" aria-label={`Predicted probability ${(p * 100).toFixed(1)} percent`}>
        <path d={arc(120, 120, 88, 0, moderate)} stroke="#D1FAE5" strokeWidth="14" fill="none" />
        <path d={arc(120, 120, 88, moderate, threshold)} stroke="#FEF3C7" strokeWidth="14" fill="none" />
        <path d={arc(120, 120, 88, threshold, 1)} stroke="#FFE4E6" strokeWidth="14" fill="none" />
        <path d={arc(120, 120, 88, 0, Math.max(p, 0.001))} stroke={color} strokeWidth="14" fill="none" strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.6s ease" }} />
        <line x1={tx0} y1={ty0} x2={tx1} y2={ty1} stroke="#0F172A" strokeWidth="1.5" strokeDasharray="2 2" />
        <circle cx={nx} cy={ny} r="5" fill="#fff" stroke={color} strokeWidth="3" />
        <text x="22" y="136" fontSize="9" fill="#94A3B8">0%</text>
        <text x="204" y="136" fontSize="9" fill="#94A3B8">100%</text>
      </svg>
      <div className="absolute inset-x-0 top-[46%] text-center">
        <div className="font-display text-4xl font-semibold tracking-tight text-slate-900" data-testid="result-probability">{(p * 100).toFixed(1)}%</div>
        <div className="mt-0.5 text-[11px] text-slate-400">predicted probability</div>
      </div>
    </div>
  );
};
