import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Gestão de Casos — CVC",
  description: "Sistema de Gestão de Casos Operacionais — CVC",
  applicationName: "Aura",
  // iPhone: "Adicionar à Tela de Início" abre como app (ícone em app/apple-icon.png).
  appleWebApp: { capable: true, title: "Aura", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
};

// Aplica a classe "dark" antes da hidratação, direto no <html>, pra não
// piscar o tema errado — lê a preferência salva (ver theme-toggle.tsx) e,
// na primeira visita, cai para a preferência do sistema operacional.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("tema");var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
