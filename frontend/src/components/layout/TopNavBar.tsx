"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Activity, BriefcaseBusiness, FileCheck2, FileText, Home, Layers3,
  Menu, MessageSquareText, PenTool, Search, Settings2, ShieldCheck, X,
} from "lucide-react";
import { getResumes } from "@/lib/apiClient";
import { useAppSettings } from "@/lib/settingsStore";
import { useCareerProfile } from "@/lib/profileStore";
import { PICK_RESUME_EVENT, PROFILE_SKIPPED_EVENT, PROFILE_SKIPPED_KEY } from "@/lib/navigation";
import { useToast } from "./ToastProvider";

export function TopNavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const settings = useAppSettings();
  const profile = useCareerProfile();
  const { toast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [latestResumeId, setLatestResumeId] = useState("");
  const [profileSkipped, setProfileSkipped] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const readSkipped = () => {
      try { setProfileSkipped(localStorage.getItem(PROFILE_SKIPPED_KEY) === "true"); }
      catch (error) { console.error("Could not read the profile setup preference.", error); }
    };
    readSkipped();
    window.addEventListener(PROFILE_SKIPPED_EVENT, readSkipped);
    window.addEventListener("storage", readSkipped);
    return () => {
      window.removeEventListener(PROFILE_SKIPPED_EVENT, readSkipped);
      window.removeEventListener("storage", readSkipped);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (settings.ownedResumeIds.length) {
      void getResumes().then((items) => {
        const owned = items.filter((item) => settings.ownedResumeIds.includes(item.id));
        if (active) setLatestResumeId(owned[0]?.id ?? "");
      }).catch(() => { if (active) setLatestResumeId(""); });
    } else {
      setLatestResumeId("");
    }
    return () => { active = false; };
  }, [settings.ownedResumeIds]);

  const routeResumeId = pathname.match(/^\/workspace\/([^/]+)/u)?.[1];
  const activeResumeId = routeResumeId ?? latestResumeId;
  const completeness = useMemo(() => {
    if (!profile.profile) return null;
    const value = profile.profile;
    const checks = [
      value.personal.fullName, value.personal.email, value.personal.phone, value.personal.location,
      value.workingStatus.status, value.workingStatus.targetDreamRole, value.summary,
      value.skills.length, value.experience.length || value.projects.length, value.education.length,
    ];
    return Math.round(checks.filter(Boolean).length / checks.length * 100);
  }, [profile.profile]);

  const features = [
    { name: "ATS X-Ray", href: activeResumeId ? `/workspace/${activeResumeId}` : undefined, icon: Search, active: pathname.startsWith("/workspace/") && !pathname.includes("/dream-job") && !pathname.includes("/interview") },
    { name: "Role Matcher", href: activeResumeId ? `/workspace/${activeResumeId}#role-matcher` : undefined, icon: BriefcaseBusiness, active: pathname.includes("#role-matcher") },
    { name: "Bullet Upgrader", href: activeResumeId ? `/workspace/${activeResumeId}#bullet-rewriter` : undefined, icon: FileCheck2, active: pathname.includes("/rewriter") },
    { name: "Skills & Projects", href: activeResumeId ? `/workspace/${activeResumeId}/dream-job` : undefined, icon: Layers3, active: pathname.includes("/dream-job") },
    { name: "Mock Interview", href: activeResumeId ? `/workspace/${activeResumeId}/interview` : undefined, icon: MessageSquareText, active: pathname.includes("/interview") },
    { name: "Resume Creator", href: "/creator", icon: PenTool, active: pathname.startsWith("/creator") },
  ];
  const showHomeLink = pathname !== "/";
  const isLanding = pathname === "/";

  function openResumePicker() {
    if (pathname === "/" || pathname === "/home") {
      window.dispatchEvent(new Event(PICK_RESUME_EVENT));
    } else {
      router.push("/home?upload=1");
    }
  }

  function requireResume() {
    setMenuOpen(false);
    toast("Upload or sync a resume first to open this tool.", "info");
  }

  return (
    <header className={`top-nav ${isLanding ? "landing-nav" : ""}`}>
      <div className="top-nav-inner">
        <Link aria-label="ResumeScreen home" className="brand" href="/">
          <span className="brand-mark"><FileText size={20} /></span><span>ResumeScreen</span>
        </Link>
        <button aria-controls="primary-navigation" aria-expanded={menuOpen} aria-label={menuOpen ? "Close navigation" : "Open navigation"} className="mobile-menu-toggle" onClick={() => setMenuOpen((open) => !open)} type="button">
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <nav aria-label="Main navigation" className={`top-nav-links ${menuOpen ? "nav-open" : ""}`} id="primary-navigation">
          {showHomeLink && <Link aria-current={pathname === "/home" ? "page" : undefined} className={`top-nav-link ${pathname === "/home" ? "top-nav-link-active" : ""}`} href="/home" onClick={() => setMenuOpen(false)}><Home aria-hidden="true" size={16} /><span>Home</span></Link>}
          {features.map(({ name, href, icon: Icon, active }) => href
            ? <Link aria-current={active ? "page" : undefined} className={`top-nav-link ${active ? "top-nav-link-active" : ""}`} href={href} key={name} onClick={() => setMenuOpen(false)}><Icon aria-hidden="true" size={16} /><span>{name}</span></Link>
            : <button aria-disabled="true" className="top-nav-link top-nav-link-disabled" key={name} onClick={requireResume} type="button"><Icon aria-hidden="true" size={16} /><span>{name}</span></button>)}
          <div className="mobile-extra-links">
            <Link href="/activity" onClick={() => setMenuOpen(false)}><Activity size={16} /> Activity</Link>
            <Link href="/settings" onClick={() => setMenuOpen(false)}><Settings2 size={16} /> Settings</Link>
          </div>
        </nav>
        <div className="top-nav-actions">
          {isLanding ? <>
            <button className="button nav-upload" onClick={openResumePicker} type="button">Upload Resume</button>
            <Link className="button button-primary nav-create-profile" href="/profile?mode=manual">Create Profile</Link>
            {(profile.profile || profileSkipped) && <Link className="button button-primary nav-primary" href="/home">Continue to Home <span aria-hidden="true">→</span></Link>}
          </> : <>
            {profile.profile && <Link className="profile-status" href="/profile">
              <ShieldCheck size={16} />
              <span>{profile.isLocked ? "Career Profile · Locked" : profile.profile.personal.fullName || "Career Profile"}{!profile.isLocked && completeness !== null ? ` · ${completeness}%` : ""}</span>
            </Link>}
            <button className="button button-primary nav-primary" onClick={openResumePicker} type="button">Upload Resume</button>
          </>}
        </div>
      </div>
    </header>
  );
}
