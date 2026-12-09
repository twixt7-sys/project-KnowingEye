import { LogOut, Menu, X } from "@/shared/icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { brand } from "../../../core/config/brand";
import { useAuth } from "../../../core/providers/auth-provider";
import { useConfirm } from "../common/confirm-dialog";
import { ThemeToggle } from "../common/theme-toggle";
import { Button } from "../ui/button";
import { cn } from "../ui/utils";
import { Logo } from "./logo";
import { CHROME_SURFACE } from "./nav-accent";
import { HeaderNavLink } from "./nav-pill";

const SHEET_TRANSITION = { duration: 0.18, ease: "easeOut" } as const;

const CIRCLE =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full! p-0! text-chrome-foreground! outline-none transition-colors focus-visible:ring-2 focus-visible:ring-chrome-indicator";

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, isAuthenticated } = useAuth();
  const confirm = useConfirm();
  const reduceMotion = Boolean(useReducedMotion());

  const navItems = [
    { name: "Home", path: "/" },
    { name: "Features", path: "/features" },
    { name: "About", path: "/about" },
  ];

  const portals = [
    { name: "Examiner", path: "/examiner" },
    { name: "Examinee", path: "/examinee" },
  ];

  const isActive = (path: string) => location.pathname === path;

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
    setMobileMenuOpen(false);
  };

  return (
    <header className="public-header fixed inset-x-0 top-0 z-50 w-full border-0! bg-transparent! text-foreground! shadow-none! backdrop-blur-none">
      <nav className="relative mx-auto max-w-7xl px-3 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4 lg:px-6">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className={cn(
              "public-header-brand flex h-10 min-w-0 items-center gap-2.5 rounded-full px-3.5 text-chrome-foreground! outline-none hover:bg-chrome-active! hover:text-chrome-foreground! hover:opacity-100! focus-visible:ring-2 focus-visible:ring-chrome-indicator",
              CHROME_SURFACE,
            )}
          >
            <Logo className="h-6 w-6 shrink-0" />
            <span className="truncate font-serif text-base font-semibold tracking-tight">
              {brand.appName}
            </span>
          </Link>

          <div
            className={cn(
              "hidden h-10 items-center gap-0.5 rounded-full px-1 md:flex",
              CHROME_SURFACE,
            )}
          >
            {navItems.map((item) => (
              <HeaderNavLink
                key={item.path}
                to={item.path}
                active={isActive(item.path)}
                reduceMotion={reduceMotion}
                layoutId="public-header-pill"
              >
                {item.name}
              </HeaderNavLink>
            ))}
            <span className="public-header-divider mx-1.5 h-4 w-px bg-chrome-border!" aria-hidden />
            {portals.map((item) => (
              <HeaderNavLink
                key={item.path}
                to={item.path}
                portal
                active={isActive(item.path)}
                reduceMotion={reduceMotion}
                layoutId="public-header-pill"
              >
                {item.name}
              </HeaderNavLink>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeToggle
              className={cn(
                "public-header-theme-toggle border-chrome-border! bg-chrome! hover:bg-chrome-active! [&_svg]:text-chrome-foreground! shadow-lg",
                CIRCLE,
              )}
            />
            {isAuthenticated ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className={cn(
                  "public-header-btn-outline hidden h-10 rounded-full px-4 text-chrome-foreground! hover:text-chrome-foreground! sm:inline-flex",
                  "border-chrome-border! bg-chrome! hover:bg-chrome-active! shadow-lg",
                )}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            ) : (
              <Button
                asChild
                size="sm"
                className="public-header-btn-cta hidden h-10 rounded-full border-0! bg-primary! px-5 text-primary-foreground! shadow-lg ring-2 ring-card hover:bg-primary/90! hover:text-primary-foreground! sm:inline-flex"
              >
                <Link to="/login">Sign in</Link>
              </Button>
            )}
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.92 }}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={cn(
                "public-header-menu-btn hover:bg-chrome-active! md:hidden",
                CHROME_SURFACE,
                CIRCLE,
              )}
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </motion.button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.div
              key="mobile-menu"
              initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
              transition={reduceMotion ? { duration: 0 } : SHEET_TRANSITION}
              style={{ transformOrigin: "top right" }}
              className={cn(
                "public-header-mobile mt-2 space-y-1 rounded-3xl p-2 md:hidden",
                CHROME_SURFACE,
              )}
            >
              {[...navItems, ...portals].map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={isActive(item.path) ? "page" : undefined}
                  className={cn(
                    "public-header-mobile-link block rounded-2xl px-4 py-2.5 text-sm text-chrome-muted! hover:bg-chrome-hover! hover:text-chrome-foreground!",
                    isActive(item.path) &&
                      "bg-chrome-active! font-medium text-chrome-foreground! shadow-[inset_3px_0_0_var(--chrome-indicator)]",
                  )}
                >
                  {item.name}
                </Link>
              ))}
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="public-header-mobile-link mt-1 w-full rounded-2xl px-4 py-2.5 text-left text-sm text-chrome-muted! hover:bg-chrome-hover! hover:text-chrome-foreground!"
                >
                  Sign out
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="public-header-btn-cta mt-1 block rounded-full border-0! bg-primary! px-4 py-2.5 text-center text-sm text-primary-foreground! hover:bg-primary/90! hover:text-primary-foreground!"
                >
                  Sign in
                </Link>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
    </header>
  );
}
