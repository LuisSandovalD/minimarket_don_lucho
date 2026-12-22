import type { Metadata } from "next";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

export const metadata: Metadata = {
    title: {
        default: "Minimarket Don Lucho",
        template: "%s | Minimarket Don Lucho"
    },
    description: "Sistema comercial integral para Minimarket Don Lucho",
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, statusBarStyle: "default", title: "Minimarket Don Lucho" }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="es" suppressHydrationWarning>
            <body className="min-h-svh overflow-x-hidden bg-background text-foreground antialiased">
                <ThemeProvider>
                    <div className="min-h-svh">
                        {children}
                    </div>

                    <Toaster richColors position="top-right" />
                    <PwaRegister />
                </ThemeProvider>
            </body>
        </html>
    );
}
