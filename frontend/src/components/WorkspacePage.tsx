"use client";

import type { ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RawJsonPanel } from "./RawJsonPanel";

const workspaceLinks = [
  { label: "Overview & Score", path: "" },
  { label: "ATS X-Ray", path: "xray" },
  { label: "Role Matcher", path: "dream-job#role-matcher" },
  { label: "Bullet Upgrader", path: "rewriter" },
  { label: "Skills Roadmap", path: "dream-job#skills-roadmap" },
  { label: "Mock Interview", path: "interview" },
];

export function WorkspacePage({
  title,
  description,
  data,
  children,
}: {
  title: string;
  description: string;
  data: unknown;
  children: ReactNode;
}) {
  const { resumeId } = useParams<{ resumeId: string }>();
  const pathname = usePathname();
  const [activeHash, setActiveHash] = useState("");

  useEffect(() => {
    const updateHash = () => setActiveHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, [pathname]);

  return (
    <section className="page-shell">
      <nav aria-label="Resume workspace" className="workspace-nav">
        {workspaceLinks.map(({ label, path }) => {
          const route = path ? `/workspace/${resumeId}/${path}` : `/workspace/${resumeId}`;
          const hash = path.includes("#") ? `#${path.split("#")[1]}` : "";
          const active = path.includes("#")
            ? pathname === `/workspace/${resumeId}/dream-job` &&
              (activeHash === hash || (!activeHash && path.includes("role-matcher")))
            : pathname === route || (path === "" && pathname === `/workspace/${resumeId}`);
          return (
          <Link aria-current={active ? "page" : undefined} className={active ? "workspace-nav-active" : ""} href={route} key={path || "overview"}>
            {label}
          </Link>
          );
        })}
      </nav>
      <div className="mb-6">
        <p className="eyebrow">Resume workspace</p>
        <h1 className="page-title mt-2">{title}</h1>
        <p className="page-subtitle">{description}</p>
      </div>
      <div className="mt-7">{children}</div>
      <RawJsonPanel data={data} />
    </section>
  );
}
