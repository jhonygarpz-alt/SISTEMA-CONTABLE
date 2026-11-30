# Documentación técnica

## 1. Arquitectura

```
Navegador ──HTTPS──► Next.js (Node.js)
                     ├─ Páginas (React Server Components)  → leen datos vía servicios con filtros de permisos
                     ├─ API REST /api/v1/*                  → mutaciones, descargas, reportes, integración externa
                     ├─ middleware.ts                       → redirige a /login sin cookie de sesión
                     └─ src/lib/
                         ├─ auth.ts          sesiones, bcrypt, bloqueo por intentos
                         ├─ permissions.ts   motor de permisos (empresa × módulo × categoría × acción)
                         ├─ compliance-core  semáforo de cumplimiento (funciones puras)
                         ├─ services/*       documentos, registros, obligaciones, alertas, reportes, finanzas
                         ├─ storage.ts       almacenamiento privado (db | local | s3)
                         ├─ crypto.ts        AES-256-GCM, SHA-256, tokens
                         └─ audit.ts         bitácora
                     ▼
              PostgreSQL (Supabase) vía Prisma
```

Organización del código:

| Ruta | Contenido |
|---|---|
| `prisma/schema.prisma` | Modelo de datos |
| `prisma/migrations/` | Migraciones SQL versionadas |
| `prisma/seed.ts` | Datos iniciales (catálogos reales + demostración identificada) |
| `src/app/(app)/` | Pantallas autenticadas |
| `src/app/login/` | Inicio de sesión |
| `src/app/api/v1/` | API REST |
| `src/components/` | Interfaz (shell, UI, gráficas, documentos) |
| `src/lib/` | Dominio, seguridad y servicios |
| `scripts/` | Depuración de datos demo, alertas, respaldo |
| `tests/unit`, `tests/e2e` | Pruebas |

## 2. Modelo de datos

| Tabla | Propósito |
|---|---|
| `Role` | 9 perfiles del sistema |
| `User` | Usuarios (hash bcrypt, bloqueo, último acceso) |
| `PermissionGrant` | Concesiones por alcance (empresa/módulo/categoría nulos = todos) con 8 banderas |
| `Session` | Sesiones de servidor (hash del token, IP, agente, expiración, revocación) |
| `Company` | Empresas (razón social, RFC, domicilio, representante, responsable, contacto, estatus) |
| `Category` | 34 categorías en 4 módulos (Contable, Fiscal, Legal, Auditoría externa): periodicidad (MENSUAL/ANUAL/VIGENCIA/EVENTUAL), importes, clave financiera, sensibilidad |
| `CompanyCategory` | 408 carpetas base: si aplica, responsable, día límite y notas por empresa |
| `Document` | Documento: empresa, categoría, ejercicio, mes, estatus de flujo, responsable, revisor, emisión, vigencia, papelera |
| `DocumentVersion` | Versiones: archivo, tipo, tamaño, SHA-256, usuario, comentario |
| `FileBlob` | Binarios cuando `STORAGE_DRIVER=db` |
| `Record` | Registros/movimientos con importe y flujo de validación |
| `Obligation` | Calendario: obligaciones fiscales, vencimientos, entregas, reuniones, compromisos; importes declarados/pagados; días de alerta |
| `FiscalCredential` | Certificados FIEL/e.firma/CSD/CIEC con vigencia y dato confidencial cifrado |
| `Notification` | Notificaciones por usuario (deduplicadas por umbral) |
| `AuditLog` | Bitácora |
| `Setting` | Configuración general |

## 3. Permisos

- Cada concesión (`PermissionGrant`) define un alcance y las acciones: **Visualizar, Crear, Editar, Eliminar, Descargar, Validar, Autorizar, Exportar**.
- Regla: la acción se permite si alguna concesión que cubre el alcance la incluye (`can()` en `src/lib/permissions.ts`).
- Las consultas a BD se filtran con `scopeWhere()` → aislamiento entre empresas (un usuario sin concesión sobre una empresa no recibe sus filas).
- Categorías **sensibles** (Certificados) sólo se cubren con concesiones que las nombran explícitamente.
- **Autorizar** permite: modificar información ya validada, configurar requisitos por empresa, consultar datos cifrados y eliminar definitivamente.
- Permisos de sistema: usuarios/permisos/configuración (Superadministrador); bitácora (Superadmin, Dirección, Auditor); alta/baja de empresas (Superadmin, Dirección).
- Plantillas por perfil en `roleTemplate()`; se aplican al crear el usuario y pueden personalizarse en *Permisos*.

## 4. Cumplimiento (semáforo)

Por empresa × categoría × periodo (`src/lib/compliance-core.ts`):

| Periodicidad | Periodo exigible | Verde | Amarillo | Rojo | Gris |
|---|---|---|---|---|---|
| MENSUAL | Cada mes iniciado; fecha límite = día configurado (17 por defecto) del mes siguiente | Documento validado | En revisión; borrador/rechazado en plazo; sin documento y faltan ≤ 7 días | Sin validar tras la fecha límite | Sin documento y aún no exigible |
| ANUAL | Ejercicio; límite = fin del mes configurado del año siguiente | Validado | Pendiente en plazo | Vencido | No exigible |
| VIGENCIA | Siempre | Documento validado vigente | Vence en ≤ 30 días / en revisión | Vencido | Sin registrar |
| EVENTUAL | No genera entregables (no afecta el %) | Asuntos atendidos (validados) | Asuntos en proceso | Asunto abierto con fecha límite (Vigencia) vencida | Sin registros |

Categorías EVENTUAL: Comercio exterior (pedimentos), Buzón tributario / Actos administrativos activos, Saldos a favor, Requerimientos y Observaciones de auditoría. El calendario fiscal generado incluye DIOT (último día del mes siguiente) y Contabilidad electrónica (día 3 del segundo mes posterior).

**Constancias de situación fiscal**: al cargar un PDF del SAT en la categoría se extraen RFC, razón social, régimen, domicilio, fecha de emisión, actividades, regímenes y obligaciones (`src/lib/csf.ts`); se rechaza si el RFC pertenece a otra empresa; la vigencia se calcula desde la emisión (90 días, configurable).

- **% de cumplimiento** = periodos en verde ÷ periodos exigibles (categorías marcadas "no aplica" se excluyen).
- **Semáforo agregado** (empresa, módulo, consolidado): Verde ≥ 95% sin atrasos, Amarillo ≥ 80%, Rojo < 80%, Gris sin exigibles.

## 5. Indicadores financieros

`src/lib/services/finance.ts`. Únicamente registros **VALIDADOS** de categorías con clave financiera:
Ventas (`VENTAS`, suma del periodo), Cuentas por cobrar (`CXC`) y por pagar (`CXP`) como saldo acumulado de movimientos del ejercicio. Si existen registros de demostración, la interfaz muestra la etiqueta **DEMO**.

## 6. API REST (v1)

Autenticación por cookie de sesión (`POST /api/v1/auth/login`). Todas las rutas validan permisos en servidor y responden JSON `{ error }` con códigos 400/401/403/404.

| Método y ruta | Descripción |
|---|---|
| `POST /auth/login`, `POST /auth/logout` | Sesión |
| `GET /health` | Estado (BD y almacenamiento) |
| `GET/POST /companies`, `GET/PATCH /companies/:id` | Empresas (alta, edición, activar/desactivar) |
| `PATCH /companies/:id/categories` | Requisito por carpeta (aplica, responsable, día límite) |
| `POST /companies/:id/calendar` | Genera calendario fiscal del ejercicio |
| `GET /companies/:id/export?anio=` | ZIP del expediente |
| `GET/POST /documents` | Búsqueda con filtros / carga múltiple (multipart) |
| `GET/PATCH/DELETE /documents/:id` | Detalle / edición / papelera (`?permanent=1` definitivo) |
| `POST /documents/:id/versions` | Nueva versión |
| `POST /documents/:id/transition` | `submit` · `validate` · `reject` |
| `POST /documents/:id/restore` | Restaurar de papelera |
| `GET /documents/:id/download?v=&inline=1` | Descarga / vista previa |
| `POST /documents/bulk-download` | ZIP de varios documentos |
| `GET/POST /records`, `PATCH/DELETE /records/:id`, `POST /records/:id/transition` | Registros y validación |
| `GET/POST /obligations`, `PATCH/DELETE /obligations/:id` | Calendario |
| `GET/POST /credentials`, `PATCH/DELETE /credentials/:id`, `POST /credentials/:id/reveal` | Certificados (restringido) |
| `GET/PATCH/DELETE /notifications` | Notificaciones del usuario |
| `GET /reports/:tipo?format=pdf|xlsx|json` | 11 reportes |
| `GET/POST /users`, `PATCH /users/:id`, `GET/PUT /users/:id/grants` | Usuarios y permisos |
| `DELETE /sessions/:id` | Revocar sesión |
| `GET/PUT /settings` | Configuración |
| `GET /backup` | Respaldo lógico JSON |
| `POST /cron/alerts` | Alertas (Bearer `CRON_SECRET`) |

## 7. Seguridad

- Contraseñas bcrypt (12), política mínima, bloqueo 15 min tras 5 intentos, mensajes genéricos.
- Sesión: token aleatorio 256 bits en cookie `httpOnly`/`SameSite=Lax`/`Secure` (producción); en BD sólo su SHA-256; expiración y revocación (al cambiar contraseña o desactivar usuario).
- Datos fiscales confidenciales cifrados con AES-256-GCM; la consulta exige *Autorizar* sobre Certificados y se registra en bitácora. La API nunca devuelve el texto cifrado. No se almacenan contraseñas ni claves privadas en texto plano.
- Archivos privados: nunca en `/public`; se entregan sólo por la API con validación de permisos, `Cache-Control: no-store`, `nosniff` y `CSP: sandbox` para tipos no visualizables; validación de extensión, tamaño y firma (magic bytes); integridad SHA-256.
- Cabeceras de seguridad globales (X-Frame-Options, Referrer-Policy, Permissions-Policy).
- Bitácora de auditoría de accesos, cargas, descargas, validaciones, cambios de permisos, configuraciones y exportaciones.
- Respaldos: `pg_dump` (incluye archivos con driver `db`), respaldos automáticos de Supabase y respaldo lógico JSON.

## 8. Pruebas

- `npm test`: 15 pruebas unitarias (semáforo, permisos y aislamiento, umbrales de alerta, cifrado y detección de manipulación).
- `npm run test:e2e`: 7 pruebas funcionales (login, protección de rutas, navegación, flujo completo carga→rechazo→corrección→validación, permisos en servidor, certificados restringidos, reportes PDF/Excel, carga desde la interfaz).

## 9. Alcance y limitaciones de la versión 1

- **Fuera de alcance (ampliaciones futuras)**: pólizas contables automáticas, conciliaciones bancarias, timbrado CFDI, presentación de declaraciones ante el SAT e integraciones bancarias.
- Las notificaciones son **dentro del sistema**; el envío por correo electrónico requiere configurar un proveedor SMTP (no incluido).
- No hay autenticación de dos factores en esta versión.
- Con `STORAGE_DRIVER=db` los archivos se guardan en PostgreSQL: adecuado para volúmenes moderados (plan gratuito de Supabase: 500 MB). Para volúmenes grandes use `s3` (por ejemplo Supabase Storage con acceso S3).
- La vista previa en navegador cubre PDF, imágenes, XML y CSV; Word y Excel se descargan.
- El RFC y domicilio fiscal de las 12 empresas deben capturarse (no se inventaron datos).
