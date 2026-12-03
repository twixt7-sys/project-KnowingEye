import { Button } from "@/shared/components/ui/button";

export const DEMO_ACCOUNTS = {
  examiner: { username: "admin", password: "demo" },
  examinee: { username: "student", password: "demo" },
} as const;

interface DemoLoginHintProps {
  /** Fill the real login form with these credentials and submit it. */
  onPick: (username: string, password: string) => void;
  disabled?: boolean;
}

/** Shown on the login page in demo mode: explains the sample data and signs in with one click. */
export default function DemoLoginHint({ onPick, disabled }: DemoLoginHintProps) {
  return (
    <div
      data-testid="demo-login-hint"
      className="mb-5 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm"
    >
      <p className="font-semibold text-foreground">Demo mode</p>
      <p className="mt-1 text-muted-foreground">
        This preview runs on built-in sample data and a simulated live feed. Nothing you do is
        saved. Sign in as <strong className="text-foreground">admin</strong> or{" "}
        <strong className="text-foreground">student</strong> with any password, or use a shortcut:
      </p>
      <div className="mt-3 grid gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onPick(DEMO_ACCOUNTS.examiner.username, DEMO_ACCOUNTS.examiner.password)}
        >
          Sign in as demo examiner
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onPick(DEMO_ACCOUNTS.examinee.username, DEMO_ACCOUNTS.examinee.password)}
        >
          Sign in as demo examinee
        </Button>
      </div>
    </div>
  );
}
