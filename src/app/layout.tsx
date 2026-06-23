import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { ServiceWorkerRegistrar } from "@/components/service-worker-registrar";
import { AchievementNotifier } from "@/components/achievement-notifier";
import { AchievementChecker } from "@/components/achievement-checker";
import { OnboardingHint } from "@/components/onboarding-hint";
import { ConfettiCanvas } from "@/components/confetti-canvas";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "1С:Профессионал — Бухгалтерия 8 · Тренажёр",
  description:
    "Веб-тренажёр для подготовки к экзамену 1С:Профессионал по Бухгалтерии 8. 780 билетов, интервальное повторение (SM-2), работа над ошибками, избранное, мнемотехники, логика, учебник, карта тем, синхронизация прогресса через токен.",
  keywords: [
    "1С",
    "1С:Профессионал",
    "Бухгалтерия 8",
    "тренажёр",
    "экзамен",
    "SM-2",
    "интервальное повторение",
    "Anki",
  ],
  authors: [{ name: "Super Z (GLM)" }],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.svg", sizes: "192x192", type: "image/svg+xml" },
      { url: "/icon-512.svg", sizes: "512x512", type: "image/svg+xml" },
    ],
    apple: "/icon-192.svg",
  },
  appleWebApp: {
    capable: true,
    title: "1С:Профессионал",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "1С:Профессионал — Бухгалтерия 8 · Тренажёр",
    description:
      "780 билетов с ответами, мнемотехники, логика, учебник по 14 разделам и синхронизация прогресса.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "1С:Профессионал — Бухгалтерия 8 · Тренажёр",
    description:
      "780 билетов, SM-2, ошибки, избранное, мнемотехники, логика, учебник, карта тем.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#7c3aed" },
    { media: "(prefers-color-scheme: dark)", color: "#5b21b6" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster />
          <SonnerToaster position="top-center" richColors closeButton />
          <ServiceWorkerRegistrar />
          <AchievementChecker />
          <AchievementNotifier />
          <OnboardingHint />
          <ConfettiCanvas />
        </ThemeProvider>
      </body>
    </html>
  );
}
