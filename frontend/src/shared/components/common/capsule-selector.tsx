import { motion } from "motion/react";
import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";

import { springPill, useMotionSafe } from "../../lib/motion";
import { cn } from "../ui/utils";

export interface CapsuleOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  /** Accent used for the sliding pill when this option is active (any CSS colour). */
  color?: string;
}

interface CapsuleSelectorProps<T extends string> {
  options: CapsuleOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Optional namespace for the sliding-pill layout animation (auto-generated otherwise). */
  id?: string;
  size?: "sm" | "md";
  /** Show only the option icons; labels become accessible names. */
  iconOnly?: boolean;
  /** Accessible name for the whole control. */
  "aria-label"?: string;
  className?: string;
}

/**
 * Horizontal capsule segmented control with a sliding colored pill, ported
 * from the Theria Finance app. The active option sits on the pill; inactive
 * options stay muted. Arrow keys / Home / End move the selection.
 */
export function CapsuleSelector<T extends string>({
  options,
  value,
  onChange,
  id,
  size = "md",
  iconOnly = false,
  "aria-label": ariaLabel,
  className,
}: CapsuleSelectorProps<T>) {
  const autoId = useId();
  const layoutNamespace = id ?? autoId;
  const { transition } = useMotionSafe();
  const listRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (index + 1) % options.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + options.length) % options.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else return;

    event.preventDefault();
    onChange(options[next].value);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex w-full rounded-full border border-border bg-muted/40 p-1 shadow-sm",
        className,
      )}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={option.label}
            tabIndex={active ? 0 : -1}
            title={iconOnly ? option.label : undefined}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "relative min-w-0 flex-1 select-none rounded-full font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
              size === "sm" ? "h-8 px-1 text-[11px]" : "h-10 px-2 text-xs",
              active
                ? option.color
                  ? "text-white"
                  : "text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={`${layoutNamespace}-pill`}
                aria-hidden
                className="absolute inset-0 rounded-full bg-primary shadow-md"
                style={option.color ? { backgroundColor: option.color } : undefined}
                transition={transition(springPill)}
              />
            )}
            <span className="relative z-10 flex items-center justify-center gap-1.5 truncate px-1">
              {option.icon}
              {!iconOnly && <span className="truncate">{option.label}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
