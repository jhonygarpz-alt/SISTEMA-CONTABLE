"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { COMPANY_COOKIE } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function CompanySelect({ companies, value, allowAll = false, className }: { companies: { id: string; name: string; number: number }[]; value: string; allowAll?: boolean; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <select
      aria-label="Empresa"
      className={cn("input w-full min-w-[240px] max-w-md border-slate-300 py-2.5 text-[15px] font-semibold text-marino shadow-sm sm:w-auto", className)}
      value={value}
      onChange={(e) => {
        const v = e.target.value;
        document.cookie = `${COMPANY_COOKIE}=${v}; path=/; max-age=${60 * 60 * 24 * 180}; samesite=lax`;
        const params = new URLSearchParams(sp.toString());
        params.set("empresa", v);
        router.push(`${pathname}?${params.toString()}`);
      }}
    >
      {allowAll && <option value="todas">Todas las empresas (consolidado)</option>}
      {companies.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
