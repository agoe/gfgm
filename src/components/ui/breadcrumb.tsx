import { ChevronRight } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { cn } from "@/lib/core/utils";

/**
 * Breadcrumb — semantic HTML only, no Base UI primitive needed.
 *
 * Two usage patterns:
 *
 *   1. Declarative (used by Phase 5 help page):
 *      <Breadcrumb items={[{ label: "Hilfe" }]} />
 *      <Breadcrumb items={[{ label: "Tickets", href: "/tickets" }, { label: "Detail" }]} />
 *
 *   2. Composed (preferred when slots need custom rendering):
 *      <BreadcrumbList>
 *        <BreadcrumbItem><BreadcrumbLink href="/tickets">Tickets</BreadcrumbLink></BreadcrumbItem>
 *        <BreadcrumbSeparator />
 *        <BreadcrumbItem><BreadcrumbPage>Detail</BreadcrumbPage></BreadcrumbItem>
 *      </BreadcrumbList>
 */

export type BreadcrumbItemSpec = {
  label: string;
  /** If omitted, rendered as the "current page" (non-link). */
  href?: string;
};

type DeclarativeProps = {
  items: BreadcrumbItemSpec[];
  className?: string;
};

export function Breadcrumb({ items, className }: DeclarativeProps) {
  return (
    <BreadcrumbList className={className}>
      {items.map((item, i) => {
        const isLast = i === items.length - 1;
        return (
          <React.Fragment key={i}>
            <BreadcrumbItem>
              {item.href && !isLast ? (
                <BreadcrumbLink href={item.href}>{item.label}</BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{item.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {!isLast && <BreadcrumbSeparator />}
          </React.Fragment>
        );
      })}
    </BreadcrumbList>
  );
}

export function BreadcrumbList({
  className,
  ...props
}: React.ComponentProps<"ol">) {
  return (
    <ol
      data-slot="breadcrumb-list"
      aria-label="Breadcrumb"
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-xs/relaxed text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function BreadcrumbItem({
  className,
  ...props
}: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="breadcrumb-item"
      className={cn("inline-flex items-center gap-1.5", className)}
      {...props}
    />
  );
}

export function BreadcrumbLink({
  className,
  href,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      data-slot="breadcrumb-link"
      href={href}
      className={cn("transition-colors hover:text-foreground", className)}
      {...props}
    />
  );
}

export function BreadcrumbPage({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="breadcrumb-page"
      aria-current="page"
      className={cn("font-medium text-foreground", className)}
      {...props}
    />
  );
}

export function BreadcrumbSeparator({
  className,
  children,
  ...props
}: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="breadcrumb-separator"
      aria-hidden
      className={cn("[&>svg]:size-3", className)}
      {...props}
    >
      {children ?? <ChevronRight />}
    </li>
  );
}
