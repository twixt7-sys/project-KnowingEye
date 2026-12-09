import { AlertCircle, Eye, EyeOff, Loader2, Lock, User } from "@/shared/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "motion/react";
import { Suspense, lazy, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router";

import { formatApiError } from "@/core/config/api";
import { brand } from "@/core/config/brand";
import { DEMO_MODE } from "@/core/config/env";
import { useAuth } from "@/core/providers/auth-provider";
import {
  type LoginFormValues,
  type RegisterFormValues,
  loginSchema,
  registerSchema,
} from "@/features/auth/schemas/login-schemas";
import { FloatingSeals, HeroBlobs } from "@/features/marketing/components/marketing-primitives";
import { ProfilePhotoInput } from "@/shared/components/common/profile-photo-input";
import { Logo } from "@/shared/components/layout/logo";
import { Button } from "@/shared/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/components/ui/form";
import { Input } from "@/shared/components/ui/input";
import { pageEnter, useMotionSafe } from "@/shared/lib/motion";

// Demo builds only: a hint box with one-click sign-in. Lazy so normal builds never load it.
const DemoLoginHint = DEMO_MODE ? lazy(() => import("@/core/demo/login-hint")) : null;

const SUBMIT_CLASS =
  "mt-1 h-12 w-full rounded-xl bg-gradient-to-r from-primary via-primary to-secondary text-[0.9375rem] font-semibold text-primary-foreground shadow-none transition-[filter,opacity] hover:brightness-[1.06]";

export function LoginPage() {
  const { safe } = useMotionSafe();
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState("");

  const navigate = useNavigate();
  const location = useLocation();
  const { login, register } = useAuth();
  const from = location.state?.from?.pathname || "/";

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const isSubmitting = isLogin
    ? loginForm.formState.isSubmitting
    : registerForm.formState.isSubmitting;

  const goHome = (
    signedInRole: "ADMIN" | "GUIDANCE_STAFF" | "PROGRAM_HEAD" | "FACULTY" | "PROCTOR" | "STUDENT",
  ) => {
    if (from !== "/" && from !== "/login") {
      navigate(from, { replace: true });
    } else if (signedInRole === "STUDENT") {
      navigate("/examinee", { replace: true });
    } else {
      navigate("/examiner", { replace: true });
    }
  };

  const onLogin = async (values: LoginFormValues) => {
    setSubmitError("");
    try {
      const user = await login(values.username, values.password);
      goHome(user.role);
    } catch (err: unknown) {
      setSubmitError(formatApiError(err, "An error occurred"));
    }
  };

  const onRegister = async (values: RegisterFormValues) => {
    setSubmitError("");
    try {
      const user = await register({
        username: values.username,
        email: values.email,
        password: values.password,
        password2: values.confirmPassword,
        first_name: values.firstName.trim(),
        last_name: values.lastName.trim(),
        avatar: profilePhoto,
      });
      goHome(user.role);
    } catch (err: unknown) {
      setSubmitError(formatApiError(err, "An error occurred"));
    }
  };

  const switchMode = (loginMode: boolean) => {
    setIsLogin(loginMode);
    setSubmitError("");
    loginForm.reset();
    registerForm.reset();
    setProfilePhoto(null);
  };

  return (
    <div className="relative flex min-h-screen overflow-hidden">
      {/* Static ambient blobs */}
      <HeroBlobs />

      {/* Brand panel — visible on large screens only */}
      <aside className="relative hidden w-[44%] max-w-xl shrink-0 p-4 lg:flex xl:p-6">
        <motion.div
          {...safe(pageEnter)}
          className="relative flex w-full flex-col justify-between overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/15 via-card/80 to-secondary/15 p-9 shadow-lg backdrop-blur-md xl:p-12"
        >
          <HeroBlobs />
          <Logo
            className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 opacity-[0.06]"
            aria-hidden
          />

          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-card/80 shadow-sm">
              <Logo className="h-7 w-7" />
            </span>
            <div>
              <p className="font-serif text-lg font-semibold tracking-tight">{brand.appName}</p>
              <p className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-muted-foreground">
                {brand.tagline}
              </p>
            </div>
          </div>

          <div className="relative">
            <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.2em] text-primary">
              {brand.institutionName}
            </p>
            <h2 className="mt-4 max-w-sm font-serif text-3xl font-medium leading-snug tracking-tight xl:text-4xl">
              Every examination, observed with fairness.
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Secure sign-in for examiners and examinees. Sessions are proctored to protect academic
              integrity.
            </p>
          </div>

          <div className="relative flex items-center gap-4 border-t border-border/60 pt-6">
            <FloatingSeals size="sm" />
            <p className="font-mono text-[0.6875rem] leading-relaxed tracking-[0.06em] text-muted-foreground">
              {brand.institutionName}
              <span className="block opacity-80">{brand.departmentName}</span>
            </p>
          </div>
        </motion.div>
      </aside>

      {/* Form column */}
      <div className="relative flex flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <motion.div {...safe(pageEnter)} className="w-full max-w-md">
          <div className="mb-6 text-center lg:hidden">
            <FloatingSeals size="sm" />
          </div>

          {/* The campus photo sits behind this column: keep the heading on a translucent chip so it stays readable. */}
          <div className="mx-auto mb-6 w-fit max-w-full rounded-2xl border border-border/50 bg-card/85 px-6 py-4 text-center shadow-sm backdrop-blur-md">
            <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.18em] text-primary">
              {brand.departmentName}
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">
              {isLogin ? "Welcome back" : "Create your account"}
            </h1>
            <p className="mt-2 text-sm text-foreground">
              {isLogin
                ? `Sign in to continue to ${brand.appName}.`
                : `Register to start using ${brand.appName}.`}
            </p>
          </div>

          <div
            className="mb-5 flex items-baseline justify-center gap-8"
            role="tablist"
            aria-label="Authentication mode"
          >
            {(
              [
                { label: "Login", active: isLogin, onSelect: () => switchMode(true) },
                { label: "Register", active: !isLogin, onSelect: () => switchMode(false) },
              ] as const
            ).map((tab) => (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={tab.active}
                onClick={tab.onSelect}
                className={`rounded-md text-[1.5rem] font-semibold tracking-tight outline-none transition-colors duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:text-[1.625rem] ${
                  tab.active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="float-surface rounded-3xl border border-border/60 p-6 sm:p-8">
            {DemoLoginHint && isLogin && (
              <Suspense fallback={null}>
                <DemoLoginHint
                  disabled={isSubmitting}
                  onPick={(username, password) => {
                    loginForm.setValue("username", username);
                    loginForm.setValue("password", password);
                    void loginForm.handleSubmit(onLogin)();
                  }}
                />
              </Suspense>
            )}
            {isLogin ? (
              <Form {...loginForm} key="login">
                <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-6">
                  <FormField
                    control={loginForm.control}
                    name="username"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Username</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <User className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              className="h-11 pl-11"
                              placeholder="Enter your username"
                              {...field}
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={loginForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Password</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              type={showPassword ? "text" : "password"}
                              className="h-11 pl-11 pr-12"
                              placeholder="Enter your password"
                              {...field}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                            >
                              {showPassword ? (
                                <EyeOff className="h-5 w-5" />
                              ) : (
                                <Eye className="h-5 w-5" />
                              )}
                            </button>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {submitError && (
                    <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-destructive">
                      <AlertCircle className="h-5 w-5 shrink-0" />
                      <span className="text-sm">{submitError}</span>
                    </div>
                  )}
                  <Button type="submit" disabled={isSubmitting} className={SUBMIT_CLASS}>
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Sign In
                  </Button>
                </form>
              </Form>
            ) : (
              <Form {...registerForm} key="register">
                <form onSubmit={registerForm.handleSubmit(onRegister)} className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      control={registerForm.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            First name <span className="text-destructive">*</span>
                          </FormLabel>
                          <FormControl>
                            <Input className="h-11" placeholder="Your first name" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            Last name <span className="text-destructive">*</span>
                          </FormLabel>
                          <FormControl>
                            <Input className="h-11" placeholder="Your last name" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <ProfilePhotoInput
                    value={profilePhoto}
                    onChange={setProfilePhoto}
                    disabled={isSubmitting}
                  />
                  <FormField
                    control={registerForm.control}
                    name="username"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Username</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <User className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              className="h-11 pl-11"
                              placeholder="Enter your username"
                              {...field}
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={registerForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input
                            type="email"
                            className="h-11"
                            placeholder="Enter your email"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={registerForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Password</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              type={showPassword ? "text" : "password"}
                              className="h-11 pl-11 pr-12"
                              placeholder="Enter your password"
                              {...field}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                            >
                              {showPassword ? (
                                <EyeOff className="h-5 w-5" />
                              ) : (
                                <Eye className="h-5 w-5" />
                              )}
                            </button>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={registerForm.control}
                    name="confirmPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Confirm Password</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              type={showPassword ? "text" : "password"}
                              className="h-11 pl-11"
                              placeholder="Confirm your password"
                              {...field}
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {submitError && (
                    <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-destructive">
                      <AlertCircle className="h-5 w-5 shrink-0" />
                      <span className="text-sm">{submitError}</span>
                    </div>
                  )}
                  <Button type="submit" disabled={isSubmitting} className={SUBMIT_CLASS}>
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Account
                  </Button>
                </form>
              </Form>
            )}
          </div>

          <div className="mt-6 text-center">
            <Link
              to="/"
              className="inline-block rounded-full border border-border/50 bg-card/85 px-4 py-1.5 font-mono text-xs uppercase tracking-[0.1em] text-foreground shadow-sm backdrop-blur-md transition-colors hover:text-primary"
            >
              ← Back to home
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
