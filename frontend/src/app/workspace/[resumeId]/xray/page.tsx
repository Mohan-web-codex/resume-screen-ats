"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ParserXrayResponse } from "@resume-screening/shared/types";
import { getParserXray, safeErrorMessage } from "@/lib/apiClient";
import { WorkspacePage } from "@/components/WorkspacePage";
import { useAppSettings } from "@/lib/settingsStore";

type Tab = "text" | "profile";

export default function XrayPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const { showDeveloperJson } = useAppSettings();
  const [result, setResult] = useState<ParserXrayResponse | null>(null);
  const [tab, setTab] = useState<Tab>("text");
  const [error, setError] = useState("");

  useEffect(() => {
    getParserXray(resumeId).then(setResult).catch((cause: unknown) => setError(safeErrorMessage(cause, "ATS X-Ray failed.")));
  }, [resumeId]);

  return (
    <WorkspacePage title="ATS X-Ray" description="Compare the text the parser sees with the structured profile and layout risks." data={result}>
      {error && <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      {!result && !error && <p className="text-sm text-slate-500">Reading resume…</p>}
      {result && (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
            <div className="flex border-b border-slate-100 p-2">
              <button className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "text" ? "bg-indigo-50 text-indigo-700" : "text-slate-500"}`} onClick={() => setTab("text")} type="button">Extracted raw text</button>
              {showDeveloperJson && <button className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "profile" ? "bg-indigo-50 text-indigo-700" : "text-slate-500"}`} onClick={() => setTab("profile")} type="button">Parsed JSON</button>}
            </div>
            <div className="max-h-[36rem] overflow-auto p-5">
              {tab === "text" || !showDeveloperJson
                ? <pre className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{result.rawText || "No selectable text found."}</pre>
                : <pre className="overflow-auto text-xs leading-5 text-slate-600">{JSON.stringify(result.parsedProfile, null, 2)}</pre>}
            </div>
          </section>
          <aside className="space-y-4">
            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">ATS parsability score</p>
              <p className="mt-2 text-5xl font-bold text-slate-950">{result.atsParsabilityScore}<span className="text-2xl text-slate-400">/100</span></p>
              <p className="mt-3 text-sm text-slate-500">{result.layoutSummary.pageCount} pages · {result.layoutSummary.blockCount} text blocks · {result.executionMode} mode</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">Parser traps ({result.parserTraps.length})</h2>
              {result.parserTraps.length ? <ul className="mt-3 space-y-3">
                {result.parserTraps.map((trap, index) => (
                  <li className="rounded-lg bg-amber-50 p-3" key={`${trap.type}-${trap.page}-${index}`}>
                    <div className="flex justify-between gap-3 text-sm font-semibold text-amber-950"><span>{trap.type.replaceAll("_", " ")} · page {trap.page}</span><span className="uppercase">{trap.severity}</span></div>
                    <p className="mt-1 text-sm text-amber-900">{trap.snippet || "No text snippet available."}</p>
                    <p className="mt-2 text-xs leading-5 text-amber-800">{trap.fixAdvice}</p>
                  </li>
                ))}
              </ul> : <p className="mt-3 text-sm text-emerald-700">No common parser traps detected.</p>}
            </article>
          </aside>
        </div>
      )}
    </WorkspacePage>
  );
}
