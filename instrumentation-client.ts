// Client-side Sentry initialization (Next.js 15+ canonical entry).
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { isSentryEnabled } from "@/lib/sentry/is-sentry-enabled";

const sentryEnabled = isSentryEnabled();

if (sentryEnabled) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

    // Amostragem reduzida para evitar burst e 429 no túnel /monitoring.
    tracesSampleRate: 0.05,

    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0.25,

    enableLogs: false,
    sendDefaultPii: true,
  });

  // Replay carregado de forma lazy apenas para erros (replaysOnErrorSampleRate).
  void Sentry.lazyLoadIntegration("replayIntegration")
    .then((replayIntegration) => {
      Sentry.addIntegration(replayIntegration());
    })
    .catch(() => {
      // Falha ao carregar o replay não deve impactar a aplicação.
    });
}

export const onRouterTransitionStart = sentryEnabled
  ? Sentry.captureRouterTransitionStart
  : () => undefined;
