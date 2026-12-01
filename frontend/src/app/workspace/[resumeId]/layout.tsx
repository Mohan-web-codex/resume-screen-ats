import {
  ArrowLeft,
  BriefcaseBusiness,
  MessageSquareText,
  PenTool,
  Waypoints,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

const navigation = [
  { label: "Resume Analyzer & Upgrader", path: "", icon: BriefcaseBusiness },
  { label: "Skills & Upgrade Roadmap", path: "dream-job", icon: Waypoints },
  { label: "Mock Interview", path: "interview", icon: MessageSquareText },
];

export default async function WorkspaceLayout({
  children,
  params,
}: Readonly<{
  children: ReactNode;
  params: Promise<{ resumeId: string }>;
}>) {
  const { resumeId } = await params;

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-slate-200 bg-white p-5 md:min-h-screen md:w-72 md:border-b-0 md:border-r">
        <Link className="text-lg font-bold tracking-tight text-slate-950" href="/">
          Resume Screen
        </Link>
        <div className="mt-8 border-b border-slate-100 pb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Current resume
          </p>
          <p className="mt-2 truncate font-medium text-slate-800">{resumeId}</p>
        </div>
        <nav aria-label="Workspace navigation" className="mt-5 grid gap-1">
          <Link className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700" href="/">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Home / Upload
          </Link>
          {navigation.map(({ label, path, icon: Icon }) => (
            <Link
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700"
              href={path ? `/workspace/${resumeId}/${path}` : `/workspace/${resumeId}`}
              key={path}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              {label}
            </Link>
          ))}
          <Link className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700" href="/creator">
            <PenTool aria-hidden="true" className="h-4 w-4" />
            Resume Creator
          </Link>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-6 sm:p-10">{children}</main>
    </div>
  );
}
