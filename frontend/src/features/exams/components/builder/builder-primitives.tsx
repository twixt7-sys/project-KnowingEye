import { FileAudio, FileImage, FileText } from "@/shared/icons";
import type { ReactNode } from "react";

import type { QuestionAttachment } from "@/core/config/api";
import { Checkbox } from "@/shared/components/ui/checkbox";

export function CheckboxSetting({
  checked,
  onCheckedChange,
  disabled = false,
  title,
  description,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl bg-card p-4 shadow-sm ring-1 ring-border/50 transition-shadow hover:shadow-md">
      <label className="flex items-start gap-3 cursor-pointer">
        <Checkbox
          checked={checked}
          onCheckedChange={(v) => onCheckedChange(v === true)}
          disabled={disabled}
          className="mt-0.5"
        />
        <span>
          <span className="block text-sm font-medium">{title}</span>
          <span className="block text-xs text-muted-foreground mt-1">{description}</span>
        </span>
      </label>
    </div>
  );
}

interface DepartmentChecklistProps {
  departments: { id: number; name: string; abbreviation: string }[];
  value: number[];
  onChange: (ids: number[]) => void;
  /** Home department: always shown checked and can't be unchecked or cleared. */
  lockedId?: number | null;
  disabled?: boolean;
}

/** Multi-select of departments an exam is visible to, with a Select all / Clear all shortcut. */
export function DepartmentChecklist({
  departments,
  value,
  onChange,
  lockedId = null,
  disabled = false,
}: DepartmentChecklistProps) {
  const selected = new Set(value);
  if (lockedId != null) selected.add(lockedId);
  const allSelected = departments.length > 0 && departments.every((d) => selected.has(d.id));

  const toggle = (id: number) => {
    if (id === lockedId) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(Array.from(next));
  };

  const toggleAll = () =>
    onChange(allSelected ? (lockedId != null ? [lockedId] : []) : departments.map((d) => d.id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {departments.map((d) => {
          const checked = selected.has(d.id);
          const locked = d.id === lockedId;
          return (
            <label
              key={d.id}
              title={d.name}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                disabled || locked ? "cursor-default" : "cursor-pointer"
              } ${
                checked
                  ? "bg-primary/10 text-primary ring-1 ring-primary/40"
                  : "bg-muted/60 text-muted-foreground ring-1 ring-border/50 hover:bg-muted"
              }`}
            >
              <Checkbox
                checked={checked}
                onCheckedChange={() => toggle(d.id)}
                disabled={disabled || locked}
                className="h-3.5 w-3.5"
              />
              {d.abbreviation}
            </label>
          );
        })}
      </div>
      {departments.length > 1 && (
        <button
          type="button"
          onClick={toggleAll}
          disabled={disabled}
          className="text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline"
        >
          {allSelected ? "Clear all" : "Select all"}
        </button>
      )}
    </div>
  );
}

export function BuilderField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function BuilderStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-card p-3 shadow-sm ring-1 ring-border/50">
      <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}

export function BuilderIconBtn({
  children,
  onClick,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="rounded-lg p-1.5 text-muted-foreground ring-1 ring-border/60 transition-all hover:bg-accent hover:text-foreground active:scale-95"
    >
      {children}
    </button>
  );
}

export function AttachmentIcon({ kind }: { kind: QuestionAttachment["kind"] }) {
  if (kind === "image") return <FileImage className="w-4 h-4 text-muted-foreground" />;
  if (kind === "audio") return <FileAudio className="w-4 h-4 text-muted-foreground" />;
  return <FileText className="w-4 h-4 text-muted-foreground" />;
}
