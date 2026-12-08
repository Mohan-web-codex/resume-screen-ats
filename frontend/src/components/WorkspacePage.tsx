"use client";

import type { ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import Link from "next/link";
import { RawJsonPanel } from "./RawJsonPanel";

const workspaceLinks = [
  { label: "ATS Score & Overview", path: "" },
  { label: "Resume Report", path: "report" },
  { label: "ATS X-Ray", path: "xray" },
  { label: "6-Second Scan", path: "scan" },
  { label: "Bullet Upgrader", path: "rewriter" },
  { label: "Skills & Role Matcher", path: "dream-job" },
  { label: "Mock Interview", path: "interview" },
];

export function WorkspaceNavigation() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const pathname = usePathname();

  return (
    <nav aria-label="Resume workspace sections" className="workspace-nav no-print">
      {workspaceLinks.map(({ label, path }) => {
        const route = path ? `/workspace/${resumeId}/${path}` : `/workspace/${resumeId}`;
        const overview =
          path === "" &&
          (pathname === `/workspace/${resumeId}` || pathname === `/workspace/${resumeId}/overview`);
        const active = overview || pathname === route;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={active ? "workspace-nav-active" : ""}
            href={route}
            key={path || "overview"}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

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
  return (
    <section className="page-shell">
      <div className="mb-6">
        <p className="eyebrow">Resume workspace</p>
        <h1 className="page-title mt-1.5">{title}</h1>
        <p className="page-subtitle">{description}</p>
      </div>
      <div>{children}</div>
      <RawJsonPanel data={data} />
    </section>
  );
}
