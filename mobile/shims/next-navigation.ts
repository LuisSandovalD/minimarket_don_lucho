import { useEffect, useState } from "react";

function notify() { window.dispatchEvent(new PopStateEvent("popstate")); }

export function usePathname() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  return path;
}

export function useSearchParams() {
  const [search, setSearch] = useState(window.location.search);
  useEffect(() => {
    const update = () => setSearch(window.location.search);
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  return new URLSearchParams(search);
}

export function useParams() { return {}; }

export function useRouter() {
  return {
    push(href: string) { window.history.pushState({}, "", href); notify(); },
    replace(href: string) { window.history.replaceState({}, "", href); notify(); },
    back() { window.history.back(); },
    forward() { window.history.forward(); },
    refresh() { window.dispatchEvent(new Event("mdl:data")); },
    prefetch: async () => undefined,
  };
}

export function redirect(href: string): never {
  window.history.replaceState({}, "", href);
  notify();
  throw new Error(`Redirect: ${href}`);
}

export function notFound(): never { throw new Error("Página no encontrada"); }
