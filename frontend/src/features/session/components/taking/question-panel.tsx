import { motion } from "motion/react";

import { ChevronLeft, ChevronRight, Flag, Loader2 } from "@/shared/icons";

import type { Question, QuestionAttachment, QuestionOption } from "@/core/config/api";
import type { SavedAnswer } from "@/features/session/hooks/use-exam-attempt";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/shared/components/ui/utils";
import { useReducedMotion } from "@/shared/lib/motion";

const TRUE_FALSE_FALLBACK: QuestionOption[] = [
  { text: "True", image: null },
  { text: "False", image: null },
];

// Options are normalized to {text, image} everywhere they're written through
// the builder API (see ExamCreateUpdateSerializer.validate_options on the
// backend), but raw-seeded/imported data can still land in the DB as plain
// strings - handle both so a malformed row doesn't render as a blank choice.
function normalizeOption(option: QuestionOption | string): QuestionOption {
  if (typeof option === "string") {
    return { text: option, image: null };
  }
  return option;
}

function choiceOptions(question: Question): QuestionOption[] {
  const raw = question.question_type === "true_false" && (question.options?.length ?? 0) < 2
    ? TRUE_FALSE_FALLBACK
    : (question.options ?? []);
  return raw.map(normalizeOption);
}

function QuestionAnswerFields({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string;
  onChange: (answer: string) => void;
}) {
  const qtype = question.question_type;

  if (qtype === "short_answer") {
    return (
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground" htmlFor={`answer-${question.id}`}>
          Your answer
        </label>
        <Input
          id={`answer-${question.id}`}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your answer here…"
          className="h-12 px-4 text-base md:text-base"
        />
      </div>
    );
  }

  if (qtype === "essay") {
    return (
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground" htmlFor={`answer-${question.id}`}>
          Your response
        </label>
        <Textarea
          id={`answer-${question.id}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Write your essay response here…"
          rows={8}
          className="min-h-40"
        />
        <p className="text-xs text-muted-foreground">
          Essay responses may be flagged for manual review.
        </p>
      </div>
    );
  }

  const options = choiceOptions(question);
  if (options.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
        This question has no answer choices configured. You can skip it or contact your instructor.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {options.map((option, index) => (
        <button
          key={`${question.id}-${index}`}
          type="button"
          onClick={() => onChange(option.text)}
          className={cn(
            "w-full rounded-xl p-4 text-left outline-none ring-1 transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            value === option.text
              ? "bg-primary/5 ring-2 ring-primary"
              : "bg-card ring-border hover:bg-accent/40 hover:ring-primary/40",
          )}
        >
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                value === option.text ? "border-primary bg-primary" : "border-muted-foreground/60",
              )}
            >
              {value === option.text && (
                <div className="w-2 h-2 rounded-full bg-primary-foreground" />
              )}
            </div>
            {option.image && (
              <img
                src={option.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-14 w-14 shrink-0 rounded-lg border border-border object-cover"
              />
            )}
            <span>{option.text}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function QuestionAttachments({ attachments }: { attachments?: QuestionAttachment[] }) {
  if (!attachments?.length) return null;
  return (
    <div className="mb-6 space-y-3">
      {attachments.map((att) => (
        <div key={att.id} className="rounded-xl bg-muted/30 p-3 ring-1 ring-border/40">
          {att.kind === "image" && (
            <img
              src={att.url}
              alt={att.caption || "Question image"}
              loading="lazy"
              decoding="async"
              className="max-h-64 rounded-md mx-auto"
            />
          )}
          {att.kind === "pdf" && (
            <a href={att.url} target="_blank" rel="noreferrer" className="text-sm text-primary underline">
              Open PDF{att.caption ? `: ${att.caption}` : ""}
            </a>
          )}
          {att.kind === "audio" && (
            <audio controls src={att.url} className="w-full">
              Audio attachment
            </audio>
          )}
        </div>
      ))}
    </div>
  );
}

interface QuestionPanelProps {
  question: Question;
  questionIndex: number;
  totalQuestions: number;
  sectionTitle?: string | null;
  answer: SavedAnswer | undefined;
  answerText: string;
  submitting: boolean;
  /** Label of the last-question button; the examiner preview ends instead of submitting. */
  submitLabel?: string;
  onAnswerChange: (answer: string) => void;
  onToggleFlag: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSubmitClick: () => void;
}

export function QuestionPanel({
  question,
  questionIndex,
  totalQuestions,
  sectionTitle,
  answer,
  answerText,
  submitting,
  submitLabel = "Submit Exam",
  onAnswerChange,
  onToggleFlag,
  onPrevious,
  onNext,
  onSubmitClick,
}: QuestionPanelProps) {
  const isLast = questionIndex === totalQuestions - 1;
  const reduced = useReducedMotion();

  return (
    <div className="mb-6 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border/50 md:p-8">
      {/* Only a short fade between questions: no movement, no layout shift. */}
      <motion.div
        key={question.id}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.16, ease: "easeOut" }}
      >
        <div className="mb-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              {sectionTitle && (
                <p className="mb-1 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-primary">
                  {sectionTitle}
                </p>
              )}
              <h2 className="text-xl font-semibold">
                Question {questionIndex + 1} of {totalQuestions}
              </h2>
            </div>
            <button
              type="button"
              onClick={onToggleFlag}
              aria-label="Flag for review"
              aria-pressed={answer?.flagged_for_review ?? false}
              className={cn(
                "shrink-0 rounded-xl p-2.5 transition-colors",
                answer?.flagged_for_review
                  ? "bg-status-watch/12 text-status-watch"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <Flag className={`h-5 w-5 ${answer?.flagged_for_review ? "fill-current" : ""}`} />
            </button>
          </div>
          <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-muted-foreground">
            {question.question_type.replace("_", " ")}
          </p>
          <p className="mb-6 text-lg">{question.question_text}</p>
          <QuestionAttachments attachments={question.attachments} />
        </div>

        <div className="mb-8">
          <QuestionAnswerFields question={question} value={answerText} onChange={onAnswerChange} />
        </div>
      </motion.div>

      <div className="flex items-center justify-between border-t border-border/60 pt-6">
        <Button
          type="button"
          variant="outline"
          onClick={onPrevious}
          disabled={questionIndex === 0}
          className="active:scale-100"
        >
          <ChevronLeft className="h-5 w-5" />
          Previous
        </Button>
        {isLast ? (
          <Button
            type="button"
            onClick={onSubmitClick}
            disabled={submitting}
            className="px-6 active:scale-100"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : submitLabel}
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onNext} className="active:scale-100">
            Next
            <ChevronRight className="h-5 w-5" />
          </Button>
        )}
      </div>
    </div>
  );
}
