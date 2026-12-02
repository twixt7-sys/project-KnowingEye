import { Activity, Camera, CheckCircle, FileText } from "@/shared/icons";
import { Navigate } from "react-router";

import { useAuth } from "@/core/providers/auth-provider";
import { StudentDashboardPage } from "@/features/dashboard/components/student-dashboard-page";
import { PortalLanding } from "./portal-landing";

const highlights = [
  {
    icon: FileText,
    title: "Available exams",
    text: "See what is scheduled and start when ready.",
  },
  {
    icon: Camera,
    title: "Monitored sessions",
    text: "Your webcam helps keep the process fair.",
  },
  {
    icon: CheckCircle,
    title: "Results",
    text: "Review scores and session history after submission.",
  },
];

function ExamineeLanding() {
  return (
    <PortalLanding
      kicker="Examinee portal"
      title="Take your exam in a clear, guided flow"
      description="Access assigned exams, follow simple instructions, and submit answers in a monitored environment."
      signInLabel="Sign in as examinee"
      returnTo="/examinee"
      accent="monitoring"
      highlights={highlights}
    />
  );
}

export function ExamineePortalPage() {
  const { isAuthenticated, isStudent, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Activity className="h-8 w-8 animate-pulse text-primary" />
      </div>
    );
  }

  if (isAuthenticated && isStudent) {
    return <StudentDashboardPage />;
  }

  if (isAuthenticated && !isStudent) {
    return <Navigate to="/examiner" replace />;
  }

  return <ExamineeLanding />;
}
