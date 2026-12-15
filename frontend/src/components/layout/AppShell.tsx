"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  FileCheck2,
  FileEdit,
  FileUp,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  ScanEye,
  Settings2,
  ShieldCheck,
  WandSparkles,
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
  | "xray"
  | "scan"
  | "rewriter"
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
  const isOnboarding = pathname === "/profile";
  const showSidebarShell = !isLanding && !isOnboarding && career.loaded && career.isCompleted && Boolean(career.profile);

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

  useEffect(() => {
    if (!showSidebarShell || !activeResumeId) return;
    const subpaths = ["", "/report", "/xray", "/scan", "/rewriter", "/dream-job", "/interview"];
    for (const sub of subpaths) {
      router.prefetch(`/workspace/${activeResumeId}${sub}`);
    }
  }, [activeResumeId, router, showSidebarShell]);

  const navigateToWorkspace = useCallback(async (subpath: string) => {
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
  }, [activeResumeId, career, router, toast]);

  function isActive(key: WorkspaceNavKey): boolean {
    if (key === "dashboard") return pathname === "/home" || pathname === "/dashboard";
    if (key === "builder") return pathname.startsWith("/creator") || pathname.startsWith("/resume-creator");
    if (key === "activity") return pathname === "/activity";
    if (key === "settings") return pathname === "/settings";
    if (key === "report") return pathname.includes("/report");
    if (key === "xray") return pathname.includes("/xray");
    if (key === "scan") return pathname.includes("/scan");
    if (key === "rewriter") return pathname.includes("/rewriter");
    if (key === "interview") return pathname.includes("/interview");
    if (key === "roadmap") return pathname.includes("/dream-job");
    if (key === "analyzer") {
      return (
        pathname.startsWith("/workspace/") &&
        !pathname.includes("/report") &&
        !pathname.includes("/xray") &&
        !pathname.includes("/scan") &&
        !pathname.includes("/rewriter") &&
        !pathname.includes("/interview") &&
        !pathname.includes("/dream-job")
      );
    }
    return false;
  }

  const pageLabel = (() => {
    if (pathname === "/home" || pathname === "/dashboard") return "Dashboard";
    if (pathname === "/profile/edit") return "Edit Profile";
    if (pathname.startsWith("/creator") || pathname.startsWith("/resume-creator")) return "5-Stage Resume Builder";
    if (pathname.includes("/report")) return "Resume Intelligence Report";
    if (pathname.includes("/interview")) return "Mock Interview Quiz";
    if (pathname.includes("/dream-job")) return "Skills & Role Matcher";
    if (pathname.includes("/xray")) return "ATS X-Ray";
    if (pathname.includes("/scan")) return "6-Second Recruiter Scan";
    if (pathname.includes("/rewriter")) return "Bullet Upgrader";
    if (pathname.startsWith("/workspace/")) return "ATS Score & Overview";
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

  if (isOnboarding) {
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

  const workspaceNavItems: Array<{
    key: WorkspaceNavKey;
    label: string;
    icon: typeof LayoutDashboard;
    href: string;
  }> = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
    { key: "builder", label: "Resume Builder", icon: FileEdit, href: "/resume-creator" },
    { key: "activity", label: "Activity", icon: Activity, href: "/activity" },
    { key: "settings", label: "Settings", icon: Settings2, href: "/settings" },
  ];

  const analyzerNavItems: Array<{
    key: WorkspaceNavKey;
    label: string;
    icon: typeof LayoutDashboard;
    workspaceSubpath: string;
  }> = [
    { key: "analyzer", label: "ATS Score & Overview", icon: ScanEye, workspaceSubpath: "" },
    { key: "report", label: "Resume Report", icon: BarChart3, workspaceSubpath: "/report" },
    { key: "xray", label: "ATS X-Ray", icon: FileCheck2, workspaceSubpath: "/xray" },
    { key: "scan", label: "6-Second Scan", icon: Eye, workspaceSubpath: "/scan" },
    { key: "rewriter", label: "Bullet Upgrader", icon: WandSparkles, workspaceSubpath: "/rewriter" },
    { key: "roadmap", label: "Skills & Role Matcher", icon: Compass, workspaceSubpath: "/dream-job" },
    { key: "interview", label: "Mock Interview", icon: MessageSquareText, workspaceSubpath: "/interview" },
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
          <Link className="sidebar-brand" href="/dashboard" onClick={() => setMobileOpen(false)}>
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
          {workspaceNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.key);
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
          })}

          {!collapsed && <span className="sidebar-section-label mt-3">ATS Analyzer</span>}
          {analyzerNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.key);
            const busyHere = preparingPath === item.workspaceSubpath;
            return (
              <button
                aria-current={active ? "page" : undefined}
                className={`sidebar-link ${active ? "active" : ""}`}
                disabled={preparingPath !== null}
                key={item.key}
                onClick={() => void navigateToWorkspace(item.workspaceSubpath)}
                title={collapsed ? item.label : undefined}
                type="button"
              >
                <Icon size={18} />
                {!collapsed && <span className="truncate">{busyHere ? "Preparing…" : item.label}</span>}
              </button>
            );
          })}

          <button
            className="sidebar-link mt-1 text-[#A9A9A9] hover:text-white"
            onClick={() => {
              setMobileOpen(false);
              setAnalyzeModalOpen(true);
            }}
            title={collapsed ? "Upload or Switch Resume" : undefined}
            type="button"
          >
            <FileUp size={18} />
            {!collapsed && <span className="truncate">Upload / Switch Resume</span>}
          </button>
        </nav>

        {!collapsed ? (
          <div className="mt-auto border-t border-[#334155] pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#CBD5E1]">
                  <span>Profile</span>
                  <span className="tabular-nums text-white">{completeness}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#334155]" aria-label={`Profile completeness ${completeness}%`}>
                  <div className="h-full rounded-full bg-[#057642]" style={{ width: `${completeness}%` }} />
                </div>
              </div>
              <Link
                className="shrink-0 rounded-lg border border-[#475569] bg-[#1F2937] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-[#0A66C2]"
                href="/profile/edit"
                onClick={() => setMobileOpen(false)}
              >
                Edit Profile
              </Link>
            </div>
          </div>
        ) : (
          <Link
            aria-label="Edit Profile"
            className="sidebar-link mt-auto"
            href="/profile/edit"
            onClick={() => setMobileOpen(false)}
            title={`${completeness}% Profile Complete · Edit Profile`}
          >
            <ShieldCheck className="text-[#057642]" size={18} />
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
            <Link className="sidebar-brand-mark lg:hidden" href="/dashboard" aria-label="ResumeScreen Dashboard">
              <FileCheck2 size={16} />
            </Link>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#111827]">{pageLabel}</p>
            </div>
          </div>

          <div className="app-topbar-actions">
            <Link className="topbar-profile-pill" href="/profile/edit" title="Edit Career Profile">
              {career.profile?.personal.photoUrl ? (
                <img
                  alt={profileName}
                  className="h-7 w-7 rounded-full object-cover"
                  src={career.profile.personal.photoUrl}
                />
              ) : (
                <span className="topbar-avatar">{initials}</span>
              )}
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
