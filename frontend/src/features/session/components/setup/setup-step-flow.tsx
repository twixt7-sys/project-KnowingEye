import {
  ScanFace,
  ShieldCheck,
  Sparkles,
  Video,
  type AppIcon,
} from "@/shared/icons";

import { StepFlow } from "@/shared/components/patterns/step-flow";

export type SetupStep = "rules" | "camera" | "identity" | "ready";

export const SETUP_STEPS: { id: SetupStep; label: string; icon: AppIcon }[] = [
  { id: "rules", label: "Briefing", icon: ShieldCheck },
  { id: "camera", label: "Camera", icon: Video },
  { id: "identity", label: "Identity", icon: ScanFace },
  { id: "ready", label: "Launch", icon: Sparkles },
];

interface SetupStepFlowProps {
  step: SetupStep;
  steps?: { id: SetupStep; label: string; icon: AppIcon }[];
}

/** Setup progress: the shared StepFlow (progress bar + rounded step cards). */
export function SetupStepFlow({ step, steps = SETUP_STEPS }: SetupStepFlowProps) {
  return <StepFlow step={step} steps={steps} />;
}
