import { motion } from "motion/react";
import { Link } from "react-router";

import { HeroBlobs } from "@/features/marketing/components/marketing-primitives";
import { Button } from "@/shared/components/ui/button";
import { ArrowLeft, Home } from "@/shared/icons";
import { pageEnter, useMotionSafe } from "@/shared/lib/motion";

export function NotFound() {
  const { safe } = useMotionSafe();

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <motion.div
        {...safe(pageEnter)}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-border/60 bg-card/90 px-6 py-10 text-center shadow-lg backdrop-blur-md sm:px-10 sm:py-12"
      >
        <HeroBlobs />
        <div className="relative">
          <p className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-primary">
            Page not found
          </p>
          <h1 className="mt-4 bg-gradient-to-r from-primary via-primary to-secondary bg-clip-text font-serif text-8xl font-semibold tracking-tight text-transparent sm:text-9xl">
            404
          </h1>
          <p className="mx-auto mt-2 font-mono text-[0.6875rem] uppercase tracking-[0.18em] text-muted-foreground">
            — this record does not exist —
          </p>
          <p className="mx-auto mt-6 max-w-sm text-muted-foreground">
            The page you're looking for doesn't exist or has been moved.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="h-12 rounded-xl bg-gradient-to-r from-primary via-primary to-secondary px-6 font-semibold text-primary-foreground shadow-none hover:brightness-[1.06]"
            >
              <Link to="/">
                <Home className="h-4 w-4" />
                Go home
              </Link>
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="h-12"
              onClick={() => window.history.back()}
            >
              <ArrowLeft className="h-4 w-4" />
              Go back
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
