"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { useEffect } from "react";
import { QueryProvider } from "@/components/providers/query-provider";

// The desktop preload seeds the preference before first paint; this fallback
// restores it after hydration if the initial document could not access storage.
function DesktopThemeRestore() {
    const { setTheme } = useTheme();
    useEffect(() => {
        const bridge = (window as unknown as { mdlDesktop?: { theme?: { load: () => Promise<string | null> } } }).mdlDesktop?.theme;
        if (!bridge) return;
        let active = true;
        const savedAtMount = localStorage.getItem("theme");
        void bridge.load().then(preference => {
            if (active && preference && ["light", "dark", "system"].includes(preference) &&
                localStorage.getItem("theme") === savedAtMount && preference !== savedAtMount) setTheme(preference);
        }).catch(() => {});
        return () => { active = false; };
    }, [setTheme]);
    return null;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    return (
        <NextThemesProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
        >
            <DesktopThemeRestore />
            <QueryProvider>{children}</QueryProvider>
        </NextThemesProvider>
    );
}
