import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import { getActor } from "@/server/auth/session";
import { authMode } from "@/server/auth/config";
import { LiveUpdates } from "@/components/shared/live-updates";
import "./globals.css";

const satoshi = localFont({
  src: [
    { path: "../fonts/Satoshi-400.woff2", weight: "400" },
    { path: "../fonts/Satoshi-500.woff2", weight: "500" },
    { path: "../fonts/Satoshi-700.woff2", weight: "700" },
    { path: "../fonts/Satoshi-900.woff2", weight: "900" },
  ],
  variable: "--font-satoshi",
  display: "swap",
});

const clash = localFont({
  src: [
    { path: "../fonts/ClashDisplay-600.woff2", weight: "600" },
    { path: "../fonts/ClashDisplay-700.woff2", weight: "700" },
  ],
  variable: "--font-clash",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Grabbit Campus — campus food, zero unnecessary waiting", template: "%s · Grabbit Campus" },
  description: "Independent concept prototype for the Swiggy Innovation Challenge: scheduled campus pickup, QR collection and campus delivery for DTU. Not an official Swiggy service.",
  applicationName: "Grabbit Campus",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FF6A13",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const actor = await getActor();
  return (
    <html lang="en-IN" className={`${satoshi.variable} ${clash.variable}`}>
      <body className="min-h-dvh">
        {children}
        <Toaster position="top-center" richColors closeButton toastOptions={{ className: "font-sans" }} />
        {actor ? (
          <LiveUpdates
            userId={actor.id}
            supabaseUrl={authMode() === "supabase" ? process.env.NEXT_PUBLIC_SUPABASE_URL : undefined}
            supabaseAnonKey={authMode() === "supabase" ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY : undefined}
          />
        ) : null}
      </body>
    </html>
  );
}
