import type { Metadata } from "next";
import type { ReactNode } from "react";
import { TopNavBar } from "@/components/layout/TopNavBar";
import { ProfileGate } from "@/components/layout/ProfileGate";
import { ToastProvider } from "@/components/layout/ToastProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResumeScreen — Career Intelligence",
  description: "A private, browser-scoped workspace for resume analysis, role matching, and career profile building.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <ToastProvider>
          <TopNavBar />
          <ProfileGate>{children}</ProfileGate>
        </ToastProvider>
      </body>
    </html>
  );
}
