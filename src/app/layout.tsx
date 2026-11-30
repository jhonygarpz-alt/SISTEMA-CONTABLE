import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/client-ui";

export const metadata: Metadata = {
  title: { default: "Optima Dual Solutions · Sistema Contable, Fiscal y Legal", template: "%s · Optima Dual Solutions" },
  description: "Sistema Integral de Gestión Contable, Fiscal y Legal multiempresa",
  icons: { icon: "/icon.svg" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#084461", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body className="min-h-screen font-sans">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
