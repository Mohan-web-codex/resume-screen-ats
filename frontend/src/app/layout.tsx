import type { Metadata } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ProfileGate } from "@/components/layout/ProfileGate";
import { ToastProvider } from "@/components/layout/ToastProvider";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-sans",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "ResumeScreen — ATS & Career Intelligence",
  description: "A private, local-first workspace for ATS resume analysis, career intelligence reporting, role matching, and resume building.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html className={`${plusJakarta.variable} ${ibmPlexMono.variable}`} data-scroll-behavior="smooth" lang="en">
      <body>
        <ToastProvider>
          <ProfileGate>
            <AppShell>{children}</AppShell>
          </ProfileGate>
        </ToastProvider>
      </body>
    </html>
  );
}
