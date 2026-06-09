"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/core/utils";

type Item = { href: string; label: string; adminOnly?: boolean };

const ITEMS: Item[] = [
  { href: "/gfgm", label: "Gefahrstoffverzeichnis" },
  { href: "/gfgm/katalog", label: "Katalog", adminOnly: true },
  { href: "/login", label: "Konto" },
  { href: "/hilfe", label: "Hilfe" },
];

export function GfgmNav() {
  const { user } = useCurrentUser();
  const pathname = usePathname();
  const isAdmin = user?.platformRole === "admin";

  return (
    <nav className="flex items-center gap-3 text-xs/relaxed text-muted-foreground">
      {ITEMS.filter((i) => !i.adminOnly || isAdmin).map((i) => {
        const active = pathname === i.href;
        return (
          <Link
            key={i.href}
            href={i.href}
            className={cn(
              "transition-colors hover:text-foreground",
              active && "font-medium text-foreground",
            )}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
