import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const metadata: Metadata = {
  title: "Nvoice — Invoice & Payment Management",
  description:
    "Simple GST invoicing, customer receivables, vendor payables and payment reminders for Indian small businesses.",
  applicationName: "Nvoice",
  openGraph: {
    title: "Nvoice",
    description: "Simple GST invoicing, receivables and payables for Indian small businesses.",
    images: [{ url: "/brand/og-image.png", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", images: ["/brand/og-image.png"] },
  appleWebApp: { capable: true, title: "Nvoice", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#012F64",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="antialiased">
        {isSupabaseConfigured ? (
          <StoreProvider>{children}</StoreProvider>
        ) : (
          <main style={{ maxWidth: 560, margin: "15vh auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
            <h1 style={{ fontSize: 22, fontWeight: 600 }}>Connect Supabase to start Nvoice</h1>
            <p style={{ marginTop: 12, lineHeight: 1.5 }}>
              Create a <code>.env.local</code> file in the project root with your project&apos;s public keys
              (Supabase → Project settings → API), then restart <code>npm run dev</code>:
            </p>
            <pre style={{ marginTop: 12, padding: 12, background: "#f3f4f6", borderRadius: 8, overflow: "auto" }}>
{`NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...`}
            </pre>
            <p style={{ marginTop: 12 }}>Run <code>supabase/schema.sql</code> in the project&apos;s SQL editor first.</p>
          </main>
        )}
      </body>
    </html>
  );
}
