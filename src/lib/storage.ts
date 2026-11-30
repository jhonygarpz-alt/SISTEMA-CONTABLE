import { promises as fs } from "node:fs";
import path from "node:path";
import { prisma } from "./db";

/**
 * Almacenamiento documental privado. Los archivos NUNCA se sirven de forma pública:
 * todas las descargas pasan por /api/v1/documents/... donde se validan permisos.
 *
 * Drivers (STORAGE_DRIVER):
 *  - db    : guarda el binario en PostgreSQL (tabla FileBlob). Recomendado en Render + Supabase.
 *  - local : carpeta privada del servidor (STORAGE_LOCAL_DIR). Requiere disco persistente.
 *  - s3    : bucket compatible con S3 (AWS, Supabase Storage S3, MinIO, R2…).
 */
export interface StorageDriver {
  put(key: string, data: Buffer, mimeType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

class DbStorage implements StorageDriver {
  async put(key: string, data: Buffer, mimeType: string) {
    const bytes = new Uint8Array(data);
    await prisma.fileBlob.upsert({
      where: { key },
      create: { key, data: bytes, mimeType, size: data.length },
      update: { data: bytes, mimeType, size: data.length },
    });
  }
  async get(key: string) {
    const blob = await prisma.fileBlob.findUnique({ where: { key } });
    if (!blob) throw new Error("Archivo no encontrado en almacenamiento");
    return Buffer.from(blob.data);
  }
  async remove(key: string) {
    await prisma.fileBlob.deleteMany({ where: { key } });
  }
}

class LocalStorage implements StorageDriver {
  constructor(private root: string) {}
  private resolve(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(path.resolve(this.root))) throw new Error("Ruta inválida");
    return p;
  }
  async put(key: string, data: Buffer) {
    const p = this.resolve(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
  }
  async get(key: string) {
    return fs.readFile(this.resolve(key));
  }
  async remove(key: string) {
    await fs.rm(this.resolve(key), { force: true });
  }
}

class S3Storage implements StorageDriver {
  private clientPromise = (async () => {
    const { S3Client } = await import("@aws-sdk/client-s3");
    return new S3Client({
      region: process.env.S3_REGION || "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
      },
    });
  })();
  private bucket = process.env.S3_BUCKET || "";
  async put(key: string, data: Buffer, mimeType: string) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const c = await this.clientPromise;
    await c.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: mimeType, ServerSideEncryption: process.env.S3_SSE === "false" ? undefined : "AES256" }));
  }
  async get(key: string) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const c = await this.clientPromise;
    const res = await c.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const bytes = await res.Body!.transformToByteArray();
    return Buffer.from(bytes);
  }
  async remove(key: string) {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const c = await this.clientPromise;
    await c.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

let driver: StorageDriver | null = null;
export function storage(): StorageDriver {
  if (driver) return driver;
  const kind = (process.env.STORAGE_DRIVER || "db").toLowerCase();
  driver = kind === "s3" ? new S3Storage() : kind === "local" ? new LocalStorage(process.env.STORAGE_LOCAL_DIR || "./storage") : new DbStorage();
  return driver;
}

export function storageDriverName() {
  return (process.env.STORAGE_DRIVER || "db").toLowerCase();
}
