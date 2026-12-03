import { Activity, BarChart3, ClipboardList, Eye } from "@/shared/icons";
import { Navigate } from "react-router";

import { useAuth } from "@/core/providers/auth-provider";
import { ExaminerDashboardPage } from "@/features/dashboard/components/examiner-dashboard-page";
import { PortalLanding } from "./portal-landing";

const highlights = [
  {
    icon: ClipboardList,
    title: "Exam management",
    text: "Create, publish, and archive exams.",
  },
  {
    icon: Eye,
    title: "Live monitoring",
    text: "Watch sessions and review alerts in real time.",
  },
  {
    icon: BarChart3,
    title: "Reports",
    text: "Analyze outcomes and export integrity data.",
  },
];

function ExaminerLanding() {
  return (
    <PortalLanding
      kicker="Examiner portal"
      title="Run exams with confidence"
      description="Set up assessments, monitor live behavior, and review reports from one focused workspace."
      signInLabel="Sign in as examiner"
      returnTo="/examiner"
      accent="exams"
      highlights={highlights}
    />
  );
}

export function ExaminerPortalPage() {
  const { isAuthenticated, isStaff, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Activity className="h-8 w-8 animate-pulse text-primary" />
      </div>
    );
  }

  if (isAuthenticated && isStaff) {
    return <ExaminerDashboardPage />;
  }

  if (isAuthenticated && !isStaff) {
    return <Navigate to="/examinee" replace />;
  }

  return <ExaminerLanding />;
}
