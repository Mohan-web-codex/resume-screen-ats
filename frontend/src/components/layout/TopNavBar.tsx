"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FileText, Menu, Settings2, X } from "lucide-react";
import { safeErrorMessage, syncCareerProfile } from "@/lib/apiClient";
import { useAppSettings } from "@/lib/settingsStore";
import { useCareerProfile } from "@/lib/profileStore";
import { PICK_RESUME_EVENT, resolveActiveResumeId } from "@/lib/navigation";
import { profileCompleteness } from "@/lib/profileCompleteness";
import { useToast } from "./ToastProvider";

export function TopNavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const settings = useAppSettings();
  const career = useCareerProfile();
  const { toast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const menuWasOpen = useRef(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) navRef.current?.querySelector<HTMLElement>("a, button:not(:disabled)")?.focus();
    else if (menuWasOpen.current) menuButtonRef.current?.focus();
    menuWasOpen.current = menuOpen;
  }, [menuOpen]);

  const onboarding = pathname === "/profile" && !career.isCompleted;
  const landing = pathname === "/";
  const showWorkspaceNav = career.isCompleted && Boolean(career.profile) && !landing;
  const routeResumeId = pathname.match(/^\/workspace\/([^/]+)/u)?.[1];
  const activeResumeId = routeResumeId || resolveActiveResumeId(career.profile, settings.ownedResumeIds);
  const completeness = career.profile ? profileCompleteness(career.profile) : 0;
  const profileName = career.profile?.personal.fullName.trim() || "Profile";

  function openResumePicker() {
    if (pathname === "/" || pathname === "/home" || pathname === "/profile") {
      window.dispatchEvent(new Event(PICK_RESUME_EVENT));
    } else {
      router.push("/home?upload=1");
    }
  }

  async function openWorkspace(path = "") {
    setMenuOpen(false);
    if (activeResumeId) {
      router.push(`/workspace/${activeResumeId}${path}`);
      return;
    }
    if (!career.profile || career.isLocked) {
      toast(career.isLocked ? "Unlock your career profile in Settings first." : "Create your career profile to prepare an ATS workspace.", "info");
      router.push(career.isLocked ? "/settings" : "/profile");
      return;
    }

    setPreparing(true);
    toast("Preparing your ATS workspace...", "info");
    try {
      const result = await syncCareerProfile(career.profile);
      career.saveProfile({ ...result.profile, linkedResumeId: result.resumeId });
      router.push(`/workspace/${result.resumeId}${path}`);
    } catch (cause) {
      const message = safeErrorMessage(cause);
      toast(message, "error");
    } finally {
      setPreparing(false);
    }
  }

  function workspaceAction(label: string, href: string, active: boolean, path: string) {
    const className = `top-nav-link ${active ? "top-nav-link-active" : ""}`;
    if (!activeResumeId) {
      return <button aria-current={active ? "page" : undefined} className={className} disabled={preparing} key={label} onClick={() => void openWorkspace(path)} type="button">{preparing ? "Preparing..." : label}</button>;
    }
    return <Link aria-current={active ? "page" : undefined} className={className} href={href} key={label} onClick={() => setMenuOpen(false)}>{label}</Link>;
  }

  return (
    <header className={`top-nav ${landing ? "landing-nav" : ""} ${onboarding ? "onboarding-nav" : ""}`}>
      <div className="top-nav-inner">
        <Link aria-label="ResumeScreen" className="brand" href="/">
          <span className="brand-mark"><FileText size={19} /></span><span>ResumeScreen</span>
        </Link>

        {showWorkspaceNav && (
          <>
            {menuOpen && <button aria-label="Close navigation" className="mobile-nav-backdrop" onClick={() => setMenuOpen(false)} type="button" />}
            <button aria-controls="primary-navigation" aria-expanded={menuOpen} aria-label={menuOpen ? "Close navigation" : "Open navigation"} className="mobile-menu-toggle" onClick={() => setMenuOpen((open) => !open)} ref={menuButtonRef} type="button">
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <nav
              aria-label="Main navigation"
              className={`top-nav-links ${menuOpen ? "nav-open" : ""}`}
              id="primary-navigation"
              onKeyDown={(event) => {
                if (event.key !== "Tab") return;
                const items = Array.from(navRef.current?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)") ?? []);
                const first = items[0];
                const last = items[items.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first?.focus();
                }
              }}
              ref={navRef}
            >
              <Link aria-current={pathname === "/home" ? "page" : undefined} className={`top-nav-link ${pathname === "/home" ? "top-nav-link-active" : ""}`} href="/home" onClick={() => setMenuOpen(false)}>Dashboard</Link>
              {workspaceAction("ATS Analyzer", activeResumeId ? `/workspace/${activeResumeId}` : "", pathname.startsWith("/workspace/") && !pathname.includes("/dream-job") && !pathname.includes("/interview"), "")}
              <Link aria-current={pathname.startsWith("/creator") ? "page" : undefined} className={`top-nav-link ${pathname.startsWith("/creator") ? "top-nav-link-active" : ""}`} href="/creator" onClick={() => setMenuOpen(false)}>Resume Creator</Link>
              {workspaceAction("Skills & Interview", activeResumeId ? `/workspace/${activeResumeId}/dream-job` : "", pathname.includes("/dream-job") || pathname.includes("/interview"), "/dream-job")}
              <Link aria-current={pathname === "/activity" ? "page" : undefined} className={`top-nav-link ${pathname === "/activity" ? "top-nav-link-active" : ""}`} href="/activity" onClick={() => setMenuOpen(false)}>Activity</Link>
            </nav>
            <div className="top-nav-actions">
              <Link aria-label={`Career profile, ${completeness}% complete`} className="profile-status" href="/profile">
                <span>{profileName}<small className="profile-completeness"> · {completeness}%</small></span>
              </Link>
              <Link aria-label="Settings" className="settings-nav-button" href="/settings"><Settings2 size={18} /></Link>
              <button className="button button-primary nav-primary" disabled={preparing} onClick={openResumePicker} type="button">{preparing ? "Preparing..." : "+ Upload"}</button>
            </div>
          </>
        )}

        {!showWorkspaceNav && (
          <div className="top-nav-actions">
            {landing && <Link className="button button-primary nav-create-profile" href="/profile">Create Profile</Link>}
            {landing && <button className="button" onClick={openResumePicker} type="button">Auto-Fill from Resume</button>}
          </div>
        )}
      </div>
    </header>
  );
}
