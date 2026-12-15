"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { RecruiterScanResponse } from "@resume-screening/shared/types";
import { getRecruiterScan, safeErrorMessage } from "@/lib/apiClient";
import { AnalyzerSkeleton } from "@/components/ui/SkeletonLoaders";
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
    try {
      setResult(await getRecruiterScan(resumeId));
    } catch (cause) {
      setError(safeErrorMessage(cause, "The scan failed."));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void runScan();
  }, [resumeId]);

  return (
    <WorkspacePage
      data={result}
      description="Check visual anchors, F-pattern scanning structure, quantified evidence, and dense paragraphs."
      title="6-Second Recruiter Scan"
    >
      <button className="button button-primary text-xs" disabled={busy} onClick={() => void runScan()} type="button">
        {busy ? "Scanning…" : "Refresh 6-Second Scan"}
      </button>

      {error && (
        <p className="error-note mt-4" role="alert">
          {error}
        </p>
      )}

      {!result && !error && (
        <div className="mt-5">
          <AnalyzerSkeleton />
        </div>
      )}

      {result && (
        <>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {scoreLabels.map(({ key, label }) => (
              <article className="card p-5" key={key}>
                <p className="text-xs font-semibold text-[#4D4B4B]">{label}</p>
                <p className="mt-2 tabular-nums text-4xl font-bold text-[#1F1F1F]">
                  {result[key]}
                  <span className="text-xl text-[#979797]">/100</span>
                </p>
              </article>
            ))}
            <article className="card p-5">
              <p className="text-xs font-semibold text-[#4D4B4B]">Quantified metric ratio</p>
              <p className="mt-2 tabular-nums text-4xl font-bold text-[#0A66C2]">
                {Math.round(result.quantifiedMetricRatio * 100)}
                <span className="text-xl text-[#979797]">%</span>
              </p>
            </article>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="text-sm font-bold text-[#1F1F1F]">Top-third anchors</h2>
              {result.spotlightZones.filter((zone) => zone.type === "anchor").length ? (
                <ul className="mt-3 space-y-2">
                  {result.spotlightZones
                    .filter((zone) => zone.type === "anchor")
                    .slice(0, 4)
                    .map((zone, index) => (
                      <li
                        className="rounded-xl border border-[#E2E8F0] bg-[#EFF6FF] p-3 text-xs text-[#1F1F1F]"
                        key={`${zone.page}-${index}`}
                      >
                        <span className="font-bold text-[#004182]">Page {zone.page}:</span> {zone.label}
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-[#4D4B4B]">No strong anchors were detected near the top of the page.</p>
              )}
            </section>

            <section className="card p-5">
              <h2 className="text-sm font-bold text-[#1F1F1F]">Wall-of-text warnings</h2>
              {result.denseParagraphs.length ? (
                <>
                  <ul className="mt-3 space-y-2">
                    {result.denseParagraphs.slice(0, 3).map((paragraph, index) => (
                      <li
                        className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-3"
                        key={`${paragraph.page}-${index}`}
                      >
                        <p className="text-xs font-bold text-[#92400E]">
                          Page {paragraph.page} · {paragraph.wordCount} words · about {paragraph.lineCount} lines
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs text-[#92400E]">{paragraph.text}</p>
                      </li>
                    ))}
                  </ul>
                  {result.denseParagraphs.length > 3 && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-[#0A66C2]">
                        Show {result.denseParagraphs.length - 3} more warnings
                      </summary>
                      <ul className="mt-2 space-y-2">
                        {result.denseParagraphs.slice(3).map((paragraph, index) => (
                          <li
                            className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-3"
                            key={`${paragraph.page}-extra-${index}`}
                          >
                            <p className="text-xs font-bold text-[#92400E]">
                              Page {paragraph.page} · {paragraph.wordCount} words
                            </p>
                            <p className="mt-1 text-xs text-[#92400E]">{paragraph.text}</p>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              ) : (
                <p className="mt-3 text-xs font-semibold text-[#065F46]">No dense paragraphs detected.</p>
              )}
            </section>
          </div>
        </>
      )}
    </WorkspacePage>
  );
}
