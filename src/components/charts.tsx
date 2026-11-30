"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from "recharts";
import { fmtMoney, fmtMoneyCompact } from "@/lib/format";

/** Paleta categórica validada (CVD ΔE ≥ 20). El verde tiene bajo contraste → siempre con leyenda + tooltip. */
export const SERIES = ["#0B6E99", "#80BF42", "#9B5BB5"];
const LIGHT_COLOR: Record<string, string> = { VERDE: "#80BF42", AMARILLO: "#F2B33D", ROJO: "#E5484D", GRIS: "#CBD5E1" };
const axis = { fontSize: 11, fill: "#64748b" };
const tooltipStyle = { borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 8px 24px rgba(7,53,78,.12)", fontSize: 12 };

export function ComplianceBars({ data, height = 320 }: { data: { name: string; pct: number | null; light: string }[]; height?: number }) {
  const rows = data.map((d) => ({ ...d, value: d.pct == null ? 0 : Math.round(d.pct) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 36, top: 4, bottom: 4 }} barCategoryGap={4}>
        <CartesianGrid horizontal={false} stroke="#eef2f6" />
        <XAxis type="number" domain={[0, 100]} tick={axis} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={axis} width={150} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "rgba(8,68,97,.05)" }} contentStyle={tooltipStyle} formatter={(v: number) => [`${v}%`, "Cumplimiento"]} />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={16}>
          {rows.map((r, i) => (
            <Cell key={i} fill={LIGHT_COLOR[r.light] ?? "#0B6E99"} />
          ))}
          <LabelList dataKey="value" position="right" formatter={(v: number) => `${v}%`} style={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ModuleBars({ data }: { data: { name: string; pct: number | null; light: string }[] }) {
  return <ComplianceBars data={data} height={150} />;
}

export function SalesChart({ data, year }: { data: { label: string; actual: number; anterior: number }[]; year: number }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
        <YAxis tick={axis} tickFormatter={fmtMoneyCompact} axisLine={false} tickLine={false} width={64} />
        <Tooltip cursor={{ fill: "rgba(8,68,97,.05)" }} contentStyle={tooltipStyle} formatter={(v: number, n) => [fmtMoney(v), n]} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar name={`${year - 1}`} dataKey="anterior" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar name={`${year}`} dataKey="actual" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BalanceTrend({ data }: { data: { label: string; cxc: number; cxp: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
        <YAxis tick={axis} tickFormatter={fmtMoneyCompact} axisLine={false} tickLine={false} width={64} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number, n) => [fmtMoney(v), n]} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Line name="Cuentas por cobrar" dataKey="cxc" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "#fff" }} animationDuration={500} />
        <Line name="Cuentas por pagar" dataKey="cxp" stroke={SERIES[2]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "#fff" }} animationDuration={500} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function CompanyCompare({ data }: { data: { name: string; ventas: number; cxc: number; cxp: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(260, data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }} barGap={2} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke="#eef2f6" />
        <XAxis type="number" tick={axis} tickFormatter={fmtMoneyCompact} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={axis} width={150} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "rgba(8,68,97,.05)" }} contentStyle={tooltipStyle} formatter={(v: number, n) => [fmtMoney(v), n]} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar name="Ventas acumuladas" dataKey="ventas" fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={9} />
        <Bar name="Cuentas por cobrar" dataKey="cxc" fill={SERIES[1]} radius={[0, 4, 4, 0]} maxBarSize={9} />
        <Bar name="Cuentas por pagar" dataKey="cxp" fill={SERIES[2]} radius={[0, 4, 4, 0]} maxBarSize={9} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SimpleMonthlyBars({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
        <YAxis tick={axis} tickFormatter={fmtMoneyCompact} axisLine={false} tickLine={false} width={64} />
        <Tooltip cursor={{ fill: "rgba(8,68,97,.05)" }} contentStyle={tooltipStyle} formatter={(v: number) => [fmtMoney(v), label]} />
        <Bar name={label} dataKey="value" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}
