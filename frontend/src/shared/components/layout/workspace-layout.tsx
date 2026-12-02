import { ChevronLeft, LogOut } from "@/shared/icons";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { brand } from "../../../core/config/brand";
import { examineeNav } from "../../../core/config/examinee-nav";
import { examinerNav } from "../../../core/config/examiner-nav";
import { useAuth } from "../../../core/providers/auth-provider";
import { CommandPalette } from "../common/command-palette";
import { useConfirm } from "../common/confirm-dialog";
import { ThemeToggle } from "../common/theme-toggle";
import { VerifyEmailBanner } from "../common/verify-email-banner";
import { Drawer, DrawerContent, DrawerTitle } from "../ui/drawer";
import { cn } from "../ui/utils";
import { BottomNav } from "./bottom-nav";
import { Logo } from "./logo";
import { NAV_ACTIVE_SPRING, navAccentKeyForPath, navAccentVars } from "./nav-accent";
import { SchoolBackground } from "./school-background";
import { WorkspaceTopBar } from "./top-bar";

type WorkspaceRole = "examiner" | "examinee";
type WorkspaceVariant = "default" | "focus";

type WorkspaceLayoutProps = {
  role: WorkspaceRole;
  variant?: WorkspaceVariant;
  children: React.ReactNode;
};

const roleMeta: Record<
  WorkspaceRole,
  { title: string; subtitle: string; nav: typeof examinerNav }
> = {
  examiner: {
    title: "Examiner",
    subtitle: "Control center",
    nav: examinerNav,
  },
  examinee: {
    title: "Examinee",
    subtitle: "Exam workspace",
    nav: examineeNav,
  },
};

function isNavActive(pathname: string, path: string) {
  if (path === "/examiner" || path === "/examinee") {
    return pathname === path;
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function WorkspaceLayout({ role, variant = "default", children }: WorkspaceLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, hasModule } = useAuth();
  const confirm = useConfirm();
  const reduceMotion = Boolean(useReducedMotion());
  const meta = roleMeta[role];
  const isFocus = variant === "focus";
  const navItems = meta.nav.filter((item) => !item.module || hasModule(item.module));

  const handleLogout = async () => {
    const confirmed = await confirm({
      title: "Sign out?",
      description: "You will need to sign in again to access your account.",
      confirmLabel: "Sign out",
      destructive: true,
    });
    if (!confirmed) return;
    logout();
    navigate("/");
  };

  const handleExitQuiz = async () => {
    const confirmed = await confirm({
      title: "Leave exam?",
      description:
        "Your answers are only saved when you submit. Leaving now will discard your progress.",
      confirmLabel: "Leave exam",
      cancelLabel: "Stay",
      destructive: true,
    });
    if (!confirmed) return;
    navigate("/examinee");
  };

  const renderSidebar = (isCollapsed: boolean, floating: boolean, groupId: string) => (
    <LayoutGroup id={groupId}>
      <aside
        className={cn(
          "flex h-full flex-col overflow-hidden bg-sidebar text-sidebar-foreground",
          floating
            ? "rounded-2xl border border-sidebar-border shadow-lg"
            : "border-r border-sidebar-border",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center gap-3 px-4",
            isCollapsed && "justify-center px-2",
          )}
        >
          <Logo className="h-8 w-8 shrink-0 text-sidebar-primary" />
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="truncate font-serif text-[0.9375rem] font-semibold leading-tight tracking-tight">
                {brand.appName}
              </p>
              <p className="truncate font-mono text-[0.625rem] uppercase tracking-[0.14em] text-sidebar-foreground/75">
                {meta.subtitle}
              </p>
            </div>
          )}
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {!isCollapsed && (
            <p className="mb-2 px-3 pt-1 font-mono text-[0.625rem] font-medium uppercase tracking-[0.18em] text-sidebar-foreground/75">
              {meta.title}
            </p>
          )}
          {navItems.map((item) => {
            const active = isNavActive(location.pathname, item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                title={isCollapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                style={navAccentVars(navAccentKeyForPath(item.path))}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-2 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  isCollapsed && "justify-center",
                  active
                    ? "text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="workspace-nav-pill"
                    aria-hidden
                    transition={reduceMotion ? { duration: 0 } : NAV_ACTIVE_SPRING}
                    className="absolute inset-0 rounded-xl bg-sidebar-accent"
                  />
                )}
                <span
                  className={cn(
                    "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                    active ? "module-accent-solid" : "module-accent-soft module-accent-text",
                  )}
                >
                  <item.icon weight={active ? "bold" : "regular"} className="h-4 w-4" />
                </span>
                {!isCollapsed && (
                  <span
                    className={cn(
                      "relative z-10 truncate",
                      active ? "font-semibold" : "font-medium",
                    )}
                  >
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto shrink-0 p-3">
          {!isCollapsed && user && (
            <div className="mb-3 flex items-center gap-2.5 rounded-2xl border border-sidebar-border/70 bg-sidebar-accent/40 px-2.5 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary font-serif text-sm font-semibold text-sidebar-primary-foreground">
                {(user.username?.[0] ?? "?").toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium leading-tight">
                  {user.username}
                </span>
                <span className="block truncate font-mono text-[0.625rem] uppercase tracking-[0.12em] text-sidebar-foreground/75">
                  {user.role}
                </span>
              </span>
            </div>
          )}
          <div className={cn("flex gap-2", isCollapsed ? "flex-col items-center" : "")}>
            <ThemeToggle className="!rounded-full" />
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.96 }}
              onClick={handleLogout}
              title="Sign out"
              className={cn(
                "inline-flex items-center justify-center gap-2 rounded-full border border-sidebar-border px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
                isCollapsed ? "w-full" : "flex-1",
              )}
            >
              <LogOut className="h-4 w-4" />
              {!isCollapsed && "Sign out"}
            </motion.button>
          </div>
        </div>
      </aside>
    </LayoutGroup>
  );

  if (isFocus) {
    return (
      <div className="min-h-screen bg-background">
        {role === "examiner" && <CommandPalette />}
        <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
            <button
              type="button"
              onClick={handleExitQuiz}
              className="inline-flex items-center gap-2 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
              Back to exams
            </button>
            <div className="flex items-center gap-2">
              <Logo className="h-6 w-6 text-primary" />
              <span className="hidden font-mono text-xs uppercase tracking-[0.14em] sm:inline">
                {meta.title} session
              </span>
            </div>
            <div className="w-24" />
          </div>
        </header>
        <main>{children}</main>
      </div>
    );
  }

  const showBottomNav = role === "examinee";

  return (
    <div className="relative flex min-h-screen bg-background">
      <SchoolBackground variant="workspace" fixed />
      {role === "examiner" && <CommandPalette />}
      <div
        className={cn(
          "sticky top-0 z-20 hidden h-dvh shrink-0 p-3 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block",
          collapsed ? "w-[5.5rem]" : "w-[17rem]",
        )}
      >
        {renderSidebar(collapsed, true, "sidebar-desktop")}
      </div>

      <Drawer open={mobileOpen} onOpenChange={setMobileOpen} direction="left">
        <DrawerContent className="h-full max-h-none w-[min(100%,16rem)] rounded-none border-r p-0">
          <DrawerTitle className="sr-only">Navigation</DrawerTitle>
          {renderSidebar(false, false, "sidebar-drawer")}
        </DrawerContent>
      </Drawer>

      <div className="relative z-10 flex min-h-screen min-w-0 flex-1 flex-col">
        <WorkspaceTopBar
          title={meta.title}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((v) => !v)}
          onOpenMobileNav={() => setMobileOpen(true)}
          user={user}
          showAlerts={role === "examiner"}
        />

        <main
          className={cn(
            "relative z-10 flex min-h-0 flex-1 flex-col",
            showBottomNav &&
              "max-lg:pb-[calc(var(--bottom-nav-height,5rem)+env(safe-area-inset-bottom,0px))]",
          )}
        >
          <div className="mx-auto flex w-full max-w-7xl min-h-0 flex-1 flex-col px-4 py-4 sm:px-6 sm:py-5">
            <VerifyEmailBanner />
            {children}
          </div>
        </main>
      </div>

      {showBottomNav && (
        <BottomNav items={navItems} isActive={(path) => isNavActive(location.pathname, path)} />
      )}
    </div>
  );
}
