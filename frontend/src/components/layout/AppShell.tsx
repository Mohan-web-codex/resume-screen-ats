"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileCheck2,
  FileEdit,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Plus,
  ScanEye,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import { safeErrorMessage, syncCareerProfile } from "@/lib/apiClient";
import { OPEN_ANALYZE_MODAL_EVENT, resolveActiveResumeId } from "@/lib/navigation";
import { profileCompleteness } from "@/lib/profileCompleteness";
import { useCareerProfile } from "@/lib/profileStore";
import { useAppSettings } from "@/lib/settingsStore";
import { AnalyzeResumeModal } from "./AnalyzeResumeModal";
import { useToast } from "./ToastProvider";

type WorkspaceNavKey =
  | "dashboard"
  | "analyzer"
  | "report"
  | "builder"
  | "interview"
  | "roadmap"
  | "activity"
  | "settings";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [analyzeModalOpen, setAnalyzeModalOpen] = useState(false);
  const [preparingPath, setPreparingPath] = useState<string | null>(null);

  const isLanding = pathname === "/";
  const isProfile = pathname === "/profile";
  const showSidebarShell = !isLanding && !isProfile && career.loaded && career.isCompleted && Boolean(career.profile);

  const routeResumeId = pathname.match(/^\/workspace\/([^/]+)/u)?.[1];
  const activeResumeId = routeResumeId || resolveActiveResumeId(career.profile, settings.ownedResumeIds);
  const completeness = career.profile ? profileCompleteness(career.profile) : 0;
  const profileName = career.profile?.personal.fullName.trim() || "Career Profile";
  const initials = profileName
    .split(/\s+/u)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "RS";

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const openModal = () => setAnalyzeModalOpen(true);
    window.addEventListener(OPEN_ANALYZE_MODAL_EVENT, openModal);
    return () => window.removeEventListener(OPEN_ANALYZE_MODAL_EVENT, openModal);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && mobileOpen) setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function navigateToWorkspace(subpath: string) {
    setMobileOpen(false);
    if (activeResumeId) {
      router.push(`/workspace/${activeResumeId}${subpath}`);
      return;
    }
    if (!career.profile || career.isLocked) {
      toast(career.isLocked ? "Unlock your career profile in Settings first." : "Complete your career profile first.", "info");
      router.push(career.isLocked ? "/settings" : "/profile");
      return;
    }
    setPreparingPath(subpath);
    toast("Preparing your ATS workspace…", "info");
    try {
      const result = await syncCareerProfile(career.profile);
      career.saveProfile({ ...result.profile, linkedResumeId: result.resumeId });
      router.push(`/workspace/${result.resumeId}${subpath}`);
    } catch (cause) {
      toast(safeErrorMessage(cause, "Could not prepare workspace."), "error");
    } finally {
      setPreparingPath(null);
    }
  }

  function isActive(key: WorkspaceNavKey): boolean {
    if (key === "dashboard") return pathname === "/home" || pathname === "/dashboard";
    if (key === "builder") return pathname.startsWith("/creator") || pathname.startsWith("/resume-creator");
    if (key === "activity") return pathname === "/activity";
    if (key === "settings") return pathname === "/settings";
    if (key === "report") return pathname.includes("/report");
    if (key === "interview") return pathname.includes("/interview");
    if (key === "roadmap") return pathname.includes("/dream-job");
    if (key === "analyzer") {
      return (
        pathname.startsWith("/workspace/") &&
        !pathname.includes("/report") &&
        !pathname.includes("/interview") &&
        !pathname.includes("/dream-job")
      );
    }
    return false;
  }

  const pageLabel = (() => {
    if (pathname === "/home" || pathname === "/dashboard") return "Dashboard";
    if (pathname.startsWith("/creator") || pathname.startsWith("/resume-creator")) return "5-Stage Resume Builder";
    if (pathname.includes("/report")) return "Resume Intelligence Report";
    if (pathname.includes("/interview")) return "Mock Interview Quiz";
    if (pathname.includes("/dream-job")) return "Skills Roadmap & Role Matcher";
    if (pathname.includes("/xray")) return "ATS X-Ray";
    if (pathname.includes("/scan")) return "6-Second Recruiter Scan";
    if (pathname.includes("/rewriter")) return "Bullet Upgrader";
    if (pathname.startsWith("/workspace/")) return "ATS Resume Analyzer";
    if (pathname === "/activity") return "Recent Activity";
    if (pathname === "/settings") return "Settings & Privacy";
    return "Workspace";
  })();

  if (isLanding) {
    return (
      <>
        {children}
        <AnalyzeResumeModal open={analyzeModalOpen} onClose={() => setAnalyzeModalOpen(false)} />
      </>
    );
  }

  if (isProfile) {
    return (
      <>
        <header className="onboarding-topbar">
          <Link className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[#1F1F1F]" href="/">
            <span className="sidebar-brand-mark">
              <FileCheck2 size={18} />
            </span>
            <span>ResumeScreen</span>
          </Link>
          <div className="flex items-center gap-3">
            {career.isCompleted ? (
              <Link className="button text-xs" href="/home">
                <ChevronLeft size={14} />
                Back to Dashboard
              </Link>
            ) : (
              <span className="pill pill-green">
                <ShieldCheck size={14} />
                Browser-Only Profile
              </span>
            )}
          </div>
        </header>
        {children}
        <AnalyzeResumeModal open={analyzeModalOpen} onClose={() => setAnalyzeModalOpen(false)} />
      </>
    );
  }

  if (!showSidebarShell) {
    return <>{children}</>;
  }

  const navItems: Array<{
    key: WorkspaceNavKey;
    label: string;
    icon: typeof LayoutDashboard;
    href?: string;
    workspaceSubpath?: string;
  }> = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/home" },
    { key: "analyzer", label: "ATS Analyzer", icon: ScanEye, workspaceSubpath: "" },
    { key: "report", label: "Resume Report", icon: BarChart3, workspaceSubpath: "/report" },
    { key: "builder", label: "Resume Builder", icon: FileEdit, href: "/creator" },
    { key: "interview", label: "Mock Interview", icon: MessageSquareText, workspaceSubpath: "/interview" },
    { key: "roadmap", label: "Skills Roadmap", icon: Compass, workspaceSubpath: "/dream-job" },
    { key: "activity", label: "Activity", icon: Activity, href: "/activity" },
    { key: "settings", label: "Settings", icon: Settings2, href: "/settings" },
  ];

  return (
    <div className="app-shell">
      {mobileOpen && (
        <button
          aria-label="Close navigation drawer"
          className="mobile-drawer-backdrop"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}

      <aside
        aria-label="Workspace navigation"
        className={`app-sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
      >
        <div className="sidebar-brand-row">
          <Link className="sidebar-brand" href="/home" onClick={() => setMobileOpen(false)}>
            <span className="sidebar-brand-mark">
              <FileCheck2 size={18} />
            </span>
            {!collapsed && <span className="truncate">ResumeScreen</span>}
          </Link>
          <button
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="sidebar-collapse-btn"
            onClick={() => setCollapsed((value) => !value)}
            type="button"
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
          <button
            aria-label="Close sidebar"
            className="sidebar-mobile-close-btn"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <X size={15} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {!collapsed && <span className="sidebar-section-label">Workspace</span>}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.key);
            if (item.href) {
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={`sidebar-link ${active ? "active" : ""}`}
                  href={item.href}
                  key={item.key}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                >
                  <Icon size={18} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            }
            const subpath = item.workspaceSubpath ?? "";
            const busyHere = preparingPath === subpath;
            return (
              <button
                aria-current={active ? "page" : undefined}
                className={`sidebar-link ${active ? "active" : ""}`}
                disabled={preparingPath !== null}
                key={item.key}
                onClick={() => void navigateToWorkspace(subpath)}
                title={collapsed ? item.label : undefined}
                type="button"
              >
                <Icon size={18} />
                {!collapsed && <span className="truncate">{busyHere ? "Preparing…" : item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed ? (
          <div className="sidebar-privacy-card">
            <div className="sidebar-privacy-head">
              <span className="sidebar-privacy-icon">
                <ShieldCheck size={15} />
              </span>
              <span>Local Privacy Shield</span>
            </div>
            <p className="sidebar-privacy-meta">
              {career.pinEnabled ? "SHA-256 PIN lock active" : "Browser-only storage active"} ·{" "}
              <strong className="tabular-nums text-white">{completeness}%</strong> profile complete
            </p>
            <div className="sidebar-privacy-bar" aria-label={`Profile completeness ${completeness}%`}>
              <div style={{ width: `${completeness}%` }} />
            </div>
            <Link className="sidebar-privacy-link" href="/profile" onClick={() => setMobileOpen(false)}>
              Edit Profile
            </Link>
          </div>
        ) : (
          <Link
            aria-label="Edit Profile"
            className="sidebar-link mt-auto"
            href="/profile"
            onClick={() => setMobileOpen(false)}
            title={`Local Privacy Shield · ${completeness}% Profile`}
          >
            <ShieldCheck className="text-[#37BB40]" size={18} />
          </Link>
        )}
      </aside>

      <div className="app-main-column">
        <header className="app-topbar no-print">
          <div className="app-topbar-left">
            <button
              aria-label="Open navigation menu"
              className="mobile-drawer-toggle"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <Menu size={18} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#1F1F1F]">{pageLabel}</p>
            </div>
          </div>

          <div className="app-topbar-actions">
            <button
              className="button button-primary min-h-9 px-3 py-1.5 text-xs"
              onClick={() => setAnalyzeModalOpen(true)}
              type="button"
            >
              <Plus size={15} />
              <span>Analyze Resume</span>
            </button>
            <Link className="topbar-profile-pill" href="/profile" title="Edit Career Profile">
              <span className="topbar-avatar">{initials}</span>
              <span className="topbar-profile-name truncate">{profileName}</span>
            </Link>
          </div>
        </header>

        <div className="flex-1 min-w-0">{children}</div>
      </div>

      <AnalyzeResumeModal open={analyzeModalOpen} onClose={() => setAnalyzeModalOpen(false)} />
    </div>
  );
}
