/**
 * Storage backend for DocMan (prototype). Writes files to disk under
 * DOCMAN_STORAGE_DIR (defaults to ./.docman-storage relative to cwd).
 *
 * One subdirectory per organization so a tenant wipe is `rm -rf`.
 *
 * Swap for S3/Spaces by replacing these two functions; the schema's
 * `storagePath` is opaque to the rest of the system.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

function storageRoot(): string {
  return process.env.DOCMAN_STORAGE_DIR || path.join(process.cwd(), ".docman-storage");
}

export async function writeBlob(
  organizationId: string,
  documentId: string,
  filename: string,
  data: Buffer,
): Promise<string> {
  // Sanitize the filename — only keep basename, strip path separators.
  const safe = path.basename(filename).replace(/[^\w.\-]/g, "_");
  const dir = path.join(storageRoot(), organizationId);
  await fs.mkdir(dir, { recursive: true });
  const rel = path.join(organizationId, `${documentId}__${safe}`);
  const abs = path.join(storageRoot(), rel);
  await fs.writeFile(abs, data);
  return rel; // store relative path; absolute path is implementation detail
}

export async function readBlob(storagePath: string): Promise<Buffer> {
  const abs = path.join(storageRoot(), storagePath);
  // Defense: refuse anything that escapes storage root.
  const resolved = path.resolve(abs);
  const root = path.resolve(storageRoot());
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new Error("storage_path_escape");
  }
  return fs.readFile(resolved);
}

export async function deleteBlob(storagePath: string): Promise<void> {
  const abs = path.join(storageRoot(), storagePath);
  const resolved = path.resolve(abs);
  const root = path.resolve(storageRoot());
  if (!resolved.startsWith(root + path.sep)) return; // ignore
  await fs.unlink(resolved).catch(() => undefined);
}
