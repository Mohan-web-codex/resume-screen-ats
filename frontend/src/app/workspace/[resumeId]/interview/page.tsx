"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardCheck, LoaderCircle, MessageSquareText, Sparkles } from "lucide-react";
import type { SkillProjectsResponse, StressInterviewEvaluation, StressInterviewStartResponse } from "@resume-screening/shared/types";
import {
  analyzeDreamJob, evaluateStressInterview, generateSkillProjects, getResume, getSkillProjects, startStressInterview,
} from "@/lib/apiClient";
import { WorkspacePage } from "@/components/WorkspacePage";
import { useToast } from "@/components/layout/ToastProvider";

export default function InterviewPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const { toast } = useToast();
  const [targetRole, setTargetRole] = useState("");
  const [session, setSession] = useState<StressInterviewStartResponse | null>(null);
  const [projects, setProjects] = useState<SkillProjectsResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluation, setEvaluation] = useState<StressInterviewEvaluation | null>(null);
  const [completedMilestones, setCompletedMilestones] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const data = { session, evaluation, projects };

  useEffect(() => {
    let active = true;
    void Promise.all([getResume(resumeId), getSkillProjects(resumeId)])
      .then(([resume, savedProjects]) => {
        if (!active) return;
        setTargetRole(resume.selectedDreamJob ?? "");
        setProjects(savedProjects);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load projects for this resume."); });
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(`resumescreen-project-checks-${resumeId}`) ?? "[]");
      if (Array.isArray(saved)) setCompletedMilestones(saved.filter((item): item is string => typeof item === "string"));
    } catch (cause) { console.error("Could not load project checklist state.", cause); }
    return () => { active = false; };
  }, [resumeId]);

  async function generateProjects() {
    setBusy("projects"); setError("");
    try {
      const role = targetRole.trim();
      const gap = role ? await analyzeDreamJob(resumeId, { targetRole: role }) : null;
      const missingSkills = gap ? [...gap.missingCoreSkills, ...gap.missingTrendingSkills, ...gap.missingNiceToHave] : undefined;
      const result = await generateSkillProjects(resumeId, {
        ...(role ? { targetRole: role } : {}),
        ...(missingSkills?.length ? { missingSkills } : {}),
      });
      setProjects(result);
      toast("Scoped micro-projects generated and saved.", "success");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Project generation failed.";
      setError(message); toast(message, "error");
    } finally { setBusy(""); }
  }

  function toggleMilestone(key: string) {
    setCompletedMilestones((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      localStorage.setItem(`resumescreen-project-checks-${resumeId}`, JSON.stringify(next));
      return next;
    });
  }

  async function start() {
    setBusy("start"); setError(""); setEvaluation(null);
    try {
      const next = await startStressInterview(resumeId, targetRole.trim() || undefined);
      setSession(next); setAnswers({});
      toast("Six claim-targeted questions are ready.", "success");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not start the interview.";
      setError(message); toast(message, "error");
    } finally { setBusy(""); }
  }

  async function submit() {
    if (!session) return;
    setBusy("evaluate"); setError("");
    try {
      const result = await evaluateStressInterview(resumeId, {
        sessionId: session.sessionId,
        answers: session.questions.map((question) => ({ questionId: question.questionId, answer: answers[question.questionId] ?? "" })),
      });
      setEvaluation(result); toast("Interview answers evaluated.", "success");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Interview evaluation failed.";
      setError(message); toast(message, "error");
    } finally { setBusy(""); }
  }

  return (
    <WorkspacePage title="Skills Roadmap & Stress-Test Interview" description="Build evidence for skill gaps and practice defending the exact claims in your resume." data={data}>
      {error && <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      <div className="interview-workspace-grid">
        <section className="interview-project-column">
          <article className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Skills roadmap</p><h2 className="mt-1 font-semibold text-slate-900">Proof-of-skill projects</h2></div><Link className="text-sm font-semibold text-indigo-700" href={`/workspace/${resumeId}/dream-job`}>Role matcher →</Link></div>
            <p className="mt-2 text-sm text-slate-600">Generate practical 3–7 day projects that pair existing resume skills with target-role gaps.</p>
            <button className="mt-4 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void generateProjects()} type="button">
              {busy === "projects" ? <LoaderCircle className="mr-1 inline animate-spin" size={15} /> : <Sparkles className="mr-1 inline" size={15} />}Generate Scoped Micro-Projects
            </button>
          </article>
          {projects?.projects.map((project) => <article className="mt-4 rounded-2xl border border-slate-200 bg-white p-5" key={project.id}>
            <div className="flex items-start justify-between gap-2"><h3 className="font-semibold text-slate-900">{project.title}</h3><span className="pill pill-blue">{project.durationDays} days</span></div>
            <p className="mt-2 text-sm text-slate-600">{project.objective}</p>
            <p className="mt-3 text-xs font-semibold text-indigo-700">{project.skills.join(" · ")}</p>
            <p className="mt-3 text-sm text-slate-700"><b>Architecture:</b> {project.architectureOverview}</p>
            <h4 className="mt-4 text-xs font-bold uppercase text-slate-500">Daily milestones</h4>
            <ul className="mt-2 space-y-2">{project.dailyMilestones.map((item) => {
              const key = `${project.id}:${item.day}`;
              return <li key={key}><label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700"><input checked={completedMilestones.includes(key)} className="mt-1 accent-indigo-600" onChange={() => toggleMilestone(key)} type="checkbox" /><span className={completedMilestones.includes(key) ? "line-through opacity-60" : ""}><b>Day {item.day}:</b> {item.milestone}</span></label></li>;
            })}</ul>
            <p className="mt-3 text-xs text-slate-500">Deliverables: {project.deliverables.join(" · ")}</p>
            <blockquote className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{project.draftBullet}</blockquote>
            <button className="mt-3 text-xs font-semibold text-indigo-700" onClick={() => {
              void navigator.clipboard.writeText(project.draftBullet)
                .then(() => toast("Draft bullet copied.", "success"))
                .catch((cause: unknown) => toast(cause instanceof Error ? cause.message : "Could not access clipboard.", "error"));
            }} type="button">Copy Draft Bullet</button>
          </article>)}
          {!projects?.projects.length && <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">Your saved micro-projects will appear here. Generate a role gap first or use the button above.</p>}
        </section>

        <section className="interview-audit-column">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row">
            <input className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm" onChange={(event) => setTargetRole(event.target.value)} placeholder="Optional target role" value={targetRole} />
            <button className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void start()} type="button">
              {busy === "start" ? "Preparing…" : <><MessageSquareText className="mr-1 inline" size={15} />Start 6-Question Audit</>}
            </button>
          </div>
          {session && <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between gap-3"><div><p className="eyebrow">Claim-defensibility audit</p><h2 className="mt-1 text-lg font-semibold">Six resume-grounded questions</h2></div><span className="pill pill-red">Testing Resume Claims</span></div>
            <div className="space-y-4">{session.questions.map((question, index) => <article className="rounded-xl border border-slate-200 p-4" key={question.questionId}>
              <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-900">Question {index + 1}</h3><span className="pill">{question.difficulty.replaceAll("_", " ")}</span></div>
              <p className="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-semibold text-rose-900">Testing resume claim: “{question.claim}”</p>
              <p className="mt-3 text-sm font-medium leading-6 text-slate-800">{question.question}</p>
              <label className="field-label mt-3">Your technical defense<textarea aria-label={`Answer to question ${index + 1}`} className="field" onChange={(event) => setAnswers((current) => ({ ...current, [question.questionId]: event.target.value }))} placeholder="Describe your contribution, decisions, trade-offs, and evidence." rows={4} value={answers[question.questionId] ?? ""} /></label>
            </article>)}</div>
            <button className="button button-primary mt-4" disabled={Boolean(busy)} onClick={() => void submit()} type="button">
              {busy === "evaluate" ? <LoaderCircle className="animate-spin" size={15} /> : <ClipboardCheck size={15} />}Submit & Evaluate Answers
            </button>
          </section>}
          {!session && <section className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-7 text-center"><MessageSquareText className="mx-auto text-orange-600" size={26} /><h2 className="mt-3 font-semibold">Interview readiness audit</h2><p className="mt-2 text-sm text-slate-600">Start a session to receive six technical questions tied to claims in this resume.</p></section>}
          {evaluation && <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-bold text-slate-900">Evaluation Results</h2>
            <div className="mt-4 space-y-3">{evaluation.evaluations.map((item, index) => <article className={`rounded-xl border p-4 ${item.defensibility === "defensible" ? "border-green-600 bg-emerald-50" : item.defensibility === "red_flag" ? "border-red-600 bg-rose-50" : "border-amber-600 bg-amber-50"}`} key={item.questionId}>
              <div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-slate-900">Q{index + 1} · {item.technicalDepthScore}/100 · {item.defensibility.replaceAll("_", " ")}</strong><span className="text-xs text-slate-500">{item.claim}</span></div>
              <p className="mt-2 text-sm text-slate-700">{item.feedback}</p>
            </article>)}</div>
            <p className="mt-4 text-sm text-slate-600"><strong>Claims to prepare:</strong> {evaluation.claimsToRevise.join(" · ") || "No low-confidence claims flagged."}</p>
          </section>}
        </section>
      </div>
    </WorkspacePage>
  );
}
