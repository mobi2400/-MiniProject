import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";
import "./workspace.css";
import { AppFrame } from "../components/AppHeader";
import { currentAccountId } from "../lib/session";

const manrope = localFont({ src: "./fonts/manrope.ttf", variable: "--candidate-font", weight: "200 800", display: "swap" });

export const metadata: Metadata = {
  title: "CareerPilot | Prepare for your next role",
  description: "Compare your CV with a target job, practice specific skills, and build a revised CV backed by your experience.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const signedIn = Boolean(await currentAccountId());
  return (
    <html lang="en" className={manrope.variable} data-scroll-behavior="smooth">
      <body>
        <a href="#main-content" className="skip">
          Skip to main content
        </a>
        <AppFrame signedIn={signedIn}>{children}</AppFrame>
      </body>
    </html>
  );
}
