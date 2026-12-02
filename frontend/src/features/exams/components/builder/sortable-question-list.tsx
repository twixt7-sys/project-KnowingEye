import { GripVertical, Trash2 } from "@/shared/icons";
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { memo, useMemo } from "react";
import { Link } from "react-router";

import type { Question } from "@/core/config/api";
import { BuilderIconBtn } from "@/features/exams/components/builder/builder-primitives";
import { examPreviewPath } from "@/features/exams/lib/exam-paths";

interface SortableQuestionRowProps {
  question: Question;
  sectionTitleById: Map<number, string>;
  editable: boolean;
  /** Set when the user may preview the exam; shows a per-question preview link. */
  previewExamId?: number;
  onEdit: (q: Question) => void;
  onDelete: (q: Question) => void;
}

const SortableQuestionRow = memo(function SortableQuestionRow({
  question,
  sectionTitleById,
  editable,
  previewExamId,
  onEdit,
  onDelete,
}: SortableQuestionRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: question.id,
    disabled: !editable,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-start gap-4 bg-card p-4 first:rounded-t-2xl last:rounded-b-2xl"
    >
      {editable && (
        <button
          type="button"
          className="mt-0.5 cursor-grab touch-none text-muted-foreground hover:text-foreground"
          aria-label={`Drag question ${question.order}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="w-4 h-4" />
        </button>
      )}
      <div className="text-sm font-mono text-muted-foreground w-8">Q{question.order}</div>
      <div className="flex-1 min-w-0">
        <p className="font-medium">{question.question_text}</p>
        <p className="text-xs text-muted-foreground mt-1">
          {question.question_type.replace("_", " ")} · {question.points} pt(s)
          {question.question_type === "multiple_choice" && question.options?.length
            ? ` · ${question.options.length} options`
            : ""}
          {question.attachments?.length ? ` · ${question.attachments.length} attachment(s)` : ""}
          {question.section != null && sectionTitleById.has(question.section)
            ? ` · ${sectionTitleById.get(question.section)}`
            : ""}
        </p>
      </div>
      {(editable || previewExamId != null) && (
        <div className="flex items-center gap-1">
          {previewExamId != null && (
            <Link
              to={examPreviewPath(previewExamId, question.id)}
              className="text-xs px-2 py-1 border border-border rounded hover:bg-accent"
            >
              Preview
            </Link>
          )}
          {editable && (
            <>
              <button
                type="button"
                onClick={() => onEdit(question)}
                className="text-xs px-2 py-1 border border-border rounded hover:bg-accent"
              >
                Edit
              </button>
              <BuilderIconBtn onClick={() => onDelete(question)} label="Delete">
                <Trash2 className="w-4 h-4 text-status-alert" />
              </BuilderIconBtn>
            </>
          )}
        </div>
      )}
    </div>
  );
});

interface SortableQuestionListProps {
  questions: Question[];
  sectionTitleById: Map<number, string>;
  editable: boolean;
  previewExamId?: number;
  onEdit: (q: Question) => void;
  onDelete: (q: Question) => void;
  onReorder: (questionIds: number[]) => void;
}

export const SortableQuestionList = memo(function SortableQuestionList({
  questions,
  sectionTitleById,
  editable,
  previewExamId,
  onEdit,
  onDelete,
  onReorder,
}: SortableQuestionListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const questionIds = useMemo(() => questions.map((q) => q.id), [questions]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = questions.findIndex((q) => q.id === active.id);
    const newIndex = questions.findIndex((q) => q.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(questions, oldIndex, newIndex);
    onReorder(reordered.map((q) => q.id));
  };

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl bg-card p-10 shadow-sm ring-1 ring-border/50 text-center text-muted-foreground text-sm">
        No questions yet. Add them one by one, or import a filled-in question form below.
      </div>
    );
  }

  if (!editable) {
    return (
      <div className="rounded-2xl bg-card shadow-sm ring-1 ring-border/50 divide-y divide-border/60">
        {questions.map((q) => (
          <SortableQuestionRow
            key={q.id}
            question={q}
            sectionTitleById={sectionTitleById}
            editable={false}
            previewExamId={previewExamId}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={questionIds} strategy={verticalListSortingStrategy}>
        <div className="rounded-2xl bg-card shadow-sm ring-1 ring-border/50 divide-y divide-border/60">
          {questions.map((q) => (
            <SortableQuestionRow
              key={q.id}
              question={q}
              sectionTitleById={sectionTitleById}
              editable={editable}
              previewExamId={previewExamId}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
});
