export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect x="1" y="1" width="46" height="46" rx="12" fill="#FFFFFF" />
      <path d="M24 9.5a14.5 14.5 0 1 0 10.25 4.25" fill="none" stroke="#084461" strokeWidth="5" strokeLinecap="round" />
      <path d="M24 6v13" stroke="#084461" strokeWidth="5" strokeLinecap="round" />
      <path d="M30.5 7.5c5.5 1.2 8.8 4.6 9.6 9.8-5.2-.4-8.6-3.6-9.6-9.8Z" fill="#80BF42" />
    </svg>
  );
}

export function Logo({ compact = false, light = true }: { compact?: boolean; light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <span className={`text-[19px] font-bold leading-none tracking-tight ${light ? "text-white" : "text-petroleo"}`}>
          Optima Dual Solutions<sup className="ml-0.5 text-[9px] font-normal">®</sup>
        </span>
      )}
    </div>
  );
}
