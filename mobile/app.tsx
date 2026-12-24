import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { AppNavigation } from "@/components/layout/app-navigation";
import { MobileLogin } from "./components/login";
import { MobileDashboard, MobileFinance, MobileInventory, MobileManagement, MobileOnlineModule, MobileOperations, MobilePos, MobileProducts, MobileReports, MobileResource, MobileSettingsPage, MobileSyncBar } from "./components/modules";
import { bootstrap, installFetchAdapter } from "./platform/api";
import { getRows, initializeStore, sessionStore } from "./platform/store";
import type { MobileSession } from "./types";

installFetchAdapter();

function currentPath() { return window.location.pathname === "/" || window.location.pathname === "/login" ? "/dashboard" : window.location.pathname; }

function RoutedModule({ path, session }: { path: string; session: MobileSession }) {
  if (path === "/dashboard") return <MobileDashboard user={session.user} />;
  if (path === "/products") return <MobileProducts />;
  if (path === "/pos" || path === "/sales/new") return <MobilePos user={session.user} />;
  if (["/sales", "/purchases", "/expenses", "/cash", "/credits", "/audit", "/manage/users"].includes(path)) return <MobileResource path={path} />;
  if (path === "/inventory") return <MobileInventory />;
  if (path === "/finance") return <MobileFinance />;
  if (path === "/management") return <MobileManagement />;
  if (path === "/operations") return <MobileOperations user={session.user} />;
  if (path === "/reports") return <MobileReports />;
  if (path === "/settings") return <MobileSettingsPage />;
  if (path === "/security") return <MobileSettingsPage security />;
  return <MobileOnlineModule path={path} />;
}

export function App() {
  const [session, setSession] = useState<MobileSession | null | undefined>(undefined);
  const [path, setPath] = useState(currentPath());
  const [cashOpen, setCashOpen] = useState(false);
  useEffect(() => {
    void initializeStore().then(() => sessionStore.get()).then(setSession);
    const route = () => setPath(currentPath());
    const data = () => void getRows("settings").then(rows => setCashOpen(Boolean(rows[0]?.cashOpen)));
    window.addEventListener("popstate", route); window.addEventListener("mdl:data", data); data();
    return () => { window.removeEventListener("popstate", route); window.removeEventListener("mdl:data", data); };
  }, []);
  async function authenticated(value: MobileSession) {
    setSession(value);
    window.history.replaceState({}, "", "/dashboard"); setPath("/dashboard");
    try { await bootstrap(); } catch { /* Existing SQLite data keeps the app usable offline. */ }
  }
  if (session === undefined) return <div className="grid min-h-svh place-items-center bg-background text-sm text-muted-foreground">Abriendo datos locales…</div>;
  return <ThemeProvider>{session ? <AppNavigation user={session.user} cashOpen={cashOpen}><MobileSyncBar /><RoutedModule path={path} session={session} /></AppNavigation> : <MobileLogin onLogin={authenticated} />}<Toaster richColors position="top-right" /></ThemeProvider>;
}
