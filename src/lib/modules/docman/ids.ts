// Compact text ID generator, mirrors src/db/seed/core.ts newId().
// Lives in the module so we don't pull seed code into runtime.
export function newDocId(): string {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < 16; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
