# Sistema Integral de Gestión Contable, Fiscal y Legal – Optima Dual Solutions®

Plataforma web multiempresa para centralizar, controlar y consultar la información contable, fiscal y legal de **12 empresas** con expedientes digitales independientes, gestión documental con flujo de revisión, semáforo de cumplimiento, calendario de obligaciones con alertas e indicadores gerenciales.

| | |
|---|---|
| **Frontend** | Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · componentes estilo shadcn/ui · Lucide Icons · Recharts |
| **Backend** | Node.js (Route Handlers de Next.js) · API REST `/api/v1` |
| **Base de datos** | PostgreSQL (Supabase en producción) · Prisma ORM · migraciones versionadas |
| **Archivos** | Almacenamiento privado: PostgreSQL (`db`), disco (`local`) o compatible con S3 (`s3`) |
| **Reportes** | PDF (PDFKit) y Excel (ExcelJS) con logotipo y colores institucionales |
| **Pruebas** | Vitest (unitarias) · Playwright (funcionales end-to-end) |

## Contenido de la versión 1

- **15 pantallas**: inicio de sesión, dashboard general, catálogo de empresas, expediente por empresa, módulos contable/fiscal/legal (más vista por categoría), explorador documental (con papelera y detalle de documento), calendario, centro de notificaciones, centro de reportes, usuarios, permisos, bitácora de auditoría y configuración. Adicionales: bandeja de validación y búsqueda general.
- **12 empresas** y **34 categorías** en **4 módulos** → **408 carpetas base** (empresa × categoría), configurables (aplica / responsable / día límite):
  - Base solicitada (27 → 324 carpetas): 18 contables, 6 fiscales, 3 legales.
  - Ampliación solicitada por el equipo: *Comercio exterior (pedimentos)* en Contable (activa por defecto para Fluormex); *DIOT / Contabilidad electrónica*, *Buzón tributario / Actos administrativos activos* y *Saldos a favor (vaciados)* en Fiscal; módulo **Auditoría externa** (informe/dictamen, requerimientos y entregables, observaciones y seguimiento).
- **Lectura automática de constancias de situación fiscal**: RFC, razón social, domicilio, emisión, actividades, régimen y obligaciones; bloqueo si el RFC no corresponde a la empresa; actualización del expediente con un clic.
- **Jerarquía documental**: Empresa → Ejercicio fiscal → Módulo → Categoría → Periodo → Documento.
- **Flujo de trabajo**: captura → enviar a revisión → validar / rechazar (con motivo) → corrección (nueva versión) → reenvío. Notificaciones en cada paso. Segregación de funciones configurable.
- **Gestión documental**: carga múltiple y arrastrar/soltar (PDF, Excel, XML, Word, JPG, PNG con verificación de firma de archivo), vista previa, descarga individual y ZIP múltiple, versiones con SHA-256, historial, papelera y recuperación, exportación de expediente (ZIP + índice CSV), filtros avanzados.
- **Registros con importes** por categoría, con validación; los indicadores financieros (CxC, CxP, ventas) se calculan **sólo con registros validados**.
- **Semáforo** Verde / Amarillo / Rojo / Gris calculado automáticamente por empresa, módulo, categoría y periodo.
- **Calendario** mensual/semanal/diario; obligaciones fiscales generadas por ejercicio; alertas a 30, 15, 7, 3 y 1 día (configurables).
- **Seguridad**: 9 perfiles, permisos por empresa/módulo/categoría × 8 acciones validados en servidor, sesiones revocables, bcrypt, AES‑256‑GCM para datos fiscales sensibles, bitácora de auditoría, respaldos.
- **12 reportes** en PDF y Excel (incluye Auditoría externa).

> **Datos de demostración.** La carga inicial incluye documentos, registros con importes, obligaciones y certificados **de ejemplo**, marcados con la etiqueta **DEMO** en la interfaz y en los reportes. Las empresas son reales (nombres), pero su RFC y domicilio quedan "por capturar". Elimine los datos de ejemplo con `npm run db:purge-demo` antes de operar.

## Instalación local

Requisitos: Node.js ≥ 20.11, PostgreSQL ≥ 14 (local o Supabase).

```bash
npm install
```

```bash
cp .env.example .env
```

Edite `.env`: `DATABASE_URL` y `ENCRYPTION_KEY` (genere la clave con el comando indicado en el archivo).

```bash
npx prisma migrate deploy
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Abra http://localhost:3000. Usuarios de ejemplo (contraseña = `SEED_PASSWORD`, por defecto `Optima2026!`):

| Correo | Perfil |
|---|---|
| admin@optimadual.mx | Superadministrador |
| direccion@optimadual.mx | Dirección general |
| contabilidad@optimadual.mx | Administrador contable |
| fiscal@optimadual.mx | Administrador fiscal |
| legal@optimadual.mx | Administrador legal |
| captura@optimadual.mx | Capturista |
| revisor@optimadual.mx | Revisor |
| consulta@optimadual.mx | Usuario de consulta |
| auditor@optimadual.mx | Auditor |

**Cambie todas las contraseñas** (Configuración → Mi cuenta, o Usuarios → restablecer) antes de usar el sistema con información real.

## Variables de entorno

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Cadena de conexión PostgreSQL. En Supabase use el *Session pooler* (puerto 5432). |
| `ENCRYPTION_KEY` | 32 bytes en base64 para AES-256-GCM. **No la pierda**: sin ella no se pueden descifrar los datos fiscales confidenciales. |
| `SESSION_TTL_HOURS` | Duración de la sesión (8 h por defecto). |
| `COOKIE_SECURE` | `true` en producción (HTTPS). |
| `STORAGE_DRIVER` | `db` (por defecto), `local` o `s3`. |
| `STORAGE_LOCAL_DIR` | Carpeta privada para `local`. |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | Para `s3` (AWS S3, Supabase Storage S3, MinIO, R2…). |
| `MAX_UPLOAD_MB` | Tamaño máximo por archivo. |
| `CRON_SECRET` | Token para `POST /api/v1/cron/alerts`. |
| `SEED_PASSWORD` / `SEED_DEMO` | Contraseña de usuarios iniciales / `false` para omitir datos de demostración. |

## Scripts

| Comando | Uso |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo, compilación y producción |
| `npm run db:migrate` | Aplica migraciones (`prisma migrate deploy`) |
| `npm run db:seed` | Catálogos, empresas, 324 carpetas base, usuarios y datos demo (idempotente) |
| `npm run db:purge-demo` | Elimina todos los datos de demostración |
| `npm run alerts:run` | Genera notificaciones de vencimientos (para cron) |
| `npm run backup` | Respaldo `pg_dump` completo |
| `npm test` | Pruebas unitarias (motor de cumplimiento, permisos, alertas, cifrado) |
| `npm run test:e2e` | Pruebas funcionales con Playwright contra una instancia en ejecución |

## Despliegue (Render + Supabase)

1. **Supabase**: cree un proyecto y copie la cadena *Session pooler* desde el botón **Connect** (`postgresql://USUARIO.REF:CONTRASEÑA@aws-N-REGION.pooler.supabase.com:5432/postgres`). Use exactamente el host que muestra el panel: el número `aws-N` varía por proyecto (los proyectos recientes en us-east-1 usan `aws-2`); un host equivocado responde "tenant/user not found" y Prisma lo reporta como P1001.
2. **Render**: nuevo *Web Service* desde este repositorio (o use `render.yaml` como Blueprint).
   - Build: `npm run render-build` (instala, genera Prisma, aplica migraciones, ejecuta la carga inicial idempotente y compila).
   - Start: `npm run start` · Health check: `/api/v1/health`.
   - Variables: `DATABASE_URL`, `ENCRYPTION_KEY`, `SEED_PASSWORD`, `COOKIE_SECURE=true`, `STORAGE_DRIVER=db`.
3. **Alertas programadas**: configure un Cron Job (Render o externo) que invoque `POST https://SU-DOMINIO/api/v1/cron/alerts` con `Authorization: Bearer CRON_SECRET` una vez al día. Sin cron, el sistema las recalcula como máximo cada hora al abrir el dashboard.
4. **Dominio propio** (opcional): en Render → Settings → Custom Domains.

Con el plan gratuito de Render el servicio se suspende tras 15 minutos sin uso y tarda ~1 minuto en reactivarse; para operación diaria use un plan de pago.

## Documentación técnica

Consulte [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): arquitectura, modelo de datos, permisos, cálculo de cumplimiento, API y alcances/limitaciones.
