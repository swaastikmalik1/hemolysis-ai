import { useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Show, UserButton, useAuth } from "@clerk/react";
import {
  BarChart3, Cpu, Database, Droplets, FileSpreadsheet, FileText, GraduationCap, History, LayoutDashboard,
  Menu, PanelLeftClose, PanelLeftOpen, Search, ShieldCheck, SlidersHorizontal, Sparkles,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "@/components/Logo";
import { api, setTokenGetter } from "@/lib/api";
import { cn } from "@/lib/utils";

export const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, id: "overview" },
  { to: "/predict", label: "Hemolysis Prediction", icon: Droplets, id: "prediction" },
  { to: "/quality", label: "Sample Quality Assessment", icon: ShieldCheck, id: "quality" },
  { to: "/batch", label: "Batch Analysis", icon: FileSpreadsheet, id: "batch" },
  { to: "/analytics", label: "Analytics", icon: BarChart3, id: "analytics" },
  { to: "/xai", label: "Explainable AI", icon: Sparkles, id: "xai" },
  { to: "/dataset", label: "Dataset Explorer", icon: Database, id: "dataset" },
  { to: "/history", label: "Prediction History", icon: History, id: "history" },
  { to: "/reports", label: "Reports", icon: FileText, id: "reports" },
  { to: "/model", label: "Model Information", icon: Cpu, id: "model-info" },
  { to: "/settings", label: "Settings", icon: SlidersHorizontal, id: "settings" },
  { to: "/about", label: "About Project", icon: GraduationCap, id: "about" },
];

const NavItems = ({ collapsed, onNavigate }) => (
  <nav className="flex flex-col gap-0.5">
    {NAV.map(({ to, label, icon: Icon, id }) => (
      <NavLink
        key={to}
        to={to}
        end={to === "/"}
        onClick={onNavigate}
        title={collapsed ? label : undefined}
        data-testid={`sidebar-nav-${id}`}
        className={({ isActive }) =>
          cn(
            "group flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-200",
            isActive ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            collapsed && "justify-center px-0"
          )
        }
      >
        <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.8} />
        {!collapsed && <span className="truncate">{label}</span>}
      </NavLink>
    ))}
  </nav>
);

const Clock = () => {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="hidden font-mono text-[11.5px] text-slate-500 xl:inline" data-testid="topbar-datetime">
      {now.toLocaleString(undefined, { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
    </span>
  );
};

const StatusPill = () => {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    api.get("/models/status").then((r) => setStatus(r.data)).catch(() => setStatus(false));
  }, []);
  const ready = status && Object.values(status).every((m) => m.status === "ready");
  const label = status === null ? "Checking models" : ready ? "Models online" : "Model issue";
  return (
    <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11.5px] text-slate-600 md:flex" data-testid="model-status-pill"
      title={status ? Object.entries(status).map(([k, v]) => `${k}: ${v.status} (${v.variant || "n/a"})`).join("\n") : ""}>
      <span className={cn("h-1.5 w-1.5 rounded-full pulse-dot", ready ? "bg-emerald-500" : status === null ? "bg-slate-400" : "bg-rose-500")} />
      {label}
    </div>
  );
};

const Topbar = ({ onMenu }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const current = NAV.find((n) => (n.to === "/" ? pathname === "/" : pathname.startsWith(n.to)));
  const submit = (e) => {
    e.preventDefault();
    if (q.trim()) navigate(`/history?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-8">
      <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={onMenu} aria-label="Open navigation" data-testid="mobile-menu-btn">
        <Menu className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] text-slate-400">
          <span className="hidden sm:inline">HemoGuard AI / </span>
          <span className="font-medium text-slate-800" data-testid="topbar-current-module">{current?.label || "HemoGuard AI"}</span>
        </div>
      </div>
      <form onSubmit={submit} className="relative hidden md:block">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search prediction ID…"
          className="h-9 w-56 rounded-full border border-slate-200 bg-slate-50 pl-9 pr-3 text-[13px] outline-none transition-colors focus:border-slate-300 focus:bg-white lg:w-64"
          data-testid="global-search-input"
        />
      </form>
      <StatusPill />
      <Clock />
      <span className="hidden rounded-md bg-slate-100 px-2 py-1 text-[10.5px] font-medium text-slate-500 lg:inline" data-testid="academic-badge">Academic prototype</span>
      <div data-testid="user-menu"><UserButton /></div>
    </header>
  );
};

const AuthBridge = () => {
  const { getToken } = useAuth();
  setTokenGetter(() => getToken());
  return null;
};

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  return (
    <>
      <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
      <Show when="signed-in">
        <AuthBridge />
        <div className="flex min-h-screen bg-slate-50/60">
          <aside className={cn("sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200/80 bg-white transition-[width] duration-300 lg:flex", collapsed ? "w-20" : "w-64")} data-testid="sidebar">
            <div className={cn("flex h-16 items-center border-b border-slate-100", collapsed ? "justify-center" : "px-5")}>
              <Logo collapsed={collapsed} />
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-5">
              <NavItems collapsed={collapsed} />
            </div>
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="m-3 flex items-center justify-center gap-2 rounded-lg py-2 text-xs text-slate-500 hover:bg-slate-100"
              data-testid="sidebar-collapse-btn"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <><PanelLeftClose className="h-4 w-4" /> Collapse</>}
            </button>
          </aside>
          <Sheet open={mobile} onOpenChange={setMobile}>
            <SheetContent side="left" className="w-72 bg-white p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex h-16 items-center border-b border-slate-100 px-5"><Logo /></div>
              <div className="px-3 py-5"><NavItems onNavigate={() => setMobile(false)} /></div>
            </SheetContent>
          </Sheet>
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar onMenu={() => setMobile(true)} />
            <div className="border-b border-slate-200/70 bg-slate-100/70 px-4 py-2 text-[11.5px] text-slate-500 sm:px-8" data-testid="disclaimer-banner">
              Academic research prototype — model outputs are estimates, not diagnoses. Not clinically validated. Use synthetic or de-identified data only.
            </div>
            <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-8 sm:px-8 lg:py-10">
              <Outlet />
            </main>
          </div>
        </div>
      </Show>
    </>
  );
}
