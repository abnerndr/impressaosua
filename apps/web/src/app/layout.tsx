import type { Metadata } from "next";
import { Manrope, Syne } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { QueryProvider } from "@/components/providers/query-provider";
import "./globals.css";

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Impressão Sua",
    template: "%s · Impressão Sua",
  },
  description:
    "Peças em impressão 3D sob encomenda — colecionáveis autorais e catálogo pronto.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className={`${syne.variable} ${manrope.variable} antialiased`}>
        <QueryProvider>
          <div className="site-shell">
            <SiteHeader />
            <div className="site-shell__main">{children}</div>
            <SiteFooter />
          </div>
        </QueryProvider>
      </body>
    </html>
  );
}
