/**
 * Re-export shim so shadcn-CLI-generated components can use the conventional
 * import path `@/lib/utils` without us having to rewrite their imports. The
 * real implementation lives in `@/lib/core/utils` for compatibility with the
 * starter's directory conventions.
 *
 * If you re-run `pnpm dlx shadcn add <component>`, the new file will import
 * from here and Just Work.
 */
export { cn } from "@/lib/core/utils";
