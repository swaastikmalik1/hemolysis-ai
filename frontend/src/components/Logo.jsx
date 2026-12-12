export const LogoMark = ({ size = 32, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <rect x="1" y="1" width="38" height="38" rx="11" fill="#0F172A" />
    <circle cx="20" cy="21" r="11" stroke="#334155" strokeWidth="1.5" />
    <path d="M20 9.5c0 0-7 7.6-7 12.4a7 7 0 0 0 14 0C27 17.1 20 9.5 20 9.5Z" fill="#E11D48" />
    <path d="M16.8 22.4a3.4 3.4 0 0 0 3.2 3.3" stroke="#FFF1F2" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="31" cy="11" r="2" fill="#F8FAFC" />
  </svg>
);

export const Logo = ({ collapsed = false }) => (
  <div className="flex items-center gap-3" data-testid="app-logo">
    <LogoMark />
    {!collapsed && (
      <div className="leading-tight">
        <div className="font-display text-[17px] font-semibold tracking-tight text-slate-900">
          HemoGuard <span className="text-rose-600">AI</span>
        </div>
        <div className="text-[10.5px] text-slate-400">Sample quality intelligence</div>
      </div>
    )}
  </div>
);
