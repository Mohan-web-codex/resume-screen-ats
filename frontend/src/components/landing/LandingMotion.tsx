"use client";

import type { ReactNode } from "react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";

const CRISP_EASE = [0.22, 1, 0.36, 1] as const;

export const LANDING_VIEWPORT = {
  once: true,
  amount: 0.18,
  margin: "0px 0px -48px 0px",
} as const;

export interface HeadingSegment {
  text: string;
  className?: string;
}

export function LandingMotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function HeroEyebrowPill({
  label,
  className = "",
}: {
  label: string;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className={`landing-shimmer-pill inline-flex w-fit items-center gap-2 rounded-full border border-[#393939] bg-[#2C2B2B]/90 px-3.5 py-1.5 text-xs font-semibold text-[#E4CFFD] ${className}`}
      initial={reduced ? false : { opacity: 0.92, y: 4 }}
      transition={{ duration: 0.28, ease: CRISP_EASE }}
    >
      {!reduced && <span aria-hidden="true" className="landing-shimmer-sweep" />}
      <span
        aria-hidden="true"
        className="relative inline-flex h-2 w-2 shrink-0 rounded-full bg-[#37BB40]"
      />
      <span className="relative z-[1] tracking-tight">{label}</span>
    </motion.div>
  );
}

const motionHeadingMap = {
  h1: motion.h1,
  h2: motion.h2,
  h3: motion.h3,
} as const;

export function KineticHeading({
  as = "h2",
  segments,
  text,
  mode = "inView",
  className = "",
  id,
}: {
  as?: "h1" | "h2" | "h3";
  segments?: HeadingSegment[];
  text?: string;
  mode?: "mount" | "inView";
  className?: string;
  id?: string;
}) {
  const reduced = useReducedMotion();
  const resolvedSegments: HeadingSegment[] =
    segments ?? (text ? [{ text }] : []);

  const wordTokens: Array<{ word: string; className?: string; trailingSpace: boolean }> = [];
  resolvedSegments.forEach((segment, segIdx) => {
    const words = segment.text.trim().split(/\s+/u).filter(Boolean);
    words.forEach((word, wordIdx) => {
      const isLastOverall =
        segIdx === resolvedSegments.length - 1 && wordIdx === words.length - 1;
      wordTokens.push({
        word,
        className: segment.className,
        trailingSpace: !isLastOverall,
      });
    });
  });

  const totalWords = wordTokens.length;
  const duration = 0.24;
  const maxStaggerSpan = 0.195;
  const stepDelay = totalWords > 1 ? Math.min(0.055, maxStaggerSpan / (totalWords - 1)) : 0;

  if (reduced) {
    const StaticTag = as;
    return (
      <StaticTag className={className} id={id}>
        {wordTokens.map((token, idx) => (
          <span className={token.className} key={`${token.word}-${idx}`}>
            {token.word}
            {token.trailingSpace ? " " : ""}
          </span>
        ))}
      </StaticTag>
    );
  }

  const MotionTag = motionHeadingMap[as];

  return (
    <MotionTag
      animate={mode === "mount" ? "visible" : undefined}
      className={className}
      id={id}
      initial="hidden"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stepDelay,
          },
        },
      }}
      viewport={mode === "inView" ? LANDING_VIEWPORT : undefined}
      whileInView={mode === "inView" ? "visible" : undefined}
    >
      {wordTokens.map((token, idx) => (
        <span key={`${token.word}-${idx}`}>
          <span className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]">
            <motion.span
              className={`inline-block ${token.className ?? ""}`}
              variants={{
                hidden: { opacity: 0, y: 18 },
                visible: {
                  opacity: 1,
                  y: 0,
                  transition: { duration, ease: CRISP_EASE },
                },
              }}
            >
              {token.word}
            </motion.span>
          </span>
          {token.trailingSpace ? " " : ""}
        </span>
      ))}
    </MotionTag>
  );
}

export function ScrollReveal({
  children,
  className = "",
  delay = 0,
  distance = 16,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  distance?: number;
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: distance }}
      transition={{ duration: 0.34, delay, ease: CRISP_EASE }}
      viewport={LANDING_VIEWPORT}
      whileInView={{ opacity: 1, y: 0 }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGroup({
  children,
  className = "",
  itemCount = 4,
}: {
  children: ReactNode;
  className?: string;
  itemCount?: number;
}) {
  const reduced = useReducedMotion();
  const staggerDelay = itemCount > 5 ? 0.06 : 0.075;

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial="hidden"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
            delayChildren: 0.03,
          },
        },
      }}
      viewport={LANDING_VIEWPORT}
      whileInView="visible"
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.32, ease: CRISP_EASE },
        },
      }}
    >
      {children}
    </motion.div>
  );
}
