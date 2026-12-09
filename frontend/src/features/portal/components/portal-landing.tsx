import { motion } from "motion/react";
import { Link } from "react-router";

import { brand } from "@/core/config/brand";
import {
  AccentChip,
  FloatingSeals,
  HeroBlobs,
} from "@/features/marketing/components/marketing-primitives";
import { Button } from "@/shared/components/ui/button";
import { type AppIcon, ArrowRight } from "@/shared/icons";
import { type AccentKey, accentStyle } from "@/shared/lib/accent-style";
import { cardEnterAt, pageEnter, pressable, useMotionSafe } from "@/shared/lib/motion";

export type PortalHighlight = {
  icon: AppIcon;
  title: string;
  text: string;
};

type PortalLandingProps = {
  kicker: string;
  title: string;
  description: string;
  signInLabel: string;
  /** Where to send the user after signing in. */
  returnTo: string;
  accent: AccentKey;
  highlights: readonly PortalHighlight[];
};

/** Signed-out landing for a portal: Theria hero card + accent highlight cards + sign-in CTA. */
export function PortalLanding({
  kicker,
  title,
  description,
  signInLabel,
  returnTo,
  accent,
  highlights,
}: PortalLandingProps) {
  const { safe, reduced } = useMotionSafe();

  return (
    <section
      style={accentStyle(accent)}
      className="mx-auto flex min-h-[calc(100vh-14rem)] w-full max-w-5xl flex-col justify-center py-6 sm:py-10"
    >
      <motion.div
        {...safe(pageEnter)}
        className="relative overflow-hidden rounded-3xl border border-border/60 bg-card/90 shadow-lg backdrop-blur-md"
      >
        <HeroBlobs />
        <div className="relative grid lg:grid-cols-[1.15fr_1fr]">
          {/* Copy + actions */}
          <div className="flex flex-col justify-between p-6 sm:p-10">
            <div>
              <p className="module-accent-soft module-accent-text inline-flex items-center rounded-full px-3 py-1 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em]">
                {kicker}
              </p>
              <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                {title}
              </h1>
              <p className="mt-3 max-w-md text-muted-foreground">{description}</p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="h-12 rounded-xl bg-gradient-to-r from-primary via-primary to-secondary px-6 font-semibold text-primary-foreground shadow-none hover:brightness-[1.06]"
                >
                  <Link to="/login" state={{ from: { pathname: returnTo } }}>
                    {signInLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="h-12">
                  <Link to="/">Back to home</Link>
                </Button>
              </div>
            </div>

            <div className="mt-10 flex items-center gap-4 border-t border-border/60 pt-6">
              <FloatingSeals size="sm" />
              <p className="text-xs leading-snug text-muted-foreground">
                {brand.institutionName}
                <span className="block font-mono text-[0.625rem] uppercase tracking-[0.12em]">
                  {brand.departmentName}
                </span>
              </p>
            </div>
          </div>

          {/* Highlight cards */}
          <div className="relative space-y-3 border-t border-border/60 bg-muted/25 p-5 sm:p-8 lg:border-l lg:border-t-0">
            {highlights.map((item, i) => (
              <motion.div
                key={item.title}
                {...safe(cardEnterAt(i + 1))}
                whileHover={reduced ? undefined : { y: -4 }}
                {...(reduced ? {} : pressable)}
                className="flex items-start gap-3.5 rounded-2xl border border-border/60 bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
              >
                <AccentChip icon={item.icon} accent={accent} />
                <span>
                  <span className="block font-medium leading-tight">{item.title}</span>
                  <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                    {item.text}
                  </span>
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>
    </section>
  );
}
