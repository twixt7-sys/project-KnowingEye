import { motion } from "motion/react";

import { brand } from "@/core/config/brand";
import { Lightbulb, MapPin, Target } from "@/shared/icons";
import { accentStyle } from "@/shared/lib/accent-style";
import { cardEnterAt, pageEnter, useMotionSafe } from "@/shared/lib/motion";
import {
  AccentChip,
  FloatingSeals,
  HeroBlobs,
  SectionHeading,
  SoftPanel,
  StampChip,
  TickList,
  accentAt,
} from "./marketing-primitives";

const team = [
  { name: "Saturnino C. Ancog III" },
  { name: "Khrisha Marie O. Cavan" },
  { name: "Kervy N. Cadiente" },
  { name: "Twixt Jasley J. Tamera" },
];

const objectives = [
  "Develop exam creation and management system",
  "Implement session-guided online examinations",
  "Capture and store video streams and session logs",
  "Analyze facial presence, gaze, and posture in real time",
  "Detect suspicious behaviors using AI models",
  "Generate behavioral reports and anomaly flags",
  "Provide an administrative analytics dashboard",
  "Evaluate system usability, functionality, and effectiveness",
];

const includedScope = [
  "Web-based examination platform",
  "Real-time webcam monitoring",
  "Facial detection and posture analysis",
  "Behavior scoring and anomaly detection",
  "Admin dashboard with reports",
  "Session logging and storage",
];

const outOfScope = [
  "Mobile application support",
  "External system integrations",
  "Biometric hardware devices",
  "Nationwide deployment",
];

export function AboutPage() {
  const { safe, reduced } = useMotionSafe();

  return (
    <div className="mx-auto w-full max-w-6xl py-4">
      {/* Hero */}
      <motion.header
        {...safe(pageEnter)}
        className="relative mx-auto mb-12 max-w-3xl overflow-hidden rounded-3xl border border-border/60 bg-card/90 px-5 py-10 text-center shadow-lg backdrop-blur-md sm:mb-16 sm:px-10 sm:py-12"
      >
        <HeroBlobs />
        <div className="relative">
          <StampChip>Capstone Project 2026</StampChip>
          <h1 className="mt-5 font-serif text-3xl font-semibold tracking-tight sm:text-5xl">
            About Knowing Eye
          </h1>
          <p className="mx-auto mt-4 max-w-2xl font-serif text-base italic leading-relaxed text-muted-foreground sm:text-lg">
            A Web-Based Examination Platform with Behavior Monitoring Using Facial and Postural
            Analysis
          </p>
        </div>
      </motion.header>

      {/* Problem / Solution dossier */}
      <section className="mb-16 sm:mb-24">
        <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
          <motion.div {...safe(cardEnterAt(0))}>
            <SoftPanel className="relative h-full overflow-hidden p-6 sm:p-8">
              <AccentChip icon={Lightbulb} accent="reports" />
              <p className="mt-4 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-primary">
                The problem
              </p>
              <p className="mt-3 font-serif text-lg font-medium leading-relaxed tracking-tight sm:text-xl">
                Online examination systems lack reliable real-time monitoring, leading to increased
                risk of cheating and heavy reliance on manual supervision.
              </p>
            </SoftPanel>
          </motion.div>
          <motion.div {...safe(cardEnterAt(1))}>
            <SoftPanel className="relative h-full overflow-hidden p-6 sm:p-8">
              <AccentChip icon={Target} accent="monitoring" />
              <p className="mt-4 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-primary">
                Our solution
              </p>
              <p className="mt-3 font-serif text-lg font-medium leading-relaxed tracking-tight sm:text-xl">
                A full-stack examination platform with AI-powered behavioral monitoring — computer
                vision and deep learning working to protect exam integrity, automatically.
              </p>
            </SoftPanel>
          </motion.div>
        </div>
      </section>

      {/* Objectives ledger */}
      <section className="mb-16 sm:mb-24">
        <SectionHeading
          kicker="Project objectives"
          title="What this project set out to do"
          description="To design and develop a centralized web-based examination platform with integrated real-time behavioral monitoring."
        />
        <SoftPanel className="mx-auto max-w-4xl overflow-hidden">
          <ol className="grid md:grid-cols-2">
            {objectives.map((objective, index) => (
              <li
                key={objective}
                className="flex items-baseline gap-4 border-b border-border/60 px-6 py-4 last:border-b-0 md:odd:border-r md:[&:nth-last-child(2)]:border-b-0"
              >
                <span className="font-mono text-xs font-medium tabular-nums text-primary">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <p className="text-sm leading-relaxed text-foreground/85">{objective}</p>
              </li>
            ))}
          </ol>
        </SoftPanel>
      </section>

      {/* Scope */}
      <section className="mb-16 sm:mb-24">
        <SectionHeading
          kicker="Boundaries"
          title="System Scope"
          description="What the platform covers today — and what it deliberately leaves out."
        />
        <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
          <SoftPanel className="p-6 sm:p-7">
            <p className="flex items-center gap-2 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-status-safe">
              <span className="h-1.5 w-1.5 rounded-full bg-status-safe" aria-hidden />
              Included features
            </p>
            <TickList items={includedScope} tone="safe" className="mt-4" />
          </SoftPanel>
          <SoftPanel className="bg-muted/40 p-6 sm:p-7">
            <p className="flex items-center gap-2 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60" aria-hidden />
              Out of scope
            </p>
            <TickList items={outOfScope} tone="muted" className="mt-4" />
          </SoftPanel>
        </div>
      </section>

      {/* Team registry */}
      <section className="mb-16 sm:mb-24">
        <SectionHeading
          kicker="The registry"
          title="Development Team"
          description={`${brand.departmentName} · ${brand.institutionName}`}
        />
        <div className="mx-auto grid max-w-4xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {team.map((member, i) => (
            <motion.div
              key={member.name}
              {...safe(cardEnterAt(i))}
              whileHover={reduced ? undefined : { y: -4 }}
              className="relative rounded-3xl border border-border/60 bg-card/90 p-6 pt-7 text-center shadow-sm backdrop-blur-sm transition-shadow hover:shadow-lg"
            >
              <span
                className="absolute left-4 top-3 font-mono text-xs tracking-[0.14em] text-muted-foreground/70"
                aria-hidden
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <div
                style={accentStyle(accentAt(i))}
                className="module-accent-soft module-accent-text mx-auto flex h-16 w-16 items-center justify-center rounded-2xl font-serif text-2xl font-semibold"
              >
                {member.name.charAt(0)}
              </div>
              <h3 className="mt-4 font-serif text-[0.9975rem] font-semibold leading-snug tracking-tight">
                {member.name}
              </h3>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Institution band */}
      <section className="mb-8">
        <SoftPanel className="relative mx-auto max-w-3xl overflow-hidden px-6 py-8 text-center shadow-lg sm:px-10">
          <HeroBlobs />
          <div className="relative">
            <FloatingSeals />
            <h2 className="mt-5 font-serif text-2xl font-semibold tracking-tight">
              {brand.institutionName}
            </h2>
            <p className="mt-1 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-primary">
              {brand.departmentName}
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              Compostela, Davao de Oro, Philippines
            </p>
          </div>
        </SoftPanel>
      </section>
    </div>
  );
}
