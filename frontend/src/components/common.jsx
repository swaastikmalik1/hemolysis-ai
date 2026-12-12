import { AlertTriangle, Info, Loader2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CATEGORY_STYLES } from "@/lib/format";
import { cn } from "@/lib/utils";

export const PageHeader = ({ eyebrow, title, description, actions }) => (
  <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between fade-up">
    <div className="max-w-3xl">
      {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
      <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl" data-testid="page-title">{title}</h1>
      {description && <p className="mt-3 text-sm leading-relaxed text-slate-500 sm:text-base">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const Panel = ({ title, subtitle, action, children, className, testId, bodyClass }) => (
  <section className={cn("panel fade-up", className)} data-testid={testId}>
    {(title || action) && (
      <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
        <div>
          <h3 className="font-display text-[15px] font-medium text-slate-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </header>
    )}
    <div className={cn("p-6", bodyClass)}>{children}</div>
  </section>
);

export const StatCard = ({ label, value, hint, icon: Icon, accent = false, testId }) => (
  <div className="panel fade-up p-5 transition-colors duration-200 hover:border-slate-300" data-testid={testId}>
    <div className="flex items-center justify-between">
      <span className="eyebrow">{label}</span>
      {Icon && (
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", accent ? "bg-rose-50 text-rose-600" : "bg-slate-50 text-slate-500")}>
          <Icon className="h-4 w-4" />
        </span>
      )}
    </div>
    <div className="mt-4 font-display text-3xl font-semibold tracking-tight text-slate-900" data-testid={testId ? `${testId}-value` : undefined}>{value}</div>
    {hint && <div className="mt-1.5 text-xs text-slate-500">{hint}</div>}
  </div>
);

export const EmptyState = ({ icon: Icon = Info, title, description, action, testId = "empty-state" }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center" data-testid={testId}>
    <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
      <Icon className="h-5 w-5" />
    </span>
    <div className="font-display text-base font-medium text-slate-800">{title}</div>
    {description && <p className="mt-1.5 max-w-md text-sm text-slate-500">{description}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const Loading = ({ label = "Loading…" }) => (
  <div className="flex items-center gap-2 py-10 text-sm text-slate-500" data-testid="loading-indicator">
    <Loader2 className="h-4 w-4 animate-spin" /> {label}
  </div>
);

export const ErrorState = ({ message, onRetry }) => (
  <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" data-testid="error-state">
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
    <div className="flex-1">{message}</div>
    {onRetry && <button onClick={onRetry} className="text-xs font-medium underline">Retry</button>}
  </div>
);

export const RiskBadge = ({ category, testId }) => {
  const s = CATEGORY_STYLES[category] || CATEGORY_STYLES.Low;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", s.bg, s.text, s.border)} data-testid={testId}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.solid }} />
      {category}
    </span>
  );
};

export const Tag = ({ children, tone = "slate", className, testId }) => {
  const tones = {
    slate: "bg-slate-100 text-slate-600 border-slate-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    blue: "bg-sky-50 text-sky-700 border-sky-200",
    rose: "bg-rose-50 text-rose-700 border-rose-200",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  return <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium", tones[tone], className)} data-testid={testId}>{children}</span>;
};

export const InfoTip = ({ text }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button type="button" className="inline-flex text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:text-slate-700" aria-label="More information">
        <Info className="h-3.5 w-3.5" />
      </button>
    </TooltipTrigger>
    <TooltipContent className="max-w-xs bg-slate-900 text-xs leading-relaxed text-white">{text}</TooltipContent>
  </Tooltip>
);

export const Notice = ({ children, tone = "slate", icon: Icon = Info, testId }) => {
  const tones = { slate: "bg-slate-50 border-slate-200 text-slate-600", amber: "bg-amber-50 border-amber-200 text-amber-800", rose: "bg-rose-50 border-rose-200 text-rose-800" };
  return (
    <div className={cn("flex gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed", tones[tone])} data-testid={testId}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
};
