import type { ReactNode } from "react";
import { WorkspaceNavigation } from "@/components/WorkspacePage";

export default async function WorkspaceLayout({
  children,
}: Readonly<{
  children: ReactNode;
  params: Promise<{ resumeId: string }>;
}>) {
  return <main className="workspace-area"><WorkspaceNavigation />{children}</main>;
}
