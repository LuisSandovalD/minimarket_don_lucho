import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from "react";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string | { pathname?: string; query?: Record<string, string> }; replace?: boolean };

function hrefOf(value: Props["href"]) {
  if (typeof value === "string") return value;
  const query = new URLSearchParams(value.query ?? {}).toString();
  return `${value.pathname ?? "/"}${query ? `?${query}` : ""}`;
}

const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, replace, onClick, target, ...props }, ref) {
  const url = hrefOf(href);
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history[replace ? "replaceState" : "pushState"]({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  return <a {...props} ref={ref} href={url} target={target} onClick={navigate} />;
});

export default Link;
