"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RainbowKitProvider, darkTheme } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";
import { WagmiProvider } from "wagmi";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { wagmiConfig } from "@/lib/wagmi";

/**
 * Client-side provider tree.
 *
 *  WagmiProvider → QueryClientProvider → RainbowKitProvider → Toaster
 *
 *  We do NOT mount the Zama relayer SDK as a provider — it is loaded
 *  lazily from `@/lib/zama` whenever a feature first needs it. This keeps
 *  the WASM bundle out of the initial page load and avoids SSR issues.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false },
        },
      }),
  );

  // Tell the relayer SDK to warm up its cache once the page is interactive
  // so the first encrypt/decrypt feels instant. Best-effort, never throws.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { getZamaInstance } = await import("@/lib/zama");
        await getZamaInstance();
        if (cancelled) return;
      } catch (e) {
        // SDK warmup is non-critical — surface the error in dev only.
        if (process.env.NODE_ENV === "development") console.warn("[zama] warmup failed", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          theme={darkTheme({
            accentColor: "#F59E0B",
            accentColorForeground: "#1A1100",
            borderRadius: "medium",
            fontStack: "system",
            overlayBlur: "small",
          })}
          modalSize="compact"
          appInfo={{ appName: "ShadowPay", learnMoreUrl: "https://docs.zama.ai" }}
        >
          {children}
          <Toaster
            theme="dark"
            position="top-right"
            toastOptions={{
              style: {
                background: "#0B1220",
                border: "1px solid #1F2A44",
                color: "#F8FAFC",
              },
            }}
          />
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
