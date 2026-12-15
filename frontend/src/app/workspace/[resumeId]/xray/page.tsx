"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ParserXrayResponse } from "@resume-screening/shared/types";
import { getParserXray, safeErrorMessage } from "@/lib/apiClient";
import { sanitizeResumeText } from "@/lib/textSanitizer";
import { useAppSettings } from "@/lib/settingsStore";
import { AnalyzerSkeleton } from "@/components/ui/SkeletonLoaders";
import { WorkspacePage } from "@/components/WorkspacePage";

type Tab = "text" | "profile";

export default function XrayPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const { showDeveloperJson } = useAppSettings();
  const [result, setResult] = useState<ParserXrayResponse | null>(null);
  const [tab, setTab] = useState<Tab>("text");
  const [error, setError] = useState("");

  useEffect(() => {
    getParserXray(resumeId)
      .then(setResult)
      .catch((cause: unknown) => setError(safeErrorMessage(cause, "ATS X-Ray failed.")));
  }, [resumeId]);

  return (
    <WorkspacePage
      data={result}
      description="Inspect ATS parsability, layout traps, and extracted text without visual clutter."
      title="ATS X-Ray"
    >
      {error && (
        <p className="error-note mb-4" role="alert">
          {error}
        </p>
      )}
      {!result && !error && <AnalyzerSkeleton />}
      {result && (
        <div className="grid gap-5">
          {/* Above-the-fold 2-column summary */}
          <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
            <article className="glass-surface rounded-2xl p-5">
              <p className="text-xs font-semibold text-[#4B5563]">ATS Parsability Score</p>
              <p className="mt-2 tabular-nums text-5xl font-bold text-[#111827]">
                {result.atsParsabilityScore}
                <span className="text-2xl text-[#94A3B8]">/100</span>
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                <div
                  className="h-full rounded-full bg-[#0A66C2]"
                  style={{ width: `${Math.max(8, result.atsParsabilityScore)}%` }}
                />
              </div>
              <p className="mt-3 text-xs text-[#4B5563]">
                {result.layoutSummary.pageCount} pages · {result.layoutSummary.blockCount} text blocks · {result.executionMode} mode
              </p>
            </article>

            <article className="glass-surface rounded-2xl p-5">
              <h2 className="text-sm font-bold text-[#111827]">
                Suggested Improvements ({result.parserTraps.length})
              </h2>
              {result.parserTraps.length ? (
                <ul className="mt-3 space-y-2.5">
                  {result.parserTraps.slice(0, 3).map((trap, index) => (
                    <li
                      className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3"
                      key={`${trap.type}-${trap.page}-${index}`}
                    >
                      <div className="flex justify-between gap-3 text-xs font-bold text-[#92400E]">
                        <span>
                          {trap.type.replaceAll("_", " ")} · page {trap.page}
                        </span>
                        <span className="capitalize">{trap.severity}</span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-[#92400E]">{trap.fixAdvice}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs font-semibold text-[#065F46]">
                  No common parser traps detected. Your layout is ATS-clean.
                </p>
              )}
            </article>
          </div>

          {/* Progressive Disclosure: Verbose Raw Text / JSON */}
          <details className="glass-surface rounded-2xl overflow-hidden">
            <summary className="cursor-pointer select-none px-5 py-3.5 text-xs font-bold text-[#111827] hover:bg-[#F8FAFC]">
              View Extracted Raw Text &amp; Parser Output
            </summary>
            <div className="border-t border-[#E2E8F0]">
              <div className="flex gap-1 border-b border-[#E2E8F0] bg-[#F8FAFC] p-2">
                <button
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                    tab === "text" ? "bg-[#EFF6FF] text-[#004182]" : "text-[#4B5563]"
                  }`}
                  onClick={() => setTab("text")}
                  type="button"
                >
                  Extracted raw text
                </button>
                {showDeveloperJson && (
                  <button
                    className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                      tab === "profile" ? "bg-[#EFF6FF] text-[#004182]" : "text-[#4B5563]"
                    }`}
                    onClick={() => setTab("profile")}
                    type="button"
                  >
                    Parsed JSON
                  </button>
                )}
              </div>
              <div className="max-h-[26rem] overflow-auto p-5">
                {tab === "text" || !showDeveloperJson ? (
                  <pre className="whitespace-pre-wrap break-words text-xs leading-6 text-[#111827]">
                    {result.rawText ? sanitizeResumeText(result.rawText) : "No selectable text found."}
                  </pre>
                ) : (
                  <pre className="overflow-auto text-xs leading-5 text-[#4B5563]">
                    {JSON.stringify(result.parsedProfile, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          </details>
        </div>
      )}
    </WorkspacePage>
  );
}
