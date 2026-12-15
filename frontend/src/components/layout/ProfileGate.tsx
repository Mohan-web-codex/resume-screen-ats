"use client";

import { useEffect } from "react";
import { useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCareerProfile } from "@/lib/profileStore";
import { useToast } from "./ToastProvider";

function isProtectedRoute(pathname: string): boolean {
  return pathname === "/home" ||
    pathname === "/dashboard" ||
    pathname === "/profile/edit" ||
    pathname === "/ats" ||
    pathname === "/creator" ||
    pathname === "/resume-creator" ||
    pathname.startsWith("/workspace/") ||
    pathname === "/activity" ||
    pathname === "/settings";
}

export function ProfileGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const career = useCareerProfile();
  const { toast } = useToast();
  const protectedRoute = isProtectedRoute(pathname);
  const prompted = useRef(false);

  useEffect(() => {
    if (!protectedRoute || !career.loaded || career.isCompleted) {
      prompted.current = false;
      return;
    }
    if (!prompted.current) {
      toast("Complete your career profile to unlock your workspace.", "info");
      prompted.current = true;
    }
    router.replace("/profile");
  }, [career.isCompleted, career.loaded, protectedRoute, router, toast]);

  if (protectedRoute && (!career.loaded || !career.isCompleted)) return null;
  return children;
}
