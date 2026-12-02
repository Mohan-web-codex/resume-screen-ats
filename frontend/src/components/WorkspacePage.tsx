"use client";

import type { ReactNode } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BriefcaseBusiness, FileCheck2, Layers3, MessageSquareText, ScanEye } from "lucide-react";
import { RawJsonPanel } from "./RawJsonPanel";

const workspaceLinks = [
  { label: "Overview", path: "", icon: BriefcaseBusiness },
  { label: "ATS X-Ray", path: "xray", icon: ScanEye },
  { label: "Role Matcher & Projects", path: "dream-job", icon: Layers3 },
  { label: "Bullet Upgrader", path: "rewriter", icon: FileCheck2 },
  { label: "Stress Interview", path: "interview", icon: MessageSquareText },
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
  return (
    <section className="page-shell">
      <nav aria-label="Resume workspace" className="workspace-nav">
        {workspaceLinks.map(({ label, path, icon: Icon }) => (
          <Link href={path ? `/workspace/${resumeId}/${path}` : `/workspace/${resumeId}`} key={path}>
            <Icon aria-hidden="true" size={15} />{label}
          </Link>
        ))}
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
