import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "com.donlucho.minimarket",
  appName: "Minimarket Don Lucho",
  webDir: ".capacitor-web",
  plugins: {
    CapacitorHttp: { enabled: true },
  },
  ...(serverUrl
    ? {
        server: {
          url: serverUrl,
          cleartext: /^http:\/\//i.test(serverUrl),
        },
      }
    : {}),
};

export default config;
