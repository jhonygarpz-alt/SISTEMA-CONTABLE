import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ReportData } from "./reports";
import { fmtMoney } from "../format";

const PETROLEO = "#084461";
const MARINO = "#07354E";
const VERDE = "#80BF42";
const NUBE = "#EDF2F6";

let logoCache: Buffer | null | undefined;
/** Logotipo oficial (public/brand/optima-logo.jpg) */
function brandLogo(): Buffer | null {
  if (logoCache !== undefined) return logoCache;
  try {
    logoCache = readFileSync(path.join(process.cwd(), "public", "brand", "optima-logo.jpg"));
  } catch {
    logoCache = null;
  }
  return logoCache;
}

const cell = (v: string | number | null, money?: boolean) => (v == null ? "—" : money && typeof v === "number" ? fmtMoney(v) : String(v));

function drawLogo(doc: PDFKit.PDFDocument, x: number, y: number, s = 30) {
  doc.save();
  doc.roundedRect(x, y, s, s, 7).fill("#FFFFFF");
  const cx = x + s / 2;
  const cy = y + s / 2 + 1;
  doc.lineWidth(3).strokeColor(PETROLEO).lineCap("round");
  doc.path(`M ${cx} ${y + s * 0.2} A ${s * 0.3} ${s * 0.3} 0 1 0 ${cx + s * 0.21} ${cy - s * 0.2}`).stroke();
  doc.moveTo(cx, y + s * 0.13).lineTo(cx, y + s * 0.4).stroke();
  doc.circle(x + s * 0.74, y + s * 0.24, s * 0.09).fill(VERDE);
  doc.restore();
}

export async function renderPdf(r: ReportData, user: string, opts: { companyLogo?: { data: Buffer; mime: string } | null } = {}): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: "LETTER", layout: "landscape", margin: 36, bufferPages: true, info: { Title: r.title, Author: "Optima Dual Solutions" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    const W = doc.page.width;
    const M = 36;

    const logo = brandLogo();
    const header = () => {
      doc.rect(0, 0, W, 64).fill("#FFFFFF");
      if (logo) doc.image(logo, M, 10, { height: 44 });
      else {
        drawLogo(doc, M, 16, 30);
        doc.fillColor(MARINO).font("Helvetica-Bold").fontSize(14).text("Optima Dual Solutions", M + 40, 22);
      }
      doc.font("Helvetica-Bold").fontSize(9).fillColor(PETROLEO).text("Sistema Contable, Fiscal y Legal", M, 20, { width: W - 2 * M, align: "right" });
      doc.font("Helvetica").fontSize(8).fillColor("#64748b").text(`Generado ${new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · ${user}`, M, 34, { width: W - 2 * M, align: "right" });
      doc.rect(0, 64, W, 3).fill(VERDE);
      doc.rect(0, 67, W, 1.5).fill(PETROLEO);
      doc.y = 84;
    };
    header();
    doc.on("pageAdded", header);

    if (opts.companyLogo && /png|jpe?g/.test(opts.companyLogo.mime)) {
      try {
        doc.image(opts.companyLogo.data, W - M - 120, 78, { fit: [120, 40], align: "right" });
      } catch {
        /* imagen no compatible: se omite */
      }
    }
    doc.fillColor(MARINO).font("Helvetica-Bold").fontSize(18).text(r.title, M, doc.y, { width: W - 2 * M - 130 });
    doc.font("Helvetica").fontSize(10).fillColor("#64748b").text(r.subtitle);
    doc.moveDown(0.6);

    if (r.kpis?.length) {
      const per = Math.min(r.kpis.length, 5);
      const bw = (W - 2 * M - (per - 1) * 8) / per;
      let i = 0;
      while (i < r.kpis.length) {
        const y = doc.y;
        for (let j = 0; j < per && i < r.kpis.length; j++, i++) {
          const x = M + j * (bw + 8);
          doc.roundedRect(x, y, bw, 42, 6).fill(NUBE);
          doc.rect(x, y, 3, 42).fill(VERDE);
          doc.fillColor("#64748b").font("Helvetica").fontSize(8).text(r.kpis[i].label, x + 10, y + 7, { width: bw - 14 });
          doc.fillColor(MARINO).font("Helvetica-Bold").fontSize(13).text(r.kpis[i].value, x + 10, y + 20, { width: bw - 14 });
        }
        doc.y = y + 50;
      }
      doc.moveDown(0.3);
    }

    for (const s of r.sections) {
      if (doc.y > doc.page.height - 120) doc.addPage();
      doc.fillColor(PETROLEO).font("Helvetica-Bold").fontSize(11.5).text(s.title, M, doc.y);
      doc.moveDown(0.3);
      const total = W - 2 * M;
      const fixed = s.columns.reduce((a, c) => a + (c.width ?? 0), 0);
      const flex = s.columns.filter((c) => !c.width).length;
      const widths = s.columns.map((c) => c.width ?? Math.max(50, (total - fixed) / Math.max(flex, 1)));
      const scale = total / widths.reduce((a, b) => a + b, 0);
      const ws = widths.map((w) => w * scale);
      const drawHead = () => {
        const y = doc.y;
        doc.rect(M, y, total, 18).fill(MARINO);
        let x = M;
        s.columns.forEach((c, i) => {
          doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.5).text(c.label.toUpperCase(), x + 4, y + 5, { width: ws[i] - 8, align: c.align ?? "left", lineBreak: false, ellipsis: true });
          x += ws[i];
        });
        doc.y = y + 18;
      };
      drawHead();
      if (!s.rows.length) {
        doc.fillColor("#94a3b8").font("Helvetica-Oblique").fontSize(9).text("Sin información para los filtros seleccionados.", M + 4, doc.y + 6);
        doc.moveDown(1);
      }
      s.rows.forEach((row, ri) => {
        doc.font("Helvetica").fontSize(8);
        const h = Math.max(16, ...s.columns.map((c, i) => doc.heightOfString(cell(row[c.key], c.money), { width: ws[i] - 8 }) + 7));
        if (doc.y + h > doc.page.height - 50) {
          doc.addPage();
          drawHead();
        }
        const y = doc.y;
        if (ri % 2 === 1) doc.rect(M, y, total, h).fill("#f6f9fb");
        let x = M;
        s.columns.forEach((c, i) => {
          const v = cell(row[c.key], c.money);
          const color = v === "Rojo" || v === "Vencido" || v === "Atrasada" ? "#dc2626" : v === "Amarillo" || v === "Por vencer" ? "#b45309" : v === "Verde" ? "#4d7c0f" : "#1e293b";
          doc.fillColor(color).text(v, x + 4, y + 4, { width: ws[i] - 8, align: c.align ?? "left" });
          x += ws[i];
        });
        doc.y = y + h;
        doc.moveTo(M, doc.y).lineTo(M + total, doc.y).lineWidth(0.4).strokeColor("#e2e8f0").stroke();
      });
      doc.moveDown(1);
    }
    if (r.notes?.length) {
      doc.font("Helvetica").fontSize(8).fillColor("#64748b");
      for (const n of r.notes) doc.text(`• ${n}`, M, doc.y, { width: W - 2 * M });
    }
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.font("Helvetica").fontSize(7.5).fillColor("#94a3b8").text(`Optima Dual Solutions® · Documento confidencial · Página ${i + 1} de ${range.count}`, M, doc.page.height - 26, { width: W - 2 * M, align: "center", lineBreak: false });
    }
    doc.end();
  });
}

export async function renderXlsx(r: ReportData, user: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Optima Dual Solutions";
  wb.created = new Date();
  const logo = brandLogo();
  const logoId = logo ? wb.addImage({ buffer: logo as unknown as ExcelJS.Buffer, extension: "jpeg" }) : null;
  const hdr = (ws: ExcelJS.Worksheet, cols: number, title: string) => {
    ws.mergeCells(1, 1, 1, Math.max(cols, 4));
    ws.getCell(1, 1).value = "Sistema Contable, Fiscal y Legal";
    ws.getCell(1, 1).font = { bold: true, size: 12, color: { argb: "FF084461" } };
    ws.getCell(1, 1).alignment = { horizontal: "right", vertical: "middle" };
    ws.getCell(1, 1).border = { bottom: { style: "thick", color: { argb: "FF80BF42" } } };
    ws.getRow(1).height = 48;
    if (logoId != null) ws.addImage(logoId, { tl: { col: 0.1, row: 0.1 }, ext: { width: 230, height: 56 } });
    else ws.getCell(1, 1).value = "Optima Dual Solutions · Sistema Contable, Fiscal y Legal";
    ws.mergeCells(2, 1, 2, Math.max(cols, 4));
    ws.getCell(2, 1).value = `${title} — ${r.subtitle}`;
    ws.getCell(2, 1).font = { bold: true, size: 11, color: { argb: "FF07354E" } };
    ws.getCell(2, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE3F1D2" } };
    ws.mergeCells(3, 1, 3, Math.max(cols, 4));
    ws.getCell(3, 1).value = `Generado ${new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} por ${user}`;
    ws.getCell(3, 1).font = { size: 9, color: { argb: "FF64748B" } };
  };
  if (r.kpis?.length) {
    const ws = wb.addWorksheet("Resumen");
    hdr(ws, 2, r.title);
    ws.columns = [{ width: 36 }, { width: 28 }];
    r.kpis.forEach((k, i) => {
      const row = ws.getRow(5 + i);
      row.values = [k.label, k.value];
      row.getCell(1).font = { color: { argb: "FF475569" } };
      row.getCell(2).font = { bold: true, color: { argb: "FF07354E" } };
    });
    (r.notes ?? []).forEach((n, i) => (ws.getCell(7 + r.kpis!.length + i, 1).value = `• ${n}`));
  }
  r.sections.forEach((s, si) => {
    const ws = wb.addWorksheet(s.title.slice(0, 28).replace(/[\\/*?:[\]]/g, "") || `Hoja ${si + 1}`);
    hdr(ws, s.columns.length, s.title);
    const head = ws.getRow(5);
    head.values = s.columns.map((c) => c.label);
    head.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF07354E" } };
      c.alignment = { vertical: "middle" };
    });
    head.height = 20;
    s.rows.forEach((row, i) => {
      const r2 = ws.getRow(6 + i);
      r2.values = s.columns.map((c) => row[c.key] ?? "");
      s.columns.forEach((c, ci) => {
        const cellRef = r2.getCell(ci + 1);
        if (c.money) cellRef.numFmt = '"$"#,##0.00';
        if (c.align === "right") cellRef.alignment = { horizontal: "right" };
        if (i % 2 === 1) cellRef.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F9FB" } };
      });
    });
    ws.columns.forEach((col, i) => (col.width = Math.min(60, Math.max(12, (s.columns[i]?.width ?? 90) / 5.5))));
    ws.views = [{ state: "frozen", ySplit: 5 }];
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5 + s.rows.length, column: s.columns.length } };
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
