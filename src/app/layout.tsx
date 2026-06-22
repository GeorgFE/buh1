import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/theme-provider";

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
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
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
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
