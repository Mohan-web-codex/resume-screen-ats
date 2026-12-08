"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  LoaderCircle,
  MessageSquareText,
  Mic,
  MicOff,
  RefreshCw,
} from "lucide-react";
import type { ResumeRecord, StressInterviewEvaluation, StressInterviewStartResponse } from "@resume-screening/shared/types";
import { evaluateStressInterview, getResume, safeErrorMessage, startStressInterview } from "@/lib/apiClient";
import { RawJsonPanel } from "@/components/RawJsonPanel";
import { ScoreCardSkeleton } from "@/components/layout/Skeletons";
import { useToast } from "@/components/layout/ToastProvider";

type StrictnessLevel = "standard" | "strict" | "staff";

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function InterviewPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const { toast } = useToast();

  const [resume, setResume] = useState<ResumeRecord | null>(null);
  const [targetRole, setTargetRole] = useState("");
  const [session, setSession] = useState<StressInterviewStartResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluation, setEvaluation] = useState<StressInterviewEvaluation | null>(null);
  const [includeFollowUps, setIncludeFollowUps] = useState(true);
  const [strictness, setStrictness] = useState<StrictnessLevel>("standard");
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [recognitionRef, setRecognitionRef] = useState<SpeechRecognitionInstance | null>(null);
  const [busy, setBusy] = useState<"load" | "start" | "evaluate" | "">("load");
  const [error, setError] = useState("");

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      setBusy("load");
      setError("");
      try {
        const res = await getResume(resumeId);
        if (!active) return;
        setResume(res);
        const role = res.selectedDreamJob ?? "";
        setTargetRole(role);
        const started = await startStressInterview(resumeId, role.trim() || undefined);
        if (!active) return;
        setSession(started);
        setActiveIndex(0);
        setAnswers({});
        setEvaluation(null);
      } catch (cause) {
        if (active) setError(safeErrorMessage(cause, "Could not load mock interview."));
      } finally {
        if (active) setBusy("");
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [resumeId]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (!target || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable) {
        return;
      }
      if (!session) return;
      if (event.key.toLowerCase() === "p") {
        event.preventDefault();
        setActiveIndex((idx) => Math.max(0, idx - 1));
      } else if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        setActiveIndex((idx) => Math.min(session.questions.length - 1, idx + 1));
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [session]);

  async function regenerateQuestions() {
    setBusy("start");
    setError("");
    setEvaluation(null);
    try {
      const next = await startStressInterview(resumeId, targetRole.trim() || undefined);
      setSession(next);
      setActiveIndex(0);
      setAnswers({});
      toast("Generated 6 fresh claim-targeted interview questions.", "success");
    } catch (cause) {
      const msg = safeErrorMessage(cause, "Could not regenerate questions.");
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy("");
    }
  }

  async function evaluateAll(singleQuestionId?: string) {
    if (!session) return;
    setBusy("evaluate");
    setError("");
    try {
      const payloadAnswers = singleQuestionId
        ? [{ questionId: singleQuestionId, answer: answers[singleQuestionId] ?? "" }]
        : session.questions.map((q) => ({ questionId: q.questionId, answer: answers[q.questionId] ?? "" }));
      const result = await evaluateStressInterview(resumeId, {
        sessionId: session.sessionId,
        answers: payloadAnswers,
      });
      setEvaluation((prev) => {
        if (!singleQuestionId || !prev) return result;
        const map = new Map(prev.evaluations.map((item) => [item.questionId, item]));
        result.evaluations.forEach((item) => map.set(item.questionId, item));
        return {
          ...result,
          evaluations: session.questions
            .map((q) => map.get(q.questionId))
            .filter((item): item is NonNullable<typeof item> => Boolean(item)),
        };
      });
      toast(singleQuestionId ? "Answer evaluated." : "All answers evaluated.", "success");
    } catch (cause) {
      const msg = safeErrorMessage(cause, "Evaluation failed.");
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy("");
    }
  }

  function toggleDictation() {
    if (!session) return;
    const currentQuestion = session.questions[activeIndex];
    if (!currentQuestion) return;

    if (listening && recognitionRef) {
      recognitionRef.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const rec = new SpeechCtor();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((res) => res[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (transcript) {
        setAnswers((prev) => ({
          ...prev,
          [currentQuestion.questionId]: [prev[currentQuestion.questionId], transcript].filter(Boolean).join(" "),
        }));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    setRecognitionRef(rec);
    setListening(true);
    rec.start();
  }

  const activeQuestion = session?.questions[activeIndex] ?? null;
  const activeEval = activeQuestion
    ? evaluation?.evaluations.find((item) => item.questionId === activeQuestion.questionId)
    : undefined;
  const answeredCount = session
    ? session.questions.filter((q) => (answers[q.questionId] ?? "").trim().length > 0).length
    : 0;

  const followUpProbe = activeQuestion
    ? strictness === "staff"
      ? "Staff bar probe: Which failure mode or scaling bottleneck forced this design choice, and what metric proved your trade-off worked?"
      : strictness === "strict"
        ? "Strict probe: Distinguish your exact individual implementation from team decisions and cite how you verified correctness."
        : "Follow-up probe: What alternative did you reject, and how did you validate the outcome?"
    : "";

  const rawData = { resume, session, evaluation };

  return (
    <section className="page-shell">
      {/* Top Bar */}
      <header className="card p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4D4B4B]">
            <span className="font-bold text-[#7C3AED]">Mock Interview</span>
            <span>/</span>
            <span className="truncate font-semibold text-[#1F1F1F]">{resume?.fileName || "Active Resume"}</span>
            {targetRole && <span className="pill pill-accent text-[11px]">{targetRole}</span>}
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#1F1F1F]">Claim-Defensibility Stress Interview</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Target role for interview questions"
            className="field min-h-9 w-48 py-1.5 text-xs"
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Target role (optional)"
            value={targetRole}
          />
          <button
            className="button text-xs"
            disabled={Boolean(busy)}
            onClick={() => void regenerateQuestions()}
            type="button"
          >
            {busy === "start" ? <LoaderCircle className="animate-spin" size={14} /> : <RefreshCw size={14} />}
            Regenerate Questions
          </button>
          <button
            className="button button-primary text-xs"
            disabled={!session || Boolean(busy)}
            onClick={() => void evaluateAll()}
            type="button"
          >
            {busy === "evaluate" ? <LoaderCircle className="animate-spin" size={14} /> : <ClipboardCheck size={14} />}
            Evaluate All Answers
          </button>
        </div>
      </header>

      {error && (
        <p className="error-note mb-4" role="alert">
          {error}
        </p>
      )}

      {busy === "load" && !session ? (
        <div className="card p-6">
          <ScoreCardSkeleton />
        </div>
      ) : session && activeQuestion ? (
        <div className="grid items-start gap-5 lg:grid-cols-[310px_minmax(0,1fr)]">
          {/* Left Question Rail */}
          <aside className="grid gap-4">
            <section className="card p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D4B4B]">Interview Session</p>
              <h2 className="mt-1 text-sm font-bold text-[#1F1F1F]">
                6 Claims from {resume?.fileName || "your resume"}
              </h2>
              <div className="mt-3 flex items-center justify-between text-xs text-[#4D4B4B]">
                <span>Answered</span>
                <strong className="tabular-nums text-[#15803D]">{answeredCount} / {session.questions.length}</strong>
              </div>
              <div className="progress-track mt-1.5">
                <div
                  className="progress-fill progress-fill-success"
                  style={{ width: `${(answeredCount / session.questions.length) * 100}%` }}
                />
              </div>
            </section>

            <section className="card p-3 grid gap-2">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-xs font-bold text-[#1F1F1F]">Questions ({session.questions.length})</span>
                <Link className="text-link text-[11px]" href={`/workspace/${resumeId}/dream-job#skills-roadmap`}>
                  Roadmap <ArrowRight size={11} />
                </Link>
              </div>
              {session.questions.map((q, index) => {
                const isSelected = index === activeIndex;
                const isAnswered = (answers[q.questionId] ?? "").trim().length > 0;
                const qEval = evaluation?.evaluations.find((ev) => ev.questionId === q.questionId);
                return (
                  <button
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-[#7C3AED] bg-[#F5EEFE]"
                        : "border-[#E3E3E3] bg-[#F7F7F9] hover:border-[#BA7DF2]"
                    }`}
                    key={q.questionId}
                    onClick={() => setActiveIndex(index)}
                    type="button"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1F1F1F]">Question {index + 1}</span>
                      <div className="flex items-center gap-1.5">
                        {qEval && (
                          <span
                            className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              qEval.defensibility === "defensible"
                                ? "bg-[#EAF9EC] text-[#15803D]"
                                : "bg-[#FEF3C7] text-[#92400E]"
                            }`}
                          >
                            {qEval.technicalDepthScore}%
                          </span>
                        )}
                        {isAnswered && <CheckCircle2 className="text-[#37BB40]" size={15} />}
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[#4D4B4B]">{q.claim}</p>
                  </button>
                );
              })}
            </section>
          </aside>

          {/* Center Active Quiz Stage */}
          <div className="grid gap-4 min-w-0">
            {/* Top Navigator Pill */}
            <div className="flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E3E3E3] bg-white px-3 py-1.5 shadow-sm">
                <button
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#1F1F1F] hover:bg-[#F7F7F9] disabled:opacity-40"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  type="button"
                >
                  <ChevronLeft size={14} />
                  Previous
                  <kbd className="ml-1 rounded border border-[#D2D2D2] bg-[#F7F7F9] px-1.5 text-[10px] text-[#4D4B4B]">P</kbd>
                </button>
                <span className="px-2 text-xs font-bold tabular-nums text-[#1F1F1F]">
                  Question {activeIndex + 1} of {session.questions.length}
                </span>
                <button
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#1F1F1F] hover:bg-[#F7F7F9] disabled:opacity-40"
                  disabled={activeIndex === session.questions.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(session.questions.length - 1, i + 1))}
                  type="button"
                >
                  <kbd className="mr-1 rounded border border-[#D2D2D2] bg-[#F7F7F9] px-1.5 text-[10px] text-[#4D4B4B]">N</kbd>
                  Next
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            {/* Active Question Card */}
            <article className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="pill pill-accent">Testing Resume Claim</span>
                <span className="pill capitalize">{activeQuestion.difficulty.replaceAll("_", " ")}</span>
              </div>

              <blockquote className="mt-3 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] px-4 py-3 text-xs font-semibold text-[#5B21B6]">
                “{activeQuestion.claim}”
              </blockquote>

              <h2 className="mt-4 text-lg font-bold leading-snug text-[#1F1F1F]">{activeQuestion.question}</h2>

              {includeFollowUps && (
                <p className="mt-2 text-xs text-[#4D4B4B]">{followUpProbe}</p>
              )}

              <label className="field-label mt-4">
                Your technical defense
                <textarea
                  aria-label={`Answer to question ${activeIndex + 1}`}
                  className="field min-h-36 mt-1"
                  onChange={(event) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [activeQuestion.questionId]: event.target.value,
                    }))
                  }
                  placeholder="Describe your individual contribution, technical constraints, trade-offs, and how you verified the result…"
                  value={answers[activeQuestion.questionId] ?? ""}
                />
              </label>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    className="button button-primary text-xs"
                    disabled={Boolean(busy)}
                    onClick={() => void evaluateAll(activeQuestion.questionId)}
                    type="button"
                  >
                    {busy === "evaluate" ? <LoaderCircle className="animate-spin" size={14} /> : <ClipboardCheck size={14} />}
                    Submit Answer
                  </button>
                  {activeIndex < session.questions.length - 1 && (
                    <button
                      className="button text-xs"
                      onClick={() => setActiveIndex((i) => Math.min(session.questions.length - 1, i + 1))}
                      type="button"
                    >
                      Next <ChevronRight size={14} />
                    </button>
                  )}
                </div>

                {speechSupported && (
                  <button
                    className={`button text-xs ${listening ? "button-soft-accent" : ""}`}
                    onClick={toggleDictation}
                    type="button"
                  >
                    {listening ? <MicOff size={14} /> : <Mic size={14} />}
                    {listening ? "Stop Dictation" : "Dictate Answer"}
                  </button>
                )}
              </div>

              {/* Inline Rubric Evaluation Card */}
              {activeEval && (
                <div
                  className={`mt-5 rounded-xl border p-4 ${
                    activeEval.defensibility === "defensible"
                      ? "border-[#BCEBC0] bg-[#EAF9EC]"
                      : activeEval.defensibility === "red_flag"
                        ? "border-[#FECACA] bg-[#FEF2F2]"
                        : "border-[#FDE68A] bg-[#FEF3C7]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase ${
                        activeEval.defensibility === "defensible"
                          ? "text-[#15803D]"
                          : activeEval.defensibility === "red_flag"
                            ? "text-[#991B1B]"
                            : "text-[#92400E]"
                      }`}
                    >
                      {activeEval.defensibility === "defensible" ? (
                        <CheckCircle2 size={15} />
                      ) : (
                        <AlertTriangle size={15} />
                      )}
                      {activeEval.defensibility.replaceAll("_", " ")}
                    </span>
                    <span className="tabular-nums text-sm font-bold text-[#1F1F1F]">
                      {activeEval.technicalDepthScore} / 100
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[#1F1F1F]">{activeEval.feedback}</p>
                </div>
              )}
            </article>

            {/* Session Settings Card */}
            <article className="card p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D4B4B]">Question Settings</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex items-center justify-between rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] px-4 py-3 text-xs font-semibold text-[#1F1F1F]">
                  <span>Include Follow-Up Probes</span>
                  <input
                    checked={includeFollowUps}
                    className="h-4 w-4 accent-[#7C3AED]"
                    onChange={(event) => setIncludeFollowUps(event.target.checked)}
                    type="checkbox"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] px-4 py-3 text-xs font-semibold text-[#1F1F1F]">
                  <span>Strictness Level</span>
                  <select
                    className="rounded-lg border border-[#D2D2D2] bg-white px-2.5 py-1 text-xs font-semibold text-[#1F1F1F]"
                    onChange={(event) => setStrictness(event.target.value as StrictnessLevel)}
                    value={strictness}
                  >
                    <option value="standard">Standard</option>
                    <option value="strict">Strict</option>
                    <option value="staff">Staff Bar</option>
                  </select>
                </label>
              </div>
            </article>

            {evaluation && evaluation.claimsToRevise.length > 0 && (
              <article className="card p-5">
                <h3 className="text-sm font-bold text-[#1F1F1F]">Claims Flagged to Prepare Further</h3>
                <ul className="mt-2.5 list-inside list-disc space-y-1 text-xs text-[#92400E]">
                  {evaluation.claimsToRevise.map((claim) => (
                    <li key={claim}>{claim}</li>
                  ))}
                </ul>
              </article>
            )}
          </div>
        </div>
      ) : (
        <div className="card p-8 text-center">
          <MessageSquareText className="mx-auto text-[#7C3AED]" size={26} />
          <h2 className="mt-3 text-base font-bold text-[#1F1F1F]">Start Claim-Defensibility Interview</h2>
          <p className="mt-1 text-xs text-[#4D4B4B]">Generate six resume-grounded questions to audit your depth.</p>
          <button className="button button-primary mt-4 text-xs" onClick={() => void regenerateQuestions()} type="button">
            Generate 6 Questions
          </button>
        </div>
      )}

      <RawJsonPanel data={rawData} />
    </section>
  );
}
