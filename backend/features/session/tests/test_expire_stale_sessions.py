"""Sweeping sessions that are still open after their time ran out.

Covers the scheduled ``expire_stale_sessions`` command, the paused-session cap,
and the monitoring listing closing stale rows before it reports them live.
"""

from datetime import timedelta
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core import mail
from django.core.management.base import CommandError
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from features.exams.models import Exam, Question
from features.session.models import ExamSession, SessionLog
from features.session.services import (
    SETUP_MAX_MINUTES,
    expire_paused_session_if_abandoned,
    expire_stale_sessions,
)

User = get_user_model()

EXAM_MINUTES = 10


class _SessionFactoryMixin:
    def setUp(self):
        super().setUp()
        self.admin = User.objects.create_user(
            username="sweep_admin",
            email="sweep_admin@test.local",
            password="TestPass123!",
            role=User.Role.ADMIN,
        )
        self.exam = Exam.objects.create(
            title="Sweep Exam",
            description="",
            duration_minutes=EXAM_MINUTES,
            passing_score=50,
            status=Exam.Status.ACTIVE,
            created_by=self.admin,
        )
        self.question = Question.objects.create(
            exam=self.exam,
            question_text="Yes or no?",
            question_type=Question.QuestionType.TRUE_FALSE,
            options=["True", "False"],
            correct_answer="True",
            points=1,
            order=1,
        )
        self._n = 0

    def make_session(self, *, status_, elapsed=timedelta(0), paused_for=None):
        """A session for a fresh examinee (one open session per user is enforced)."""
        self._n += 1
        user = User.objects.create_user(
            username=f"sweep_student_{self._n}",
            email=f"sweep_student_{self._n}@test.local",
            password="TestPass123!",
            role=User.Role.STUDENT,
        )
        now = timezone.now()
        started = now - elapsed
        session = ExamSession.objects.create(
            exam=self.exam,
            user=user,
            status=status_,
            exam_started_at=None if status_ == ExamSession.Status.SETUP else started,
            time_remaining=EXAM_MINUTES * 60,
            question_order=[self.question.id],
            paused_at=(now - paused_for) if paused_for is not None else None,
        )
        session.deadline_at = started + timedelta(seconds=session.duration_seconds)
        session.save(update_fields=["deadline_at"])
        return session


class ExpireStaleSessionsTests(_SessionFactoryMixin, APITestCase):
    def test_timed_out_in_progress_session_is_auto_submitted(self):
        stale = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 5),
        )

        result = expire_stale_sessions()

        self.assertEqual((result.expired, result.failed), (1, 0))
        stale.refresh_from_db()
        self.assertIn(
            stale.status,
            (ExamSession.Status.COMPLETED, ExamSession.Status.PENDING_REVIEW),
        )
        self.assertIsNotNone(stale.submitted_at)
        log = SessionLog.objects.get(session=stale, event_type=SessionLog.EventType.SUBMITTED)
        self.assertEqual(log.details["source"], "auto_timeout")

    @override_settings(SESSION_AUTO_SUBMIT_EMAIL_GRACE_MINUTES=60)
    def test_recently_timed_out_session_emails_the_examinee(self):
        recent = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 5),
        )

        expire_stale_sessions()

        recent.refresh_from_db()
        self.assertEqual(recent.status, ExamSession.Status.COMPLETED)
        self.assertEqual([m.to for m in mail.outbox], [[recent.user.email]])
        log = SessionLog.objects.get(session=recent, event_type=SessionLog.EventType.SUBMITTED)
        self.assertTrue(log.details["email_sent"])

    @override_settings(SESSION_AUTO_SUBMIT_EMAIL_GRACE_MINUTES=60)
    def test_long_overdue_session_is_graded_without_an_email(self):
        # Ended 19 days ago, like a session left open since Nov 30.
        stale = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(days=19, minutes=EXAM_MINUTES),
        )

        result = expire_stale_sessions()

        self.assertEqual((result.expired, result.failed), (1, 0))
        stale.refresh_from_db()
        self.assertEqual(stale.status, ExamSession.Status.COMPLETED)
        self.assertIsNotNone(stale.percentage_score)
        self.assertEqual(mail.outbox, [])
        log = SessionLog.objects.get(session=stale, event_type=SessionLog.EventType.SUBMITTED)
        self.assertEqual(log.details["source"], "auto_timeout")
        self.assertFalse(log.details["email_sent"])

    def test_in_progress_session_with_time_left_is_left_alone(self):
        live = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS, elapsed=timedelta(minutes=2)
        )

        result = expire_stale_sessions()

        self.assertEqual((result.expired, result.failed), (0, 0))
        live.refresh_from_db()
        self.assertEqual(live.status, ExamSession.Status.IN_PROGRESS)

    @override_settings(SESSION_PAUSE_MAX_MINUTES=120)
    def test_abandoned_paused_session_is_expired(self):
        abandoned = self.make_session(
            status_=ExamSession.Status.PAUSED,
            elapsed=timedelta(minutes=3),
            paused_for=timedelta(hours=3),
        )

        result = expire_stale_sessions()

        self.assertEqual((result.expired, result.failed), (1, 0))
        abandoned.refresh_from_db()
        self.assertEqual(abandoned.status, ExamSession.Status.EXPIRED)
        self.assertIsNotNone(abandoned.submitted_at)
        # The running pause is folded into the total, not left dangling.
        self.assertIsNone(abandoned.paused_at)
        self.assertGreaterEqual(abandoned.paused_total_seconds, 3 * 3600)
        log = SessionLog.objects.get(session=abandoned, event_type=SessionLog.EventType.EXPIRED)
        self.assertEqual(log.details["reason"], "pause_timeout")
        self.assertEqual(log.details["max_minutes"], 120)

    @override_settings(SESSION_PAUSE_MAX_MINUTES=120)
    def test_recently_paused_session_is_left_alone(self):
        paused = self.make_session(
            status_=ExamSession.Status.PAUSED,
            elapsed=timedelta(minutes=3),
            paused_for=timedelta(minutes=20),
        )

        result = expire_stale_sessions()

        self.assertEqual(result.expired, 0)
        paused.refresh_from_db()
        self.assertEqual(paused.status, ExamSession.Status.PAUSED)
        self.assertIsNotNone(paused.paused_at)

    @override_settings(SESSION_PAUSE_MAX_MINUTES=0)
    def test_zero_disables_the_pause_cap(self):
        paused = self.make_session(
            status_=ExamSession.Status.PAUSED,
            elapsed=timedelta(minutes=3),
            paused_for=timedelta(days=2),
        )

        self.assertFalse(expire_paused_session_if_abandoned(paused))
        self.assertEqual(expire_stale_sessions().expired, 0)
        paused.refresh_from_db()
        self.assertEqual(paused.status, ExamSession.Status.PAUSED)

    def test_idle_setup_session_is_expired(self):
        setup = self.make_session(status_=ExamSession.Status.SETUP)
        ExamSession.objects.filter(pk=setup.pk).update(
            started_at=timezone.now() - timedelta(minutes=SETUP_MAX_MINUTES + 5)
        )

        self.assertEqual(expire_stale_sessions().expired, 1)
        setup.refresh_from_db()
        self.assertEqual(setup.status, ExamSession.Status.EXPIRED)

    def test_finished_sessions_are_never_touched(self):
        done = self.make_session(
            status_=ExamSession.Status.COMPLETED,
            elapsed=timedelta(minutes=EXAM_MINUTES + 30),
        )

        self.assertEqual(expire_stale_sessions().expired, 0)
        done.refresh_from_db()
        self.assertEqual(done.status, ExamSession.Status.COMPLETED)

    def test_running_it_twice_does_nothing_the_second_time(self):
        self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 5),
        )

        self.assertEqual(expire_stale_sessions().expired, 1)
        self.assertEqual(expire_stale_sessions().expired, 0)

    def test_one_failing_session_does_not_stop_the_others(self):
        bad = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 5),
        )
        good = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 5),
        )

        from features.session import services

        real = services.ensure_active_session

        def flaky(session, **kwargs):
            if session.pk == bad.pk:
                raise RuntimeError("boom")
            return real(session, **kwargs)

        with mock.patch.object(services, "ensure_active_session", side_effect=flaky):
            result = expire_stale_sessions()

        self.assertEqual((result.expired, result.failed), (1, 1))
        bad.refresh_from_db()
        good.refresh_from_db()
        self.assertEqual(bad.status, ExamSession.Status.IN_PROGRESS)
        self.assertNotEqual(good.status, ExamSession.Status.IN_PROGRESS)

    def test_command_reports_and_fails_loudly(self):
        self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 5),
        )
        out = StringIO()
        call_command("expire_stale_sessions", stdout=out)
        self.assertIn("Closed 1 stale session(s).", out.getvalue())

        from features.session.services import SweepResult

        with mock.patch(
            "features.session.management.commands.expire_stale_sessions.expire_stale_sessions",
            return_value=SweepResult(expired=0, failed=2),
        ):
            with self.assertRaises(CommandError):
                call_command("expire_stale_sessions", stdout=StringIO())


@override_settings(API_CACHE_TTL_SECONDS=0, SESSION_PAUSE_MAX_MINUTES=120)
class MonitoringListingSweepTests(_SessionFactoryMixin, APITestCase):
    """The monitoring page must not list ended exams' candidates as live."""

    def setUp(self):
        super().setUp()
        self.client.force_authenticate(self.admin)

    def _live_ids(self):
        response = self.client.get(
            "/api/reports/sessions/", {"status": "in_progress,paused", "page_size": 100}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return {row["id"] for row in response.data["results"]}

    def test_stale_sessions_drop_off_the_live_listing(self):
        ended = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 60),
        )
        forgotten = self.make_session(
            status_=ExamSession.Status.PAUSED,
            elapsed=timedelta(minutes=3),
            paused_for=timedelta(hours=5),
        )
        running = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS, elapsed=timedelta(minutes=2)
        )
        paused_now = self.make_session(
            status_=ExamSession.Status.PAUSED,
            elapsed=timedelta(minutes=3),
            paused_for=timedelta(minutes=5),
        )

        live = self._live_ids()

        self.assertEqual(live, {str(running.id), str(paused_now.id)})
        ended.refresh_from_db()
        forgotten.refresh_from_db()
        self.assertNotEqual(ended.status, ExamSession.Status.IN_PROGRESS)
        self.assertEqual(forgotten.status, ExamSession.Status.EXPIRED)

    def test_listing_still_works_when_the_sweep_fails(self):
        running = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS, elapsed=timedelta(minutes=2)
        )
        with mock.patch(
            "features.session.services.expire_stale_sessions", side_effect=RuntimeError("db")
        ):
            self.assertEqual(self._live_ids(), {str(running.id)})

    def test_listing_finished_sessions_does_not_sweep(self):
        with mock.patch("features.session.services.expire_stale_sessions") as sweep:
            response = self.client.get("/api/reports/sessions/", {"status": "completed"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        sweep.assert_not_called()

    def test_summary_active_count_ignores_stale_sessions(self):
        self.make_session(
            status_=ExamSession.Status.IN_PROGRESS,
            elapsed=timedelta(minutes=EXAM_MINUTES + 60),
        )
        running = self.make_session(
            status_=ExamSession.Status.IN_PROGRESS, elapsed=timedelta(minutes=2)
        )

        response = self.client.get("/api/reports/summary/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["active_sessions"], 1)
        running.refresh_from_db()
        self.assertEqual(running.status, ExamSession.Status.IN_PROGRESS)
