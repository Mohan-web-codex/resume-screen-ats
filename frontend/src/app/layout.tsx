import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ProfileGate } from "@/components/layout/ProfileGate";
import { ToastProvider } from "@/components/layout/ToastProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResumeScreen — ATS & Career Intelligence",
  description: "A private, local-first workspace for ATS resume analysis, career intelligence reporting, role matching, and resume building.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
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
