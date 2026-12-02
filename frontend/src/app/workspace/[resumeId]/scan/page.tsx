"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import type { RecruiterScanResponse } from "@resume-screening/shared/types";
import { getRecruiterScan, safeErrorMessage } from "@/lib/apiClient";
import { WorkspacePage } from "@/components/WorkspacePage";

const scoreLabels: { key: keyof Pick<RecruiterScanResponse, "topThirdAnchorScore" | "fPatternScannabilityScore">; label: string }[] = [
  { key: "topThirdAnchorScore", label: "Top-third anchors" },
  { key: "fPatternScannabilityScore", label: "F-pattern scannability" },
];

export default function ScanPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const [result, setResult] = useState<RecruiterScanResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function runScan() {
    setBusy(true);
    setError("");
    try { setResult(await getRecruiterScan(resumeId)); }
    catch (cause) { setError(safeErrorMessage(cause, "The scan failed.")); }
    finally { setBusy(false); }
  }

  return (
    <WorkspacePage title="6-Second Recruiter Scan" description="Check visual anchors, scanning structure, quantified evidence, and dense paragraphs." data={result}>
      <button className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={busy} onClick={() => void runScan()} type="button">{busy ? "Scanning…" : "Run 6-Second Scan"}</button>
      {error && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      {result && <>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {scoreLabels.map(({ key, label }) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={key}><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-4xl font-bold text-slate-950">{result[key]}<span className="text-xl text-slate-400">/100</span></p></article>)}
          <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm font-medium text-slate-500">Quantified metric ratio</p><p className="mt-2 text-4xl font-bold text-slate-950">{Math.round(result.quantifiedMetricRatio * 100)}<span className="text-xl text-slate-400">%</span></p></article>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">Top-third anchors</h2>
            {result.spotlightZones.filter((zone) => zone.type === "anchor").length
              ? <ul className="mt-3 space-y-2">{result.spotlightZones.filter((zone) => zone.type === "anchor").map((zone, index) => <li className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900" key={`${zone.page}-${index}`}><span className="font-semibold">Page {zone.page}:</span> {zone.label}</li>)}</ul>
              : <p className="mt-3 text-sm text-slate-500">No strong anchors were detected near the top of the page.</p>}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">Wall-of-text warnings</h2>
            {result.denseParagraphs.length
              ? <ul className="mt-3 space-y-2">{result.denseParagraphs.map((paragraph, index) => <li className="rounded-lg bg-amber-50 p-3" key={`${paragraph.page}-${index}`}><p className="text-xs font-semibold text-amber-800">Page {paragraph.page} · {paragraph.wordCount} words · about {paragraph.lineCount} lines</p><p className="mt-1 text-sm text-amber-950">{paragraph.text}</p></li>)}</ul>
              : <p className="mt-3 text-sm text-emerald-700">No dense paragraphs detected.</p>}
          </section>
        </div>
      </>}
    </WorkspacePage>
  );
}
