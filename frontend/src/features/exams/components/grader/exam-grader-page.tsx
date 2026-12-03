import { ArrowLeft, ClipboardList, Loader2, Mail, Save } from "@/shared/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { formatApiError } from "@/core/config/api";
import { type PendingGradeRow, gradeExamResponse } from "@/features/exams/api/grader-api";
import { examGraderKeys } from "@/features/exams/queries/grader-keys";
import { examGraderQueries } from "@/features/exams/queries/grader-queries";
import { PageShell } from "@/shared/components/layout/page-shell";
import { EmptyState } from "@/shared/components/patterns/empty-state";
import { PageHeaderV2 } from "@/shared/components/patterns/page-header-v2";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Input } from "@/shared/components/ui/input";

const QUESTION_TYPE_LABELS: Record<string, string> = {
  essay: "Essay",
  short_answer: "Short answer",
  multiple_choice: "Multiple choice",
  true_false: "True/False",
};

export function ExamGraderPage() {
  const { examId } = useParams();
  const id = Number(examId);
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<number, { points: string; comment: string }>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [emailOnComplete, setEmailOnComplete] = useState(true);

  const queueQuery = useQuery(examGraderQueries.queue(id));
  const rows = queueQuery.data ?? [];

  const gradeMutation = useMutation({
    mutationFn: async (row: PendingGradeRow) => {
      const draft = drafts[row.id] ?? { points: String(row.points ?? 0), comment: "" };
      const points = Number(draft.points);
      await gradeExamResponse(row.id, {
        points_awarded: points,
        is_correct: points >= (row.points ?? 0),
        grader_comment: draft.comment,
        flagged_for_review: false,
        send_email: emailOnComplete,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: examGraderKeys.queue(id) });
    },
    onError: (e) => setActionError(formatApiError(e, "Failed to save grade")),
  });

  if (queueQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 p-8 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading grading queue…
      </div>
    );
  }

  const displayError =
    actionError ??
    (queueQuery.error ? formatApiError(queueQuery.error, "Failed to load grading queue") : null);

  return (
    <PageShell accent="exams" enter className="mx-auto w-full max-w-4xl">
      <Link
        to={`/examiner/exams/${examId}/edit`}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to exam builder
      </Link>

      <PageHeaderV2
        hero
        accent="exams"
        title="Speed Grader"
        description="Grade open-ended responses awaiting review."
      />

      {displayError && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {displayError}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No responses pending review"
          description="All flagged responses for this exam have been graded."
        />
      ) : (
        <>
          <label className="flex items-center gap-2 cursor-pointer rounded-xl bg-card px-3 py-2.5 text-sm shadow-sm ring-1 ring-border/50 transition-shadow hover:shadow-md">
            <Checkbox
              checked={emailOnComplete}
              onCheckedChange={(v) => setEmailOnComplete(v === true)}
            />
            <Mail className="h-4 w-4 text-muted-foreground" />
            <span>Email the student their results once their exam is fully graded</span>
          </label>

          <ul className="space-y-3">
            {rows.map((row) => (
              <li
                key={row.id}
                className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{row.examinee}</p>
                  {row.question_type && (
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {QUESTION_TYPE_LABELS[row.question_type] ?? row.question_type}
                    </span>
                  )}
                </div>
                <p className="mt-1 font-medium">{row.question_text}</p>
                <p className="mt-3 whitespace-pre-wrap rounded-xl bg-muted/40 p-3 text-sm">
                  {row.answer_text || "(no answer)"}
                </p>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <Input
                    type="number"
                    min={0}
                    max={row.points}
                    placeholder={`Points (max ${row.points})`}
                    value={drafts[row.id]?.points ?? ""}
                    onChange={(e) =>
                      setDrafts((d) => ({
                        ...d,
                        [row.id]: { points: e.target.value, comment: d[row.id]?.comment ?? "" },
                      }))
                    }
                  />
                  <Input
                    placeholder="Grader comment"
                    value={drafts[row.id]?.comment ?? ""}
                    onChange={(e) =>
                      setDrafts((d) => ({
                        ...d,
                        [row.id]: { points: d[row.id]?.points ?? "", comment: e.target.value },
                      }))
                    }
                  />
                </div>
                <Button
                  type="button"
                  className="mt-3"
                  disabled={gradeMutation.isPending}
                  onClick={() => gradeMutation.mutate(row)}
                >
                  <Save className="h-4 w-4" /> Save grade
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </PageShell>
  );
}
