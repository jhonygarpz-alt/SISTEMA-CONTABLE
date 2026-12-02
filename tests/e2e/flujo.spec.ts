import { test, expect, type Page, type APIRequestContext, request as pwRequest } from "@playwright/test";

/**
 * Pruebas funcionales sobre una instancia con datos iniciales (npm run db:seed).
 * Contraseña de usuarios demo: SEED_PASSWORD (por defecto Optima2026!).
 */
const PW = process.env.SEED_PASSWORD || "Optima2026!";
const BASE = process.env.E2E_BASE_URL || "http://localhost:3000";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", PW);
  await page.click('button:has-text("Ingresar")');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function api(email: string): Promise<APIRequestContext> {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const r = await ctx.post("/api/v1/auth/login", { data: { email, password: PW } });
  expect(r.ok()).toBeTruthy();
  return ctx;
}

test("inicio de sesión inválido muestra error y no entra", async ({ page }) => {
  await page.goto("/login");
  await page.fill("#email", "nadie@optimadual.mx");
  await page.fill("#password", "incorrecta");
  await page.click('button:has-text("Ingresar")');
  await expect(page.getByText("Correo o contraseña incorrectos")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("rutas protegidas redirigen a login y la API responde 401", async ({ page, request }) => {
  await page.goto("/empresas");
  await expect(page).toHaveURL(/\/login/);
  expect((await request.get("/api/v1/documents")).status()).toBe(401);
});

test("dashboard y navegación entre módulos", async ({ page }) => {
  await login(page, "direccion@optimadual.mx");
  await expect(page.getByRole("heading", { name: "Sistema de Gestión Contable, Fiscal y Legal" })).toBeVisible();
  await expect(page.getByText(/Empresas \(\d+\)/)).toBeVisible();
  for (const [link, heading] of [["Empresas", "Catálogo de empresas"], ["Contable", "Módulo contable"], ["Fiscal", "Módulo fiscal"], ["Legal", "Módulo legal"], ["Documentos", "Explorador documental"], ["Calendario", "Calendario de obligaciones"], ["Reportes", "Centro de reportes"]]) {
    await page.locator("aside").getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
  }
});

test("flujo completo: carga → revisión → rechazo → corrección → validación", async () => {
  const captura = await api("captura@optimadual.mx");
  const revisor = await api("revisor@optimadual.mx");
  const companies = await (await captura.get("/api/v1/companies")).json();
  const cats = await (await captura.get("/api/v1/documents?pageSize=1")).json();
  expect(companies.length).toBeGreaterThanOrEqual(12);
  expect(cats.total).toBeGreaterThan(0);

  // categoría Balanzas mensuales vía primer documento contable
  const list = await (await captura.get(`/api/v1/documents?companyId=${companies[0].id}&module=CONTABLE&pageSize=1`)).json();
  const categoryId = list.items[0].category.id;

  const up = await captura.post("/api/v1/documents", {
    multipart: { companyId: companies[0].id, categoryId, fiscalYear: "2026", month: "11", title: "Prueba E2E balanza", submit: "true", files: { name: "balanza.pdf", mimeType: "application/pdf", buffer: PDF } },
  });
  expect(up.status()).toBe(200);
  const { created } = await up.json();
  const id = created[0].id;

  // archivo disfrazado es rechazado
  const fake = await captura.post("/api/v1/documents", { multipart: { companyId: companies[0].id, categoryId, fiscalYear: "2026", month: "11", files: { name: "virus.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ not a pdf") } } });
  expect(fake.status()).toBe(400);

  // el capturista no puede validar
  expect((await captura.post(`/api/v1/documents/${id}/transition`, { data: { action: "validate" } })).status()).toBe(403);

  // revisor rechaza (requiere motivo)
  expect((await revisor.post(`/api/v1/documents/${id}/transition`, { data: { action: "reject" } })).status()).toBe(400);
  expect((await revisor.post(`/api/v1/documents/${id}/transition`, { data: { action: "reject", comment: "Falta firma" } })).ok()).toBeTruthy();

  // capturista corrige: nueva versión y reenvía
  const v2 = await captura.post(`/api/v1/documents/${id}/versions`, { multipart: { comment: "Con firma", file: { name: "balanza-firmada.pdf", mimeType: "application/pdf", buffer: PDF } } });
  expect(v2.ok()).toBeTruthy();
  expect((await captura.post(`/api/v1/documents/${id}/transition`, { data: { action: "submit" } })).ok()).toBeTruthy();

  // revisor valida
  expect((await revisor.post(`/api/v1/documents/${id}/transition`, { data: { action: "validate" } })).ok()).toBeTruthy();
  const doc = await (await revisor.get(`/api/v1/documents/${id}`)).json();
  expect(doc.status).toBe("VALIDADO");
  expect(doc.currentVersion).toBe(2);
  expect(doc.versions).toHaveLength(2);

  // descarga con permisos
  const dl = await revisor.get(`/api/v1/documents/${id}/download`);
  expect(dl.headers()["content-type"]).toBe("application/pdf");

  // notificación de rechazo al capturista
  const notes = await (await captura.get("/api/v1/notifications?limit=50")).json();
  expect(notes.items.some((n: { title: string }) => n.title.includes("Prueba E2E balanza"))).toBeTruthy();

  // papelera y restauración (capturista no puede eliminar)
  expect((await captura.delete(`/api/v1/documents/${id}`)).status()).toBe(403);
  const admin = await api("contabilidad@optimadual.mx");
  expect((await admin.delete(`/api/v1/documents/${id}`)).ok()).toBeTruthy();
  expect((await admin.post(`/api/v1/documents/${id}/restore`)).ok()).toBeTruthy();
});

test("permisos validados en el servidor", async () => {
  const consulta = await api("consulta@optimadual.mx");
  const contable = await api("contabilidad@optimadual.mx");
  expect((await consulta.get("/api/v1/users")).status()).toBe(403);
  expect((await consulta.put("/api/v1/settings", { data: { defaultDueDay: 5 } })).status()).toBe(403);
  expect((await consulta.get("/api/v1/reports/cumplimiento-empresa?format=pdf")).status()).toBe(403);
  const companies = await (await contable.get("/api/v1/companies")).json();
  // certificados: categoría restringida
  expect((await contable.get(`/api/v1/credentials?companyId=${companies[0].id}`)).status()).toBe(403);
  const fiscal = await api("fiscal@optimadual.mx");
  const creds = await (await fiscal.get(`/api/v1/credentials?companyId=${companies[0].id}`)).json();
  expect(creds[0]).not.toHaveProperty("secretCipher");
  const withSecret = creds.find((c: { hasSecret: boolean }) => c.hasSecret);
  const reveal = await fiscal.post(`/api/v1/credentials/${withSecret.id}/reveal`);
  expect((await reveal.json()).secret).toContain("demostración");
});

test("reportes PDF y Excel", async () => {
  const dir = await api("direccion@optimadual.mx");
  const pdf = await dir.get("/api/v1/reports/ejecutivo-consolidado?format=pdf&year=2026");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  const xlsx = await dir.get("/api/v1/reports/cumplimiento-empresa?format=xlsx&year=2026");
  expect((await xlsx.body()).subarray(0, 2).toString()).toBe("PK");
});

test("carga por arrastrar y soltar desde la interfaz", async ({ page }) => {
  await login(page, "captura@optimadual.mx");
  await page.goto("/modulos/legal/actas-y-asambleas");
  await page.getByRole("button", { name: "Cargar documentos" }).click();
  await page.getByTestId("file-input").setInputFiles({ name: "acta-asamblea.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.getByRole("listitem").getByText("acta-asamblea.pdf")).toBeVisible();
  await page.getByRole("button", { name: /Cargar 1 archivo/ }).click();
  await expect(page.getByText(/documento\(s\) cargado/)).toBeVisible();
  await expect(page.locator("table").getByText("acta-asamblea").first()).toBeVisible();
});

test("logotipo por empresa: subir, ver y validar formato/permisos", async () => {
  const admin = await api("admin@optimadual.mx");
  const consulta = await api("consulta@optimadual.mx");
  const [co] = await (await admin.get("/api/v1/companies")).json();
  // PNG 1x1 válido
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc00000030101009bd5ab0d0000000049454e44ae426082", "hex");
  expect((await admin.post(`/api/v1/companies/${co.id}/logo`, { multipart: { file: { name: "logo.png", mimeType: "image/png", buffer: png } } })).ok()).toBeTruthy();
  const img = await consulta.get(`/api/v1/companies/${co.id}/logo`);
  expect(img.headers()["content-type"]).toBe("image/png");
  expect((await admin.post(`/api/v1/companies/${co.id}/logo`, { multipart: { file: { name: "logo.png", mimeType: "image/png", buffer: Buffer.from("no es imagen") } } })).status()).toBe(400);
  expect((await consulta.post(`/api/v1/companies/${co.id}/logo`, { multipart: { file: { name: "logo.png", mimeType: "image/png", buffer: png } } })).status()).toBe(403);
  expect((await admin.delete(`/api/v1/companies/${co.id}/logo`)).ok()).toBeTruthy();
});
