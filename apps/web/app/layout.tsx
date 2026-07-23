"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import { MarketTicker } from "../components/MarketTicker";
import { LanguageProvider, useLanguage } from "../context/LanguageContext";
import { LanguageToggle } from "../components/LanguageToggle";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-ibm-plex-sans",
});

function FloatingNavbar() {
  const { t } = useLanguage();
  return (
    <nav className="navbar-floating" aria-label="Primary Navigation">
      <Link href="/" className="brand-pill">
        <span className="brand-icon-lime"></span>
        <span>VITO</span>
      </Link>

      <div className="nav-links-center">
        <Link href="/">{t("features")}</Link>
        <Link href="/browse">{t("browsePackages")}</Link>
        <Link href="/compare">{t("loanComparison")}</Link>
        <Link href="/advisor">{t("aiAdvisor")}</Link>
      </div>

      <div className="nav-actions" style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
        <LanguageToggle />
        <Link href="/compare" className="btn-pill-dark">
          {t("signIn")}
        </Link>
        <Link href="/advisor" className="btn-pill-lime">
          {t("talkToAi")}
        </Link>
      </div>
    </nav>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={ibmPlexSans.variable}>
      <body className={ibmPlexSans.className}>
        <LanguageProvider>
          <MarketTicker />
          <div className="page-shell">
            <FloatingNavbar />
            {children}
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}
