/**
 * Identidad Optima Dual Solutions: anillo azul abierto con trazo verde (botón de encendido).
 * El símbolo se redibuja en SVG para verse nítido sobre fondos oscuros; el logotipo completo
 * (con lema) está en /public/brand/optima-logo.jpg y se usa en el inicio de sesión y en reportes.
 */
export const BRAND_BLUE = "#1F4E79";
export const BRAND_GREEN = "#80BF42";

export function LogoSymbol({ size = 36, className, tile = true }: { size?: number; className?: string; tile?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      {tile && <rect x="0" y="0" width="100" height="100" rx="24" fill="#FFFFFF" />}
      {/* anillo abierto en la parte superior izquierda */}
      <path d="M 61.6 22.1 A 34 34 0 1 1 35.6 23.2" fill="none" stroke={BRAND_BLUE} strokeWidth="14" strokeLinecap="round" />
      {/* trazo verde diagonal */}
      <path d="M 35 12 L 49 41" fill="none" stroke={BRAND_GREEN} strokeWidth="12" strokeLinecap="round" />
    </svg>
  );
}

/** Compatibilidad con el nombre anterior */
export const LogoMark = LogoSymbol;

export function Logo({ compact = false, light = true }: { compact?: boolean; light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoSymbol size={38} />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={`font-serif text-[20px] font-bold tracking-wide ${light ? "text-white" : "text-[#111]"}`}>OPTIMA</span>
          <span className={`mt-0.5 font-serif text-[11.5px] font-bold italic tracking-wide ${light ? "text-[#cfe3f2]" : "text-[#1F4E79]"}`}>DUAL SOLUTIONS</span>
        </span>
      )}
    </div>
  );
}

/** Logotipo oficial completo (imagen) para fondos claros */
export function LogoFull({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/optima-logo.jpg" alt="Optima Dual Solutions – Innovation strategies to improve the business" className={className} />;
}
