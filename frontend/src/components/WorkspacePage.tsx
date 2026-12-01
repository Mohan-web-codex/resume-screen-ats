"use client";

import type { ReactNode } from "react";
import { useParams } from "next/navigation";
import { RawJsonPanel } from "./RawJsonPanel";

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
    <section className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">Resume workspace</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{title}</h1>
      <p className="mt-2 text-slate-600">{description}</p>
      <p className="mt-2 break-all text-xs text-slate-400">Resume ID: {resumeId}</p>
      <div className="mt-7">{children}</div>
      <RawJsonPanel data={data} />
    </section>
  );
}
