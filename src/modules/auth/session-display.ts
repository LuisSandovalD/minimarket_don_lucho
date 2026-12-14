export function describeSession(userAgent: string | null) {
  const ua = userAgent ?? "";
  const device = /iPhone/i.test(ua) ? "iPhone"
    : /iPad/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua)) ? "iPad"
    : /Android/i.test(ua) ? "Android"
    : /Windows/i.test(ua) ? "Windows"
    : /Macintosh|Mac OS X/i.test(ua) ? "macOS"
    : /Linux/i.test(ua) ? "Linux"
    : "Dispositivo desconocido";
  const browser = /Edg(?:e|A|iOS)?\//i.test(ua) ? "Microsoft Edge"
    : /OPR\/|Opera/i.test(ua) ? "Opera"
    : /SamsungBrowser\//i.test(ua) ? "Samsung Internet"
    : /Firefox\/|FxiOS\//i.test(ua) ? "Firefox"
    : /Chrome\/|CriOS\//i.test(ua) ? "Google Chrome"
    : /Safari\//i.test(ua) ? "Safari"
    : "Navegador desconocido";
  return { device, browser, mobile: /iPhone|iPad|Android|Mobile/i.test(ua) };
}
