"use client";

import { useEffect } from "react";

type ClientConfig = { faroUrl: string | null; appName: string };

// Grafana Faro: JavaScript errors, Web Vitals and page views, sent from the browser straight to Grafana Cloud.
// Off unless FARO_URL is set for the running container. Loaded after the page, so it never delays rendering.
export function Faro() {
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch("/api/client-config");
      if (!res.ok || cancelled) return;
      const config = (await res.json()) as ClientConfig;
      if (!config.faroUrl) return;
      const { faro, getWebInstrumentations, initializeFaro } = await import("@grafana/faro-web-sdk");
      // faro.api exists before initialization too (a no-op one); config only after it.
      if (cancelled || faro.config) return;
      initializeFaro({
        url: config.faroUrl,
        app: { name: config.appName, environment: "production" },
        instrumentations: getWebInstrumentations({ captureConsole: false }),
      });
    })().catch(() => {
      // Telemetry must never break the page.
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
