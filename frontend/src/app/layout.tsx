import type { Metadata } from "next";
import type { ReactNode } from "react";
import { TopNavBar } from "@/components/layout/TopNavBar";
import { ToastProvider } from "@/components/layout/ToastProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResumeScreen — Career Intelligence",
  description: "A private, browser-scoped workspace for resume analysis, role matching, and career profile building.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <TopNavBar />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
