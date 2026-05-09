import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DemoWalletBar } from "@/components/demo-wallet-bar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_NAME = "ShadowPay";
const SITE_TITLE = "ShadowPay — Confidential Onchain Payroll on Zama FHEVM";
const SITE_DESCRIPTION =
  "Encrypted salary streams that satisfy auditors. Built on Zama's Fully Homomorphic Encryption Virtual Machine.";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://shadowpay.local";

export const metadata: Metadata = {
  title: {
    default: SITE_TITLE,
    template: "%s · ShadowPay",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: "ShadowPay" }],
  keywords: [
    "Zama",
    "FHEVM",
    "FHE",
    "Confidential",
    "Payroll",
    "ERC-7984",
    "cUSDT",
    "Sepolia",
    "Onchain",
    "Privacy",
  ],
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    shortcut: ["/favicon-32.png"],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    creator: "@zama_fhe",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5EFE0" },
    { media: "(prefers-color-scheme: dark)", color: "#F5EFE0" },
  ],
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // `suppressHydrationWarning` silences benign mismatches caused by IDE
  // dev tooling (e.g. Cursor's `data-cursor-ref`) and browser extensions
  // injecting attributes between SSR and hydration. It only suppresses
  // the warning on `<html>` / `<body>` themselves — child mismatches
  // are scrubbed by `<StripIdeAttributes />` below before React hydrates.
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="min-h-full flex flex-col bg-[var(--bg)] text-[var(--text-1)]"
        suppressHydrationWarning
      >
        <StripIdeAttributes />
        <Providers>
          <SiteHeader />
          <main className="flex-1 w-full">{children}</main>
          <SiteFooter />
          <DemoWalletBar />
        </Providers>
      </body>
    </html>
  );
}

/**
 * Cursor's IDE browser injects `data-cursor-ref="..."` attributes into the
 * SSR HTML so its snapshot tool can target elements. Those attributes are
 * absent from the React tree on the client which trips the hydration
 * mismatch dialog and obscures real bugs during recording sessions. This
 * tiny inline script strips them BEFORE `next/script` runs hydration so
 * React sees a clean DOM. Production builds still ship a SSR/CSR-identical
 * tree because Cursor's attributes only exist when the IDE proxy is in
 * the loop.
 */
function StripIdeAttributes() {
  return (
    <script
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{
        __html: `(function(){try{var n=document.querySelectorAll('[data-cursor-ref]');for(var i=0;i<n.length;i++){n[i].removeAttribute('data-cursor-ref');}}catch(e){}})();`,
      }}
    />
  );
}
