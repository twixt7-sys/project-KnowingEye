import { motion } from "motion/react";
import { Link } from "react-router";

import { brand } from "@/core/config/brand";
import { Logo } from "@/shared/components/layout/logo";
import { Button } from "@/shared/components/ui/button";
import { ArrowRight, GraduationCap, UserCog } from "@/shared/icons";
import { accentStyle } from "@/shared/lib/accent-style";
import { cardEnterAt, pageEnter, pressable, useMotionSafe } from "@/shared/lib/motion";
import { AccentChip, FloatingSeals, HeroBlobs } from "./marketing-primitives";

const portals = [
  {
    index: "01",
    title: "Examiner",
    description: "Create exams, monitor sessions, and review reports.",
    to: "/examiner",
    icon: UserCog,
    accent: "exams",
  },
  {
    index: "02",
    title: "Examinee",
    description: "Take assigned exams and view your results.",
    to: "/examinee",
    icon: GraduationCap,
    accent: "monitoring",
  },
] as const;

export function HomePage() {
  const { safe, reduced } = useMotionSafe();

  return (
    <section className="landing-home mx-auto w-full max-w-4xl text-center">
      <motion.div
        {...safe(pageEnter)}
        className="relative mx-auto mb-10 max-w-2xl overflow-hidden rounded-3xl border border-border/60 bg-card/90 px-5 pb-9 pt-9 shadow-lg backdrop-blur-md sm:mb-12 sm:px-10 sm:pb-12 sm:pt-12"
      >
        <HeroBlobs />
        <div className="relative">
          <FloatingSeals />

          <div className="mt-6 flex justify-center" aria-hidden>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10">
              <Logo className="h-7 w-7" />
            </span>
          </div>

          <p className="mt-4 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.2em] text-primary">
            {brand.institutionName}
          </p>
          <p className="mt-1.5 font-mono text-xs leading-snug tracking-[0.06em] text-muted-foreground">
            {brand.institutionUnit}
          </p>

          <div className="mt-6 border-t border-border/60 pt-6">
            <h1 className="font-serif text-[2.5rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              {brand.appName}
            </h1>
            <p className="mt-3 text-base font-medium leading-snug text-foreground/70 sm:text-lg">
              {brand.tagline}
            </p>
          </div>

          <p className="mx-auto mt-6 max-w-md text-[0.9375rem] leading-relaxed text-muted-foreground">
            Secure, monitored online examinations for {brand.institutionName}, built for fair
            assessment and academic integrity.
          </p>
        </div>
      </motion.div>

      <p className="mb-5 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.18em] text-muted-foreground">
        Choose your portal
      </p>

      <div className="mx-auto grid max-w-2xl gap-4 sm:grid-cols-2 sm:gap-5">
        {portals.map((portal, i) => (
          <motion.div
            key={portal.title}
            {...safe(cardEnterAt(i + 1))}
            whileHover={reduced ? undefined : { y: -4 }}
            {...(reduced ? {} : pressable)}
          >
            <Link
              to={portal.to}
              style={accentStyle(portal.accent)}
              className="landing-portal-card group relative flex h-full flex-col overflow-hidden rounded-3xl border border-border/60 bg-card/90 p-6 text-left shadow-sm backdrop-blur-sm transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-7"
            >
              <div className="flex items-start justify-between">
                <AccentChip icon={portal.icon} accent={portal.accent} className="h-12 w-12" />
                <span
                  className="font-mono text-xs tracking-[0.14em] text-muted-foreground/70"
                  aria-hidden
                >
                  {portal.index}
                </span>
              </div>
              <h2 className="mt-5 font-serif text-xl font-semibold tracking-tight">
                {portal.title}
              </h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                {portal.description}
              </p>
              <span className="module-accent-text mt-5 inline-flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.1em]">
                Open portal
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </span>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:mt-10">
        <Button asChild variant="outline">
          <Link to="/features">Explore features</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/about">About the project</Link>
        </Button>
      </div>
    </section>
  );
}
