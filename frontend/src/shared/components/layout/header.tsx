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
import { FLOAT_SURFACE, TOP_SCRIM } from "./nav-accent";
import { HeaderNavLink } from "./nav-pill";

const SHEET_TRANSITION = { duration: 0.18, ease: "easeOut" } as const;

const CIRCLE =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full! p-0! text-foreground! transition-colors";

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
      {/* Fades page content into the floating row from above. */}
      <div aria-hidden className={TOP_SCRIM} />

      <nav className="relative mx-auto max-w-7xl px-3 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4 lg:px-6">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className={cn(
              "public-header-brand flex h-10 min-w-0 items-center gap-2.5 rounded-full px-3.5 text-foreground! hover:text-foreground! hover:opacity-100!",
              FLOAT_SURFACE,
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
              FLOAT_SURFACE,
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
            <span className="public-header-divider mx-1.5 h-4 w-px bg-border!" aria-hidden />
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
                "public-header-theme-toggle border-0! bg-card/90! hover:bg-card! [&_svg]:text-foreground! shadow-lg backdrop-blur-md",
                CIRCLE,
              )}
            />
            {isAuthenticated ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className={cn(
                  "public-header-btn-outline hidden h-10 rounded-full border-0! px-4 text-foreground! hover:text-foreground! sm:inline-flex",
                  "bg-card/90! hover:bg-card! shadow-lg backdrop-blur-md",
                )}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            ) : (
              <Button
                asChild
                size="sm"
                className="public-header-btn-cta hidden h-10 rounded-full border-0! bg-primary! px-5 text-primary-foreground! shadow-lg hover:bg-primary/90! hover:text-primary-foreground! sm:inline-flex"
              >
                <Link to="/login">Sign in</Link>
              </Button>
            )}
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.92 }}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={cn(
                "public-header-menu-btn border-0! hover:bg-card! md:hidden",
                FLOAT_SURFACE,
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
                "public-header-mobile mt-2 space-y-1 rounded-3xl border-0! p-2 md:hidden",
                FLOAT_SURFACE,
              )}
            >
              {[...navItems, ...portals].map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={isActive(item.path) ? "page" : undefined}
                  className={cn(
                    "public-header-mobile-link block rounded-2xl px-4 py-2.5 text-sm text-foreground! hover:bg-accent! hover:text-accent-foreground!",
                    isActive(item.path) && "bg-primary/10! font-medium",
                  )}
                >
                  {item.name}
                </Link>
              ))}
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="public-header-mobile-link mt-1 w-full rounded-2xl px-4 py-2.5 text-left text-sm text-foreground! hover:bg-accent! hover:text-accent-foreground!"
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
