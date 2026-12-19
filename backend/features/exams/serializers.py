from rest_framework import serializers
from django.contrib.auth import get_user_model

from .models import (
    Department,
    Exam,
    ExamApprovalEvent,
    ExamAssignment,
    ExamCategory,
    ExamSection,
    Question,
    QuestionAttachment,
    QuestionPool,
)

User = get_user_model()


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = [
            "id",
            "name",
            "abbreviation",
            "is_active",
            "sort_order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_abbreviation(self, value):
        normalized = (value or "").strip().upper()
        if not normalized:
            raise serializers.ValidationError("Abbreviation is required.")
        if not normalized.isalnum():
            raise serializers.ValidationError(
                "Abbreviation may only contain letters and numbers."
            )
        return normalized

    def validate_name(self, value):
        normalized = (value or "").strip()
        if not normalized:
            raise serializers.ValidationError("Name is required.")
        return normalized


class DepartmentSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "name", "abbreviation"]
        read_only_fields = fields


class ExamCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamCategory
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "is_active",
            "sort_order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_name(self, value):
        normalized = (value or "").strip()
        if not normalized:
            raise serializers.ValidationError("Name is required.")
        return normalized


class ExamCategorySummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamCategory
        fields = ["id", "name", "slug"]
        read_only_fields = fields


class QuestionAttachmentSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = QuestionAttachment
        fields = ["id", "kind", "url", "caption", "order", "created_at"]
        read_only_fields = fields

    def get_url(self, obj) -> str | None:
        if not obj.file:
            return None
        # Absolute - see get_avatar_url() in features.authentication.serializers:
        # the frontend and API are separate origins in this deployment, so a
        # root-relative path resolves against the wrong host.
        request = self.context.get("request")
        if request is not None:
            return request.build_absolute_uri(obj.file.url)
        return obj.file.url


class QuestionTakeSerializer(serializers.ModelSerializer):
    """Examinee-safe question payload - no answer key."""

    attachments = QuestionAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = Question
        fields = [
            "id",
            "question_text",
            "question_type",
            "options",
            "points",
            "order",
            "attachments",
            "section",
        ]
        read_only_fields = fields


class QuestionSerializer(serializers.ModelSerializer):
    """Serializer for Question model (admin - includes answer key)."""

    attachments = QuestionAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = Question
        fields = [
            "id",
            "exam",
            "question_text",
            "question_type",
            "options",
            "correct_answer",
            "points",
            "order",
            "attachments",
            "section",
            "pool",
            "acceptable_answers",
            "case_sensitive",
            "trim_whitespace",
            "shuffle_options_override",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class QuestionDetailSerializer(serializers.ModelSerializer):
    """Detailed serializer for Question with all fields."""

    exam_title = serializers.CharField(source="exam.title", read_only=True)
    attachments = QuestionAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = Question
        fields = [
            "id",
            "exam",
            "exam_title",
            "question_text",
            "question_type",
            "options",
            "correct_answer",
            "points",
            "order",
            "attachments",
            "section",
            "pool",
            "acceptable_answers",
            "case_sensitive",
            "trim_whitespace",
            "shuffle_options_override",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


def option_text(opt) -> str:
    """Return the display text of an option, accepting both shapes.

    Options moved from plain strings to ``{"text": str, "image": str|null}``
    so multiple-choice questions can offer image-based answer choices
    (Directive Area 03 - abstract/psychological items need this). Existing
    rows are converted by a data migration, but this helper stays
    permissive so a client that still posts plain strings doesn't break.
    """
    if isinstance(opt, dict):
        return str(opt.get("text", "") or "")
    return str(opt or "")


# Mirrors MIN_OPTIONS / MAX_OPTIONS in the frontend's lib/question-options.ts.
MIN_CHOICES = 2
MAX_CHOICES = 10


class QuestionCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer for creating and updating questions."""

    class Meta:
        model = Question
        fields = [
            # The client needs the new question's id to upload its attachments
            # straight after creating it.
            "id",
            "question_text",
            "question_type",
            "options",
            "correct_answer",
            "points",
            "order",
            "section",
            "pool",
            "acceptable_answers",
            "case_sensitive",
            "trim_whitespace",
            "shuffle_options_override",
        ]
        read_only_fields = ["id"]

    def validate_options(self, value):
        if value and not isinstance(value, list):
            raise serializers.ValidationError("Options must be a list.")
        normalized = []
        for index, item in enumerate(value or [], start=1):
            if isinstance(item, dict):
                text = str(item.get("text", "") or "").strip()
                image = item.get("image") or None
                if image is not None and not isinstance(image, str):
                    raise serializers.ValidationError(
                        "An option's image must be a URL string."
                    )
                if not text and image:
                    # A picture can stand in for the text, but answers are
                    # recorded and graded by option text, so give it a label.
                    text = f"Option {index}"
                normalized.append({"text": text, "image": image})
            else:
                normalized.append({"text": str(item or "").strip(), "image": None})
        return normalized

    def validate(self, attrs):
        qtype = attrs.get(
            "question_type",
            getattr(self.instance, "question_type", Question.QuestionType.MULTIPLE_CHOICE),
        )
        options = attrs.get("options", getattr(self.instance, "options", []) or [])
        correct = attrs.get(
            "correct_answer", getattr(self.instance, "correct_answer", "")
        )
        correct = (correct or "").strip()
        question_text = attrs.get(
            "question_text", getattr(self.instance, "question_text", "")
        )

        if not (question_text or "").strip():
            raise serializers.ValidationError(
                {"question_text": "Question text is required."}
            )

        if qtype == Question.QuestionType.MULTIPLE_CHOICE:
            option_texts = [option_text(o) for o in options]
            filled = [t.strip().casefold() for t in option_texts if t.strip()]
            if len(filled) < MIN_CHOICES:
                raise serializers.ValidationError(
                    {"options": "Multiple choice needs at least two options."}
                )
            if len(filled) > MAX_CHOICES:
                raise serializers.ValidationError(
                    {"options": f"Multiple choice allows at most {MAX_CHOICES} options."}
                )
            # Answers are graded by option text, so two options that read the
            # same would both count as correct.
            if len(set(filled)) != len(filled):
                raise serializers.ValidationError(
                    {"options": "Each option must be different from the others."}
                )
            if not correct:
                raise serializers.ValidationError(
                    {"correct_answer": "Select the correct option."}
                )
            if correct not in option_texts:
                raise serializers.ValidationError(
                    {"correct_answer": "Correct answer must match one of the options."}
                )
        elif qtype == Question.QuestionType.TRUE_FALSE:
            normalized = correct.lower()
            if normalized not in ("true", "false"):
                raise serializers.ValidationError(
                    {"correct_answer": "Use 'true' or 'false' for true/false questions."}
                )
            attrs["correct_answer"] = normalized
        elif not correct:
            raise serializers.ValidationError(
                {"correct_answer": "An answer key is required for this question type."}
            )

        return attrs


class ExamListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for exam lists."""

    created_by_name = serializers.SerializerMethodField()
    question_count = serializers.SerializerMethodField()
    is_open = serializers.SerializerMethodField()
    schedule_state = serializers.SerializerMethodField()
    department = DepartmentSummarySerializer(read_only=True)
    departments = DepartmentSummarySerializer(many=True, read_only=True)
    category = ExamCategorySummarySerializer(read_only=True)

    class Meta:
        model = Exam
        fields = [
            "id",
            "title",
            "exam_code",
            "department",
            "departments",
            "category",
            "duration_minutes",
            "total_questions",
            "passing_score",
            "status",
            "available_from",
            "available_until",
            "max_attempts",
            "monitoring_enabled",
            "shuffle_questions",
            "shuffle_options",
            "disable_copy_paste",
            "unanswered_counts_as_wrong",
            "requires_assignment",
            "exclude_completed_examinees",
            "results_release_at",
            "show_correct_answers",
            "is_practice",
            "presentation_mode",
            "max_tab_switches",
            "is_open",
            "schedule_state",
            "approval_status",
            "submitted_at",
            "reviewed_at",
            "rejection_note",
            "created_by",
            "created_by_name",
            "created_at",
            "question_count",
        ]
        read_only_fields = [
            "id",
            "created_at",
            "total_questions",
            "created_by",
            "created_by_name",
            "question_count",
            "is_open",
            "schedule_state",
            "approval_status",
            "submitted_at",
            "reviewed_at",
            "rejection_note",
        ]

    def get_created_by_name(self, obj):
        creator = obj.created_by
        return creator.get_full_name() or creator.username

    def get_question_count(self, obj):
        # ``ExamViewSet`` annotates this for list responses; fall back to a query
        # for any other caller that serializes a plain ``Exam``.
        annotated = getattr(obj, "_question_count", None)
        return annotated if annotated is not None else obj.questions.count()

    def get_is_open(self, obj):
        from . import services

        return services.exam_is_open_for_taking(obj)

    def get_schedule_state(self, obj):
        from . import services

        return services.exam_schedule_state(obj)


class ExamTakeSerializer(serializers.ModelSerializer):
    """Examinee-safe exam detail - questions without answer keys."""

    questions = QuestionTakeSerializer(many=True, read_only=True)
    # Shown to examinees so they can see who authored the exam (name only -
    # the email stays staff-side in ExamDetailSerializer).
    created_by_name = serializers.SerializerMethodField()
    # Section grouping for in-exam navigation (Question.section). A plain
    # SerializerMethodField (rather than ExamSectionSerializer(many=True))
    # because ExamSectionSerializer is defined later in this module - a
    # declared field would be evaluated at class-body time and NameError;
    # a method is only called at request time, after the whole module has
    # loaded.
    sections = serializers.SerializerMethodField()
    is_open = serializers.SerializerMethodField()
    schedule_state = serializers.SerializerMethodField()
    department = DepartmentSummarySerializer(read_only=True)
    departments = DepartmentSummarySerializer(many=True, read_only=True)
    category = ExamCategorySummarySerializer(read_only=True)

    class Meta:
        model = Exam
        fields = [
            "id",
            "title",
            "description",
            "instructions",
            "exam_code",
            "department",
            "departments",
            "category",
            "duration_minutes",
            "total_questions",
            "passing_score",
            "status",
            "available_from",
            "available_until",
            "max_attempts",
            "monitoring_enabled",
            "shuffle_questions",
            "shuffle_options",
            "disable_copy_paste",
            "unanswered_counts_as_wrong",
            "requires_assignment",
            "exclude_completed_examinees",
            "results_release_at",
            "show_correct_answers",
            "is_practice",
            "presentation_mode",
            "max_tab_switches",
            "is_open",
            "schedule_state",
            "created_by_name",
            "sections",
            "questions",
        ]
        read_only_fields = fields

    def get_created_by_name(self, obj):
        creator = obj.created_by
        return creator.get_full_name() or creator.username

    def get_sections(self, obj):
        return ExamSectionSerializer(obj.sections.order_by("order"), many=True).data

    def get_is_open(self, obj):
        from . import services

        return services.exam_is_open_for_taking(obj)

    def get_schedule_state(self, obj):
        from . import services

        return services.exam_schedule_state(obj)


class ExamApprovalEventSerializer(serializers.ModelSerializer):
    """One row of an exam's submit/approve/reject audit trail."""

    actor_name = serializers.CharField(source="actor.get_full_name", read_only=True)

    class Meta:
        model = ExamApprovalEvent
        fields = ["id", "action", "note", "actor", "actor_name", "created_at"]
        read_only_fields = fields


class ExamDetailSerializer(serializers.ModelSerializer):
    """Detailed serializer for exam with questions (admin)."""

    questions = QuestionSerializer(many=True, read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", read_only=True)
    created_by_email = serializers.CharField(source="created_by.email", read_only=True)
    submitted_by_name = serializers.CharField(source="submitted_by.get_full_name", read_only=True)
    reviewed_by_name = serializers.CharField(source="reviewed_by.get_full_name", read_only=True)
    publish_readiness = serializers.SerializerMethodField()
    schedule_state = serializers.SerializerMethodField()
    questions_editable = serializers.SerializerMethodField()
    edit_lock = serializers.SerializerMethodField()
    edit_lock_message = serializers.SerializerMethodField()
    can_unpublish = serializers.SerializerMethodField()
    department = DepartmentSummarySerializer(read_only=True)
    departments = DepartmentSummarySerializer(many=True, read_only=True)
    category = ExamCategorySummarySerializer(read_only=True)
    approval_events = ExamApprovalEventSerializer(many=True, read_only=True)

    class Meta:
        model = Exam
        fields = [
            "id",
            "title",
            "description",
            "instructions",
            "exam_code",
            "department",
            "departments",
            "category",
            "duration_minutes",
            "total_questions",
            "passing_score",
            "status",
            "available_from",
            "available_until",
            "max_attempts",
            "monitoring_enabled",
            "shuffle_questions",
            "shuffle_options",
            "disable_copy_paste",
            "unanswered_counts_as_wrong",
            "requires_assignment",
            "exclude_completed_examinees",
            "results_release_at",
            "show_correct_answers",
            "is_practice",
            "presentation_mode",
            "max_tab_switches",
            "created_by",
            "created_by_name",
            "created_by_email",
            "approval_status",
            "submitted_by",
            "submitted_by_name",
            "submitted_at",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "rejection_note",
            "approval_events",
            "questions",
            "publish_readiness",
            "schedule_state",
            "questions_editable",
            "edit_lock",
            "edit_lock_message",
            "can_unpublish",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "created_at",
            "updated_at",
            "total_questions",
            "created_by_name",
            "created_by_email",
            "publish_readiness",
            "schedule_state",
            "questions_editable",
            "edit_lock",
            "edit_lock_message",
            "can_unpublish",
            "approval_status",
            "submitted_by",
            "submitted_by_name",
            "submitted_at",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "rejection_note",
            "approval_events",
        ]

    def get_publish_readiness(self, obj):
        from . import services

        return services.exam_publish_readiness(obj)

    def get_schedule_state(self, obj):
        from . import services

        return services.exam_schedule_state(obj)

    def get_questions_editable(self, obj):
        from . import services

        return services.questions_editable(obj)

    def get_edit_lock(self, obj):
        """Why questions/content/settings are locked: ongoing, published, archived, or null."""
        from . import services

        return services.exam_edit_lock(obj)

    def get_edit_lock_message(self, obj):
        from . import services

        lock = services.exam_edit_lock(obj)
        return services.EDIT_LOCK_MESSAGES[lock] if lock else None

    def get_can_unpublish(self, obj):
        from . import services

        return obj.status == Exam.Status.ACTIVE and services.unpublish_block_reason(obj) is None


class ExamCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer for creating and updating exams."""

    max_attempts = serializers.IntegerField(required=False, default=1, min_value=1)
    department = DepartmentSummarySerializer(read_only=True)
    department_id = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.filter(is_active=True),
        source="department",
        write_only=True,
        required=False,
    )
    departments = DepartmentSummarySerializer(many=True, read_only=True)
    department_ids = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.filter(is_active=True),
        source="departments",
        write_only=True,
        many=True,
        required=False,
        help_text=(
            "Every department this exam should be discoverable from, for "
            "shared/general-ed exams. Defaults to just the home department "
            "(department_id) when omitted."
        ),
    )
    category = ExamCategorySummarySerializer(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=ExamCategory.objects.filter(is_active=True),
        source="category",
        write_only=True,
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Exam
        fields = [
            "id",
            "title",
            "description",
            "instructions",
            "exam_code",
            "department",
            "department_id",
            "departments",
            "department_ids",
            "category",
            "category_id",
            "duration_minutes",
            "passing_score",
            "available_from",
            "available_until",
            "max_attempts",
            "monitoring_enabled",
            "shuffle_questions",
            "shuffle_options",
            "disable_copy_paste",
            "unanswered_counts_as_wrong",
            "requires_assignment",
            "exclude_completed_examinees",
            "results_release_at",
            "show_correct_answers",
            "is_practice",
            "presentation_mode",
            "max_tab_switches",
            "status",
        ]
        # "status" is included so it's readable in the response, but must
        # stay read-only here: the lifecycle actions (publish/archive/
        # submit/approve/reject) are the only path that's allowed to change
        # it, since they enforce readiness checks and the program-head
        # approval gate that a bare PATCH must not be able to bypass.
        read_only_fields = ["id", "exam_code", "status"]

    def validate_duration_minutes(self, value):
        if value < 1:
            raise serializers.ValidationError("Duration must be at least 1 minute.")
        return value

    def validate_passing_score(self, value):
        if not 0 <= value <= 100:
            raise serializers.ValidationError("Passing score must be between 0 and 100.")
        return value

    def validate(self, attrs):
        start = attrs.get(
            "available_from",
            getattr(self.instance, "available_from", None),
        )
        end = attrs.get(
            "available_until",
            getattr(self.instance, "available_until", None),
        )
        if start and end and end <= start:
            raise serializers.ValidationError(
                {"available_until": "End time must be after the start time."}
            )
        if attrs.get("max_attempts") in (None, ""):
            attrs["max_attempts"] = 1

        department = attrs.get("department")
        if self.instance is None and not department:
            raise serializers.ValidationError(
                {"department_id": "Select a department to create an exam."}
            )
        if self.instance is not None and department is not None:
            if self.instance.department_id and department.id != self.instance.department_id:
                raise serializers.ValidationError(
                    {"department_id": "Department cannot be changed after creation."}
                )

        if self.instance is None and not attrs.get("departments") and department:
            attrs["departments"] = [department]

        return attrs

    def create(self, validated_data):
        from . import services

        validated_data.setdefault("max_attempts", 1)
        validated_data.setdefault("description", "")
        validated_data.setdefault("instructions", "")
        department = validated_data["department"]
        validated_data["exam_code"] = services.generate_exam_code(department)
        return super().create(validated_data)


class QuestionImportSerializer(serializers.Serializer):
    """Bulk import questions from a CSV string or JSON list.

    ``dry_run`` validates every row and reports problems without saving, so
    the builder can check an uploaded form before the examiner commits it.
    """

    csv = serializers.CharField(required=False, allow_blank=True)
    questions = serializers.ListField(child=serializers.DictField(), required=False)
    dry_run = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        if not attrs.get("csv") and not attrs.get("questions"):
            raise serializers.ValidationError(
                "Provide either 'csv' or 'questions' for import."
            )
        return attrs


class QuestionReorderSerializer(serializers.Serializer):
    question_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
    )


class ExamSectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamSection
        fields = [
            "id", "exam", "title", "instructions", "order", "questions_per_page", "created_at",
        ]
        read_only_fields = ["id", "exam", "created_at"]


class QuestionPoolSerializer(serializers.ModelSerializer):
    question_count = serializers.SerializerMethodField()

    class Meta:
        model = QuestionPool
        fields = ["id", "exam", "name", "draw_count", "order", "question_count"]
        read_only_fields = ["id", "exam"]

    def get_question_count(self, obj):
        return obj.questions.count()


class ExamAssignmentSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_name = serializers.CharField(source="user.get_full_name", read_only=True)
    user_id = serializers.IntegerField(write_only=True, required=False)
    email = serializers.EmailField(write_only=True, required=False)

    class Meta:
        model = ExamAssignment
        fields = [
            "id", "exam", "user", "user_id", "email", "user_email", "user_name",
            "status", "access_code", "attempts_override", "extra_time_minutes",
            "seat_label", "created_at",
        ]
        read_only_fields = ["id", "exam", "user", "created_at"]

    def validate(self, attrs):
        user_id = attrs.pop("user_id", None)
        email = attrs.pop("email", None)
        if self.instance:
            return attrs
        user = None
        if user_id:
            user = User.objects.filter(pk=user_id).first()
        elif email:
            user = User.objects.filter(email__iexact=email.strip()).first()
        if not user:
            raise serializers.ValidationError("Provide a valid user_id or email.")
        attrs["user"] = user
        return attrs


class ExamMineSerializer(ExamListSerializer):
    attempts_remaining = serializers.SerializerMethodField()
    extra_time_minutes = serializers.SerializerMethodField()

    class Meta(ExamListSerializer.Meta):
        fields = ExamListSerializer.Meta.fields + [
            "attempts_remaining",
            "extra_time_minutes",
            "requires_assignment",
            "is_practice",
        ]

    def get_attempts_remaining(self, obj):
        from . import services

        user = self.context.get("user")
        if not user:
            return None
        return services.attempts_remaining_for_user(obj, user)

    def get_extra_time_minutes(self, obj):
        if not obj.requires_assignment:
            return 0
        user = self.context.get("user")
        if not user:
            return 0
        assignment = ExamAssignment.objects.filter(
            exam=obj, user=user, status=ExamAssignment.Status.ELIGIBLE,
        ).first()
        return assignment.extra_time_minutes if assignment else 0
