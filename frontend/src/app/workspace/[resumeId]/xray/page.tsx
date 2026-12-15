"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ParserXrayResponse } from "@resume-screening/shared/types";
import { getParserXray, safeErrorMessage } from "@/lib/apiClient";
import { useAppSettings } from "@/lib/settingsStore";
import { sanitizeResumeText } from "@/lib/textSanitizer";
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
      description="Compare the text the parser sees with the structured profile and layout risks."
      title="ATS X-Ray"
    >
      {error && (
        <p className="error-note mb-4" role="alert">
          {error}
        </p>
      )}
      {!result && !error && <p className="text-xs text-[#4D4B4B]">Reading resume…</p>}
      {result && (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section className="card min-w-0 overflow-hidden">
            <div className="flex gap-1 border-b border-[#E3E3E3] bg-[#F7F7F9] p-2">
              <button
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                  tab === "text" ? "bg-[#EFF6FF] text-[#004182]" : "text-[#4D4B4B]"
                }`}
                onClick={() => setTab("text")}
                type="button"
              >
                Extracted raw text
              </button>
              {showDeveloperJson && (
                <button
                  className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                    tab === "profile" ? "bg-[#EFF6FF] text-[#004182]" : "text-[#4D4B4B]"
                  }`}
                  onClick={() => setTab("profile")}
                  type="button"
                >
                  Parsed JSON
                </button>
              )}
            </div>
            <div className="max-h-[36rem] overflow-auto p-5">
              {tab === "text" || !showDeveloperJson ? (
                <pre className="whitespace-pre-wrap break-words text-xs leading-6 text-[#1F1F1F]">
                  {result.rawText ? sanitizeResumeText(result.rawText) : "No selectable text found."}
                </pre>
              ) : (
                <pre className="overflow-auto text-xs leading-5 text-[#4D4B4B]">
                  {JSON.stringify(result.parsedProfile, null, 2)}
                </pre>
              )}
            </div>
          </section>

          <aside className="grid gap-4 content-start">
            <article className="card p-5">
              <p className="text-xs font-bold text-[#4D4B4B]">ATS parsability score</p>
              <p className="mt-2 tabular-nums text-5xl font-bold text-[#1F1F1F]">
                {result.atsParsabilityScore}
                <span className="text-2xl text-[#979797]">/100</span>
              </p>
              <p className="mt-3 text-xs text-[#4D4B4B]">
                {result.layoutSummary.pageCount} pages · {result.layoutSummary.blockCount} text blocks · {result.executionMode} mode
              </p>
            </article>

            <article className="card p-5">
              <h2 className="text-sm font-bold text-[#1F1F1F]">Parser traps ({result.parserTraps.length})</h2>
              {result.parserTraps.length ? (
                <ul className="mt-3 space-y-3">
                  {result.parserTraps.map((trap, index) => (
                    <li
                      className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-3"
                      key={`${trap.type}-${trap.page}-${index}`}
                    >
                      <div className="flex justify-between gap-3 text-xs font-bold text-[#92400E]">
                        <span>
                          {trap.type.replaceAll("_", " ")} · page {trap.page}
                        </span>
                        <span className="capitalize">{trap.severity}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#92400E]">{trap.snippet || "No text snippet available."}</p>
                      <p className="mt-2 text-xs leading-5 text-[#92400E]">{trap.fixAdvice}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs font-semibold text-[#065F46]">No common parser traps detected.</p>
              )}
            </article>
          </aside>
        </div>
      )}
    </WorkspacePage>
  );
}
