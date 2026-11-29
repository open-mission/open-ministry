import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { ServiceWorker } from "@/components/app/service-worker";
import { UploadThingSSR } from "@/components/app/uploadthing-ssr";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: {
    default: "OpenMinistry",
    template: "%s | OpenMinistry",
  },
  description:
    "Organize pessoas, departamentos, cultos e escalas da sua igreja em um só lugar.",
  applicationName: "OpenMinistry",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "OpenMinistry",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1f4e46",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={cn(
        "font-sans",
        geist.variable,
        fraunces.variable,
        jetbrainsMono.variable,
      )}
    >
      <body>
        <Suspense fallback={null}>
          <UploadThingSSR />
        </Suspense>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            <TooltipProvider>
              {children}
              <Toaster mobileOffset={{ bottom: 80 }} />
              <ServiceWorker />
            </TooltipProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
