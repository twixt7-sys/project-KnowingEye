"""Session lifecycle business logic."""

from __future__ import annotations

import logging
import random
from datetime import timedelta
from typing import NamedTuple

from django.conf import settings
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ai.identity_store import has_reference
from features.exams.models import ExamAssignment
from features.monitoring.broadcast import broadcast_session_state
from features.session.models import ExamSession, SessionLog
from features.session.submission import auto_submit_expired_session

logger = logging.getLogger(__name__)


def build_question_order(exam) -> list[int]:
    """Return question IDs in presentation order for a new attempt (pools + shuffle)."""
    pools = list(exam.question_pools.prefetch_related('questions').order_by('order'))
    pooled_ids: set[int] = set()
    ordered: list[int] = []

    for pool in pools:
        pool_qids = list(pool.questions.order_by('order').values_list('id', flat=True))
        pooled_ids.update(pool_qids)
        draw = min(pool.draw_count, len(pool_qids))
        if draw > 0:
            ordered.extend(random.sample(pool_qids, draw))

    non_pooled = list(
        exam.questions.exclude(id__in=pooled_ids).order_by('order').values_list('id', flat=True)
    )
    ordered.extend(non_pooled)

    if exam.shuffle_questions:
        random.shuffle(ordered)
    return ordered


def build_option_order(exam, question_ids: list[int]) -> dict[str, list[str]]:
    """Build per-question shuffled option lists for an attempt."""
    result: dict[str, list[str]] = {}
    questions = exam.questions.filter(id__in=question_ids).only(
        'id', 'options', 'question_type', 'shuffle_options_override'
    )
    for question in questions:
        if question.question_type not in ('multiple_choice', 'true_false'):
            continue
        shuffle = exam.shuffle_options
        if question.shuffle_options_override is not None:
            shuffle = question.shuffle_options_override
        options = list(question.options or [])
        if question.question_type == 'true_false' and not options:
            # Match the {text, image} shape every other option uses (see
            # exams/serializers.py option_text()) - the taking UI reads
            # option.text, so plain strings here render as blank, unclickable
            # choices once shuffled into option_order.
            options = [{'text': 'True', 'image': None}, {'text': 'False', 'image': None}]
        if shuffle and len(options) > 1:
            options = options.copy()
            random.shuffle(options)
        result[str(question.id)] = options
    return result


def get_assignment_accommodation(exam, user) -> tuple[int, int]:
    """Return (extra_time_minutes, attempts_override or 0)."""
    if not exam.requires_assignment:
        return 0, 0
    assignment = ExamAssignment.objects.filter(
        exam=exam,
        user=user,
        status=ExamAssignment.Status.ELIGIBLE,
    ).first()
    if not assignment:
        return 0, 0
    return assignment.extra_time_minutes, assignment.attempts_override or 0


def compute_deadline(session: ExamSession) -> timezone.datetime:
    anchor = session.exam_started_at or timezone.now()
    return anchor + timedelta(
        seconds=session.duration_seconds + session.paused_total_seconds
    )

SETUP_MAX_MINUTES = 30

# A paused attempt is still open - the examinee resumes it - so it counts as
# active everywhere an in-progress one does (e.g. blocking a second exam).
ACTIVE_STATUSES = (
    ExamSession.Status.SETUP,
    ExamSession.Status.IN_PROGRESS,
    ExamSession.Status.PAUSED,
)

# Everything that is still open can be terminated, including a paused attempt.
TERMINABLE_STATUSES = ACTIVE_STATUSES


def touch_setup_activity(session: ExamSession) -> None:
    """Reset the setup idle timer while the examinee is actively configuring proctoring."""
    if session.status != ExamSession.Status.SETUP:
        return
    session.started_at = timezone.now()
    session.save(update_fields=["started_at"])


def expire_setup_session_if_idle(
    session: ExamSession,
    *,
    ip_address: str | None = None,
    max_minutes: int = SETUP_MAX_MINUTES,
) -> bool:
    """Expire setup sessions that idle too long before the exam begins."""
    if session.status != ExamSession.Status.SETUP:
        return False
    idle_seconds = (timezone.now() - session.started_at).total_seconds()
    if idle_seconds <= max_minutes * 60:
        return False

    session.status = ExamSession.Status.EXPIRED
    session.submitted_at = timezone.now()
    session.save(update_fields=["status", "submitted_at"])

    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.EXPIRED,
        ip_address=ip_address,
        details={
            "reason": "setup_timeout",
            "idle_seconds": int(idle_seconds),
            "max_minutes": max_minutes,
        },
    )
    return True


def expire_session_if_timed_out(
    session: ExamSession,
    *,
    ip_address: str | None = None,
) -> bool:
    """
    Auto-submit or expire when exam duration is exceeded.

    Returns True when the session was transitioned out of in_progress.
    """
    if session.status != ExamSession.Status.IN_PROGRESS:
        return False
    if not session.is_expired():
        return False

    # A "your results are ready" email is only useful close to the end of the
    # exam. A session closed long afterwards (nobody was sweeping, or the
    # examinee never came back) is still graded, but not announced.
    end_at = session.timed_end_at
    overdue = (timezone.now() - end_at).total_seconds() if end_at else 0
    notify = overdue <= settings.SESSION_AUTO_SUBMIT_EMAIL_GRACE_MINUTES * 60

    if auto_submit_expired_session(session, ip_address=ip_address, notify=notify):
        return True

    session.status = ExamSession.Status.EXPIRED
    session.submitted_at = timezone.now()
    session.save(update_fields=['status', 'submitted_at'])

    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.EXPIRED,
        ip_address=ip_address,
        details={
            'reason': 'server_timeout',
            'duration_seconds': session.duration_seconds,
            'time_elapsed': session.time_elapsed,
        },
    )
    return True


def expire_paused_session_if_abandoned(
    session: ExamSession,
    *,
    ip_address: str | None = None,
    max_minutes: int | None = None,
) -> bool:
    """Expire a proctor-paused attempt that has sat paused for too long.

    A paused attempt's exam clock is frozen, so it can never time out on its
    own: without this cap a pause nobody resumes keeps the session open (and
    counted as live on the monitoring page) indefinitely. The saved responses
    are kept; the attempt is closed as EXPIRED, not graded. Returns True when
    the session was expired.
    """
    if session.status != ExamSession.Status.PAUSED or not session.paused_at:
        return False
    if max_minutes is None:
        max_minutes = settings.SESSION_PAUSE_MAX_MINUTES
    if max_minutes <= 0:
        return False

    now = timezone.now()
    paused_for = (now - session.paused_at).total_seconds()
    if paused_for <= max_minutes * 60:
        return False

    # Close the running pause out first so the recorded totals add up, the
    # same way a terminate does.
    folded = session.fold_pause(now)
    session.status = ExamSession.Status.EXPIRED
    session.submitted_at = now
    session.save(
        update_fields=[
            "status",
            "submitted_at",
            "paused_at",
            "paused_total_seconds",
            "pause_reason",
        ]
    )

    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.EXPIRED,
        ip_address=ip_address,
        details={
            "reason": "pause_timeout",
            "paused_seconds": folded,
            "max_minutes": max_minutes,
        },
    )
    # The examinee's screen and any proctor tile should react at once.
    broadcast_session_state(session)
    return True


def ensure_active_session(session: ExamSession, *, ip_address: str | None = None) -> bool:
    """Expire if timed out; return True if proctoring/exam is still active."""
    expire_setup_session_if_idle(session, ip_address=ip_address)
    expire_session_if_timed_out(session, ip_address=ip_address)
    expire_paused_session_if_abandoned(session, ip_address=ip_address)
    return session.status in ACTIVE_STATUSES


class SweepResult(NamedTuple):
    """Outcome of one expire_stale_sessions() pass."""

    expired: int
    failed: int


def expire_stale_sessions() -> SweepResult:
    """Close every open session whose time has run out or whose pause was abandoned.

    Covers setup (idle too long), in-progress (exam time elapsed: auto-submit)
    and paused (paused past SESSION_PAUSE_MAX_MINUTES). Safe to call from
    several places at once - the scheduled command and the monitoring
    endpoints both do: each row is locked and re-read before it is touched,
    and a row another caller is already working on is skipped. One session
    that fails to close is logged and does not stop the rest.
    """
    candidate_ids = list(
        ExamSession.objects.filter(status__in=ACTIVE_STATUSES).values_list("pk", flat=True)
    )
    expired = failed = 0
    for pk in candidate_ids:
        try:
            with transaction.atomic():
                session = (
                    ExamSession.objects.select_for_update(skip_locked=True, of=("self",))
                    .select_related("exam")
                    .filter(pk=pk, status__in=ACTIVE_STATUSES)
                    .first()
                )
                if session is None:
                    continue  # finished, or locked by another caller
                before = session.status
                ensure_active_session(session)
                if session.status != before:
                    expired += 1
        except Exception:  # noqa: BLE001 - keep sweeping the others
            failed += 1
            logger.exception("could not expire session %s", pk)
    return SweepResult(expired=expired, failed=failed)


def assert_no_other_active_exam(user, exam, *, ip_address: str | None = None) -> None:
    """Block starting a different exam while another session is still active."""
    others = (
        ExamSession.objects.filter(user=user, status__in=ACTIVE_STATUSES)
        .exclude(exam_id=exam.pk)
        .select_related("exam")
        .order_by("-started_at")
    )
    for other in others:
        if not ensure_active_session(other, ip_address=ip_address):
            continue
        phase = {
            ExamSession.Status.SETUP: "being set up",
            ExamSession.Status.PAUSED: "paused",
        }.get(other.status, "in progress")
        raise ValidationError(
            {
                "exam": (
                    f'You already have an exam {phase}: "{other.exam.title}". '
                    "Finish or wait for that session to end before starting another exam."
                )
            }
        )


def _raise_if_integrity_blocks_create(user, exam, *, ip_address: str | None = None) -> None:
    """Turn a unique-active-session IntegrityError into a clear validation error."""
    assert_no_other_active_exam(user, exam, ip_address=ip_address)
    active = ExamSession.objects.filter(
        user=user,
        exam=exam,
        status__in=ACTIVE_STATUSES,
    ).first()
    if active:
        raise ValidationError(
            {"exam": f"You already have an active session for this exam (ID: {active.id})."}
        )
    raise ValidationError(
        {"exam": "Could not start exam session because another active session exists."}
    )


def _identity_check_bypassable() -> bool:
    """True only when running with DEBUG on and the AI pipeline explicitly
    disabled (``KE_ENABLE_PIPELINE=False``) - i.e. an environment where no
    real camera enrollment can ever succeed (CI, a headless dev/test box).
    Never true outside DEBUG, so this can't loosen monitoring anywhere real
    (staging/production always run with DEBUG off)."""
    if not settings.DEBUG:
        return False
    ke_settings = getattr(settings, "KNOWING_EYE", {})
    return not ke_settings.get("ENABLE_PIPELINE", True)


def begin_exam_session(
    session: ExamSession,
    *,
    ip_address: str | None = None,
) -> ExamSession:
    """Transition from setup to timed in-progress after identity enrollment."""
    if not session.can_begin_exam():
        raise ValidationError(
            {"status": f"Cannot begin exam with status '{session.status}'."}
        )

    # Re-validate the scheduling window here, not just at session creation -
    # a SETUP session's idle timer resets on every /begin poll (see
    # touch_setup_activity), so it can be kept alive well past
    # available_until without this check and still start a timed attempt on
    # a closed exam.
    from features.exams.services import assert_exam_available_for_user

    assert_exam_available_for_user(session.exam, session.user)

    if session.exam.monitoring_enabled and not has_reference(session.id):
        if _identity_check_bypassable():
            logger.warning(
                "Bypassing identity enrollment check for session %s: DEBUG is on "
                "and the AI pipeline is disabled, so no reference could ever be "
                "enrolled here.",
                session.id,
            )
        else:
            raise ValidationError(
                {"identity": "Enroll a reference face before beginning the exam."}
            )

    extra_time, _ = get_assignment_accommodation(session.exam, session.user)
    session.accommodation_extra_minutes = extra_time
    session.status = ExamSession.Status.IN_PROGRESS
    session.exam_started_at = timezone.now()
    session.time_remaining = session.duration_seconds
    question_order = build_question_order(session.exam)
    session.question_order = question_order
    session.option_order = build_option_order(session.exam, question_order)
    session.deadline_at = compute_deadline(session)
    session.save(
        update_fields=[
            "status",
            "exam_started_at",
            "time_remaining",
            "question_order",
            "option_order",
            "deadline_at",
            "accommodation_extra_minutes",
        ]
    )

    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.EXAM_BEGAN,
        ip_address=ip_address,
        details={
            "duration_minutes": session.exam.duration_minutes,
            "monitoring_enabled": session.exam.monitoring_enabled,
            "shuffle_questions": session.exam.shuffle_questions,
        },
    )
    return session


def pause_session(
    session: ExamSession,
    *,
    paused_by=None,
    reason: str = "",
    ip_address: str | None = None,
) -> ExamSession:
    """Stop an in-progress attempt's exam clock until a proctor resumes it.

    The examinee cannot answer or submit while paused (those endpoints only
    accept IN_PROGRESS), and the time spent paused is added back to their
    deadline on resume.
    """
    # An attempt whose time already ran out must be closed out (auto-submitted
    # or expired), not frozen with nothing left on the clock.
    ensure_active_session(session, ip_address=ip_address)
    session.refresh_from_db()
    if session.status != ExamSession.Status.IN_PROGRESS:
        raise ValidationError(
            {"status": f"Cannot pause session with status: {session.get_status_display()}"}
        )

    reason = (reason or "").strip()
    # Compare-and-set on the status so a pause that races a submit/terminate
    # can never drag a finished session back to PAUSED.
    updated = ExamSession.objects.filter(
        pk=session.pk, status=ExamSession.Status.IN_PROGRESS
    ).update(
        status=ExamSession.Status.PAUSED,
        paused_at=timezone.now(),
        pause_reason=reason,
    )
    session.refresh_from_db()
    if not updated:
        raise ValidationError(
            {"status": f"Cannot pause session with status: {session.get_status_display()}"}
        )

    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.PAUSED,
        ip_address=ip_address,
        details={
            "paused_by": getattr(paused_by, "username", None),
            "reason": reason,
            "time_remaining_seconds": session.time_remaining_seconds,
        },
    )
    broadcast_session_state(session)
    return session


def resume_session(
    session: ExamSession,
    *,
    resumed_by=None,
    ip_address: str | None = None,
) -> ExamSession:
    """Restart a paused attempt, giving back the time it spent paused."""
    with transaction.atomic():
        locked = ExamSession.objects.select_for_update().get(pk=session.pk)
        if locked.status != ExamSession.Status.PAUSED:
            raise ValidationError(
                {"status": f"Cannot resume session with status: {locked.get_status_display()}"}
            )
        paused_for = locked.fold_pause()
        locked.status = ExamSession.Status.IN_PROGRESS
        locked.deadline_at = compute_deadline(locked)
        locked.save(
            update_fields=[
                "status",
                "paused_at",
                "paused_total_seconds",
                "pause_reason",
                "deadline_at",
            ]
        )

    session.refresh_from_db()
    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.RESUMED,
        ip_address=ip_address,
        details={
            "resumed_by": getattr(resumed_by, "username", None),
            "paused_seconds": paused_for,
            "time_remaining_seconds": session.time_remaining_seconds,
        },
    )
    broadcast_session_state(session)
    return session


def terminate_session(
    session: ExamSession,
    *,
    terminated_by=None,
    ip_address: str | None = None,
) -> ExamSession:
    """End an attempt for good on a proctor's say-so, and tell the examinee at once.

    The examinee's socket gets a ``session_state`` push (and is then closed);
    anything that misses it learns from its next heartbeat, or from the
    ``session_terminated`` refusal on its next save, submit or frame.
    """
    with transaction.atomic():
        locked = ExamSession.objects.select_for_update().get(pk=session.pk)
        if locked.status not in TERMINABLE_STATUSES:
            raise ValidationError(f"Cannot terminate session with status: {locked.get_status_display()}")
        now = timezone.now()
        # A pause still running when the attempt is terminated ends with it.
        locked.fold_pause(now)
        locked.status = ExamSession.Status.TERMINATED
        locked.submitted_at = now
        locked.save(
            update_fields=[
                "status",
                "submitted_at",
                "paused_at",
                "paused_total_seconds",
                "pause_reason",
            ]
        )

    session.refresh_from_db()
    log = SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.TERMINATED,
        ip_address=ip_address,
        details={"terminated_by": getattr(terminated_by, "username", None)},
    )
    # Keep the last frames as evidence before the examinee's socket is told (and
    # closed); when the frames live in another process its consumer saves them.
    from features.monitoring.evidence import save_termination_snapshots

    save_termination_snapshots(session, session_log=log)
    broadcast_session_state(session)
    return session


# Why a request was refused, as the examinee's browser reads it: it switches
# screens on the ``code`` and only displays the ``error`` text, so the prose
# can be reworded without breaking anything.
_REFUSAL_CODES = {
    ExamSession.Status.PAUSED: "session_paused",
    ExamSession.Status.TERMINATED: "session_terminated",
    ExamSession.Status.EXPIRED: "session_expired",
    ExamSession.Status.COMPLETED: "session_submitted",
    ExamSession.Status.PENDING_REVIEW: "session_submitted",
}
_TERMINATED_MESSAGE = "This exam was terminated by your proctor."


def refusal_body(session: ExamSession, message: str) -> dict[str, str]:
    """400 body for a request the session's current state no longer allows."""
    if session.status == ExamSession.Status.TERMINATED:
        message = _TERMINATED_MESSAGE
    return {
        "error": message,
        "code": _REFUSAL_CODES.get(session.status, "session_not_in_progress"),
    }


def _create_in_progress_session(
    user,
    exam,
    *,
    ip_address: str | None,
    user_agent: str,
) -> ExamSession:
    """Create a session that starts the exam timer immediately (no proctoring)."""
    assert_no_other_active_exam(user, exam, ip_address=ip_address)
    extra_time, _ = get_assignment_accommodation(exam, user)
    now = timezone.now()
    question_order = build_question_order(exam)
    try:
        with transaction.atomic():
            session = ExamSession.objects.create(
                exam=exam,
                user=user,
                ip_address=ip_address,
                user_agent=user_agent,
                status=ExamSession.Status.IN_PROGRESS,
                exam_started_at=now,
                time_remaining=exam.duration_minutes * 60 + extra_time * 60,
                accommodation_extra_minutes=extra_time,
                question_order=question_order,
                option_order=build_option_order(exam, question_order),
            )
            session.deadline_at = compute_deadline(session)
            session.save(update_fields=['deadline_at'])
    except IntegrityError:
        _raise_if_integrity_blocks_create(user, exam, ip_address=ip_address)
        raise  # pragma: no cover

    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.EXAM_BEGAN,
        ip_address=ip_address,
        details={
            "exam_title": exam.title,
            "duration_minutes": exam.duration_minutes,
            "monitoring_enabled": False,
        },
    )
    return session


def send_results_ready_email(session: ExamSession) -> None:
    """Email the examinee that their results for ``session`` are available."""
    if not session.user.email:
        return
    send_mail(
        subject="Your exam results are ready",
        message=(
            f'Grading for "{session.exam.title}" is complete and your results '
            "are now available in Knowing Eye."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[session.user.email],
        fail_silently=True,
    )


def finalize_grading_if_complete(session: ExamSession, *, send_email: bool = True) -> bool:
    """Recompute score and release results once every flagged response is graded.

    Directive Area 03 ("Results"): "hold essay results for manual grading
    (can't auto-release)" and "add email notification on result release."
    A session moves to PENDING_REVIEW at submit time when it has essay/
    unmatched short-answer responses (see ExamSession.submit_session); this
    is the other half - called after each manual grade so the session
    flips to COMPLETED, with a fresh score, the moment the last flagged
    response is graded.

    ``send_email`` lets the grader decide, at the moment grading completes,
    whether the examinee should be emailed that results are ready - it
    defaults to True so existing callers keep the prior always-notify
    behavior.

    Returns:
        True if this call completed the session (grading just finished).
    """
    if session.status != ExamSession.Status.PENDING_REVIEW:
        return False
    if session.responses.filter(flagged_for_review=True, points_awarded__isnull=True).exists():
        return False

    session.calculate_score()
    session.status = ExamSession.Status.COMPLETED
    session.save(update_fields=["status", "total_score", "percentage_score", "passed"])

    if send_email:
        send_results_ready_email(session)
    return True


def get_or_create_setup_session(user, exam, *, ip_address: str | None, user_agent: str) -> tuple[ExamSession, bool]:
    """Return an existing active session or create one for the examinee."""
    if not exam.monitoring_enabled:
        return _get_or_create_unmonitored_session(
            user,
            exam,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    existing = ExamSession.objects.filter(
        exam=exam,
        user=user,
        status=ExamSession.Status.SETUP,
    ).first()
    if existing:
        touch_setup_activity(existing)
        return existing, False

    active = ExamSession.objects.filter(
        exam=exam,
        user=user,
        status__in=(ExamSession.Status.IN_PROGRESS, ExamSession.Status.PAUSED),
    ).first()
    if active:
        raise ValidationError(
            {"exam": f"You already have an active session for this exam (ID: {active.id})."}
        )

    assert_no_other_active_exam(user, exam, ip_address=ip_address)

    try:
        with transaction.atomic():
            session = ExamSession.objects.create(
                exam=exam,
                user=user,
                ip_address=ip_address,
                user_agent=user_agent,
                status=ExamSession.Status.SETUP,
            )
    except IntegrityError:
        _raise_if_integrity_blocks_create(user, exam, ip_address=ip_address)
        raise  # pragma: no cover

    SessionLog.objects.create(
        session=session,
        event_type=SessionLog.EventType.STARTED,
        ip_address=ip_address,
        details={"exam_title": exam.title, "phase": "setup"},
    )
    return session, True


def _get_or_create_unmonitored_session(
    user,
    exam,
    *,
    ip_address: str | None,
    user_agent: str,
) -> tuple[ExamSession, bool]:
    """Resume or create an in-progress session when proctoring is disabled."""
    existing = ExamSession.objects.filter(
        exam=exam,
        user=user,
        status__in=(ExamSession.Status.IN_PROGRESS, ExamSession.Status.PAUSED),
    ).first()
    if existing:
        return existing, False

    stale_setup = ExamSession.objects.filter(
        exam=exam,
        user=user,
        status=ExamSession.Status.SETUP,
    ).first()
    if stale_setup:
        begin_exam_session(stale_setup, ip_address=ip_address)
        return stale_setup, False

    session = _create_in_progress_session(
        user,
        exam,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    return session, True
