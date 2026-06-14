# Patches for Drop — form polish + delete cascade

The two form dialogs and the gefahrstoff DELETE route need surgical edits.
Below are the exact diffs.

## 1. `src/components/modules/gfgm/gefahrstoff-form-dialog.tsx`

### Cause of the grey strip

`FieldSet` + `FieldLegend` + `FieldSeparator` aren't designed to layer the
way I used them. The separator's background bleeds across the section
heading. We drop all three for plain `<section>` + `<h3>`. The `<Field>`
wrapper around each individual input stays.

### Edits

**A. Remove from imports:**

```tsx
// REMOVE these from the @/components/ui/field import:
//   FieldGroup, FieldLegend, FieldSeparator, FieldSet
// KEEP:
//   Field, FieldDescription, FieldError, FieldLabel
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
```

(`FieldGroup` is also dropped — it just adds gap-3 between Fields, which
we can do with `space-y-3` on the parent.)

**B. Outer container — tighten section spacing:**

Find the scrollable form body (the `<div>` with `max-h-[70vh] space-y-4 overflow-y-auto`):

```diff
- <div ref={formRef} className="max-h-[70vh] space-y-4 overflow-y-auto px-1 py-2">
+ <div ref={formRef} className="max-h-[70vh] space-y-6 overflow-y-auto px-1 py-2">
```

`space-y-6` (24px) gives sections enough breathing room without needing dividers.

**C. Replace each `<FieldSet>` block with `<section>`:**

For section 1 (Stoff aus Katalog):

```diff
- <FieldSet>
-   <FieldLegend variant="label">1. Stoff aus Katalog</FieldLegend>
-   <Field data-invalid={!!errors.stammId}>
-     <StammPicker
-       value={form.stamm}
-       onChange={(s) => setForm((f) => ({ ...f, stamm: s }))}
-     />
-     <FieldError errors={errors.stammId} />
-   </Field>
- </FieldSet>
-
- <FieldSeparator />
+ <section className="space-y-3">
+   <h3 className="text-sm font-semibold text-foreground">1. Stoff aus Katalog</h3>
+   <Field data-invalid={!!errors.stammId}>
+     <StammPicker
+       value={form.stamm}
+       onChange={(s) => setForm((f) => ({ ...f, stamm: s }))}
+     />
+     <FieldError errors={errors.stammId} />
+   </Field>
+ </section>
```

For section 2 (Bestellung & Lagerung):

```diff
- <FieldSet>
-   <FieldLegend variant="label">2. Bestellung &amp; Lagerung</FieldLegend>
-   <FieldGroup>
-     <div className="grid grid-cols-2 gap-3">
-       <Field data-invalid={!!errors.handelsname}>
-         {/* ... handelsname Field ... */}
-       </Field>
-       {/* ... other 3 Field blocks ... */}
-     </div>
-   </FieldGroup>
- </FieldSet>
-
- <FieldSeparator />
+ <section className="space-y-3">
+   <h3 className="text-sm font-semibold text-foreground">2. Bestellung &amp; Lagerung</h3>
+   <div className="grid grid-cols-2 gap-3">
+     <Field data-invalid={!!errors.handelsname}>
+       {/* ... handelsname Field ... */}
+     </Field>
+     {/* ... other 3 Field blocks ... */}
+   </div>
+ </section>
```

For section 3 (Arbeitsbereiche):

```diff
- <FieldSet>
-   <FieldLegend variant="label">3. Arbeitsbereiche</FieldLegend>
-   {arbeitsbereiche.length === 0 ? (
-     <FieldDescription>...</FieldDescription>
-   ) : (
-     <Field data-invalid={!!errors.arbeitsbereichIds}>
-       {/* ... checklist ... */}
-     </Field>
-   )}
- </FieldSet>
-
- <FieldSeparator />
+ <section className="space-y-3">
+   <h3 className="text-sm font-semibold text-foreground">3. Arbeitsbereiche</h3>
+   {arbeitsbereiche.length === 0 ? (
+     <FieldDescription>...</FieldDescription>
+   ) : (
+     <Field data-invalid={!!errors.arbeitsbereichIds}>
+       {/* ... checklist ... */}
+     </Field>
+   )}
+ </section>
```

For section 4 (SDB):

```diff
- <FieldSet>
-   <FieldLegend variant="label">4. Sicherheitsdatenblatt (SDB)</FieldLegend>
-   <FieldGroup>
-     {/* ... DocumentPicker + sdbStand Field ... */}
-   </FieldGroup>
- </FieldSet>
-
- <FieldSeparator />
+ <section className="space-y-3">
+   <h3 className="text-sm font-semibold text-foreground">4. Sicherheitsdatenblatt (SDB)</h3>
+   <div className="space-y-3">
+     {/* ... DocumentPicker + sdbStand Field ... */}
+   </div>
+ </section>
```

For the trailing notes Field (currently standalone):

```diff
- <Field data-invalid={!!errors.notizen}>
-   <FieldLabel htmlFor="gs-notizen">Notizen</FieldLabel>
-   <Textarea ... />
-   <FieldError errors={errors.notizen} />
- </Field>
+ <section className="space-y-3">
+   <h3 className="text-sm font-semibold text-foreground">Notizen</h3>
+   <Field data-invalid={!!errors.notizen}>
+     <Textarea ... />
+     <FieldError errors={errors.notizen} />
+   </Field>
+ </section>
```

(The label was redundant with the section heading; folding into a section
gives consistent visual rhythm with the other sections.)

### Summary

After this: no FieldSet, no FieldSeparator, no FieldLegend, no FieldGroup.
Just sections separated by `space-y-6`. The grey strip disappears.

## 2. `src/components/modules/gfgm/stamm-form-dialog.tsx`

Same pattern: replace `<FieldSet>` + `<FieldLegend>` + `<FieldSeparator>`
with `<section>` + `<h3>`. Two sections in this dialog (Identifikation,
Einstufung). The edits mirror the changes above — copy the same pattern.

Remove these imports from `@/components/ui/field`: `FieldGroup`,
`FieldLegend`, `FieldSeparator`, `FieldSet`.

## 3. SDB delete cascade on Gefahrstoff DELETE

This needs a server-side change in the Gefahrstoff DELETE route.

### Find the route

Probably at `src/app/api/modules/gfgm/gefahrstoffe/[id]/route.ts`. Look for
the `export async function DELETE(...)`.

### Current shape (likely)

```ts
export async function DELETE(req: NextRequest, { params }: Params) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "delete");
  if (error) return error;
  if (!org) return NextResponse.json({ error: "org_required" }, { status: 400 });

  const { id } = await params;
  const ok = await deleteGefahrstoff(org.id, id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return new Response(null, { status: 204 });
}
```

### New shape

```ts
import { deleteDocument } from "@/lib/modules/docman/docman-client";
import { getGefahrstoff, deleteGefahrstoff } from "@/lib/modules/gfgm/gefahrstoff-service";

export async function DELETE(req: NextRequest, { params }: Params) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "delete");
  if (error) return error;
  if (!org) return NextResponse.json({ error: "org_required" }, { status: 400 });

  const { id } = await params;

  // Snapshot the SDB id BEFORE deleting the gefahrstoff row, so we can
  // forward the delete to DocMan after the local delete succeeds.
  const gef = await getGefahrstoff(org.id, id);
  const sdbId = gef?.currentSdbId ?? null;

  const ok = await deleteGefahrstoff(org.id, id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // Best-effort: drop the SDB in DocMan too. If this fails (DocMan down,
  // network error, doc already gone), we leak an orphan but the local
  // delete still succeeds. Idempotent — repeated 404s are fine.
  if (sdbId) {
    try {
      await deleteDocument(org.slug, sdbId);
    } catch (err) {
      console.warn(
        `Gefahrstoff ${id} deleted, but DocMan SDB ${sdbId} delete failed:`,
        err,
      );
    }
  }

  return new Response(null, { status: 204 });
}
```

The `getGefahrstoff(org.id, id)` call should already exist in your service
layer (it's what powers the edit form). If the signature differs, adjust.

### Why this order

1. Local DB delete first — if it fails for any reason (FK constraint,
   permission edge case), we abort with the right status and the DocMan
   doc stays untouched.
2. Local succeeded → forward to DocMan as a best-effort. Any failure here
   is *only* a DocMan orphan; the user's intent (gefahrstoff gone) is
   honoured.

This matches the existing "best-effort sync" pattern from the picker's
clear/replace handlers.

## 4. `gefahrstoff.sdbStand` — does it still exist?

If you previously removed `sdbStand` per the earlier instructions, skip.
If it's still there, the form section 4 was probably storing both:
`currentSdbId` + `sdbStand`.

Per the integration plan: `sdbStand` is **dead weight** — DocMan owns the
document date in `documentDate`. The picker already shows it (`· Stand
<date>`). Remove the column and the form input.

### Schema patch

In `src/db/schema/modules/gfgm/schema.ts`, remove the line:

```ts
// REMOVE:
sdbStand: varchar("sdb_stand", { length: 10 }),
```

Then `pnpm db:generate && pnpm db:migrate`.

### Form patch

In `gefahrstoff-form-dialog.tsx`, remove the sdbStand `Field` from section
4 (it was the `<Input type="date">` next to the DocumentPicker). Also
remove from the form state shape and the `buildPayload` function.

### Service patch

In `gefahrstoff-service.ts`, remove `sdbStand` from input handling in
create/update functions and from the row returned to the form.

### Validator patch

In `validators.ts`, remove `sdbStand` from `GefahrstoffInputSchema`.

TypeScript will catch any straggler reference.
