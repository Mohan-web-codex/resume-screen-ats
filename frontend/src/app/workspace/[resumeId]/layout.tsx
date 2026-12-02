import type { ReactNode } from "react";

export default async function WorkspaceLayout({
  children,
}: Readonly<{
  children: ReactNode;
  params: Promise<{ resumeId: string }>;
}>) {
  return (
    <main className="workspace-area">{children}</main>
  );
}
