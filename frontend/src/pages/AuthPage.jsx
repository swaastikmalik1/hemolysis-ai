import { Navigate } from "react-router-dom";
import { Show } from "@clerk/react";
import { LogoMark } from "@/components/Logo";

export default function AuthPage({ children }) {
  return (
    <>
      <Show when="signed-in"><Navigate to="/" replace /></Show>
      <div className="flex min-h-screen bg-slate-50">
        <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-slate-950 p-12 text-white lg:flex">
          <div className="flex items-center gap-3">
            <LogoMark size={36} />
            <span className="font-display text-lg font-semibold">HemoGuard <span className="text-rose-500">AI</span></span>
          </div>
          <div className="max-w-md">
            <div className="eyebrow mb-4 text-slate-500">Academic research prototype</div>
            <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight">
              AI-Based Hemolysis Detection and Blood Sample Quality Assessment
            </h1>
            <p className="mt-5 text-sm leading-relaxed text-slate-400">
              Explore model-estimated hemolysis risk, pre-analytical handling factors and explainable predictions — designed to study how AI-assisted review may help reduce avoidable specimen recollection.
            </p>
            <div className="mt-10 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 text-xs">
              {[["2", "trained models"], ["SHAP", "explanations"], ["PDF", "reports"]].map(([a, b]) => (
                <div key={b} className="bg-slate-950 p-4">
                  <div className="font-display text-xl font-semibold text-white">{a}</div>
                  <div className="mt-1 text-slate-500">{b}</div>
                </div>
              ))}
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-600">
            Not clinically validated. Outputs are statistical estimates and must not be used for diagnostic decisions.
          </p>
          <div className="pointer-events-none absolute -right-24 top-1/3 h-72 w-72 rounded-full border border-rose-500/20" />
          <div className="pointer-events-none absolute -right-10 top-[42%] h-40 w-40 rounded-full border border-rose-500/30" />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-12" data-testid="auth-page">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark size={32} />
            <span className="font-display text-lg font-semibold">HemoGuard <span className="text-rose-600">AI</span></span>
          </div>
          {children}
        </div>
      </div>
    </>
  );
}
