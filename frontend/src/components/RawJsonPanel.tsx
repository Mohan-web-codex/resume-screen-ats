"use client";

import { useAppSettings } from "@/lib/settingsStore";

export function RawJsonPanel({ data }: { data: unknown }) {
  const { showDeveloperJson } = useAppSettings();
  if (!showDeveloperJson) return null;
  return (
    <details className="mt-8 rounded-xl border border-slate-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">
        Developer JSON Inspector
      </summary>
      <pre className="max-h-[28rem] overflow-auto border-t border-slate-100 p-4 text-xs leading-5 text-slate-600">
        {JSON.stringify(data ?? null, null, 2)}
      </pre>
    </details>
  );
}
