"use client";

import { useAppSettings } from "@/lib/settingsStore";

export function RawJsonPanel({ data }: { data: unknown }) {
  const { showDeveloperJson } = useAppSettings();
  if (!showDeveloperJson) return null;
  return (
    <details className="no-print mt-8 rounded-xl border border-[#E3E3E3] bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#1F1F1F]">
        Developer JSON Inspector
      </summary>
      <pre className="max-h-[28rem] overflow-auto border-t border-[#E3E3E3] p-4 text-xs leading-5 text-[#4D4B4B]">
        {JSON.stringify(data ?? null, null, 2)}
      </pre>
    </details>
  );
}
