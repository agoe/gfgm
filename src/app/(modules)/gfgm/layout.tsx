import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ConfirmDialogHost } from "@/components/core/confirm-dialog";
import { GfgmNav } from "@/components/modules/gfgm/nav";
import { COOKIE_NAME, parseCookieValue } from "@/lib/dev-login";

export default async function GfgmLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const session = parseCookieValue(cookieStore.get(COOKIE_NAME)?.value);
  if (!session) redirect("/login");

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-4 border-b border-border px-4 py-2 print:hidden">
        <span className="font-heading text-sm font-medium">
          GFGM — Gefahrstoffmanagement
        </span>
        <GfgmNav />
      </header>
      <main className="flex-1 overflow-hidden">{children}</main>
      <ConfirmDialogHost />
    </div>
  );
}
