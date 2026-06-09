"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Wraps next-themes for the support project.
 *
 * Defaults:
 *  - attribute="class": dark mode toggled via `.dark` class on <html>
 *  - defaultTheme="light": no user-facing toggle in v1, so we lock to light
 *  - enableSystem={false}: same reason — explicit light only until a toggle
 *    button lands
 *  - disableTransitionOnChange: prevents flash when theme is changed
 *
 * Sonner depends on this provider's useTheme() hook to pick toast colors,
 * so this wrapper is required even before a UI toggle exists.
 *
 * To add a dark/light toggle later: flip `enableSystem` to true and add
 * a Button somewhere that calls `useTheme().setTheme("dark" | "light")`.
 */
function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}

export { ThemeProvider };
