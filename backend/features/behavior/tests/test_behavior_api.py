from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from features.behavior.models import Alert, BehaviorLog
from features.behavior.services import persist_analysis
from features.exams.models import Exam
from features.session.models import ExamSession

User = get_user_model()


class BehaviorAPITests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_beh",
            email="admin_beh@test.local",
            password="TestPass123!",
            role=User.Role.ADMIN,
        )
        self.examinee = User.objects.create_user(
            username="student_beh",
            email="student_beh@test.local",
            password="TestPass123!",
            role=User.Role.STUDENT,
        )
        exam = Exam.objects.create(
            title="Behavior Exam",
            description="",
            duration_minutes=10,
            passing_score=50,
            status=Exam.Status.ACTIVE,
            created_by=self.admin,
        )
        self.session = ExamSession.objects.create(exam=exam, user=self.examinee)

    def test_persist_analysis_creates_records(self):
        analysis = {
            "events": [
                {
                    "event_type": "looking_away",
                    "score_pct": 45.0,
                    "confidence_pct": 80.0,
                    "metadata": {},
                }
            ],
            "alerts": [
                {
                    "type": "gaze_focus",
                    "severity": "medium",
                    "message": "Gaze below threshold",
                    "metric_pct": 45.0,
                }
            ],
        }
        counts = persist_analysis(self.session, analysis)
        self.assertEqual(counts["behavior_logs"], 1)
        self.assertEqual(counts["alerts"], 1)
        self.assertEqual(BehaviorLog.objects.filter(session=self.session).count(), 1)
        self.assertEqual(Alert.objects.filter(session=self.session).count(), 1)

    def test_list_behavior_logs_authenticated(self):
        BehaviorLog.objects.create(
            session=self.session,
            event_type=BehaviorLog.EventType.NO_FACE,
            score=0.4,
            confidence=0.7,
        )
        self.client.force_authenticate(user=self.examinee)
        response = self.client.get(f"/api/behavior/logs/?session={self.session.id}")
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class AlertPermissionTests(APITestCase):
    """Regression tests for DEF-006: only ``behavior.resolve`` holders may clear alerts."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_alert", email="admin_alert@test.local",
            password="TestPass123!", role=User.Role.ADMIN,
        )
        self.examinee = User.objects.create_user(
            username="student_alert", email="student_alert@test.local",
            password="TestPass123!", role=User.Role.STUDENT,
        )
        exam = Exam.objects.create(
            title="Alert Exam", description="", duration_minutes=10, passing_score=50,
            status=Exam.Status.ACTIVE, created_by=self.admin,
        )
        self.session = ExamSession.objects.create(exam=exam, user=self.examinee)
        self.alert = Alert.objects.create(
            session=self.session, alert_type="no_face", message="Face missing", metric_pct=0.0,
        )
        self.url = f"/api/behavior/alerts/{self.alert.id}/"

    def _resolved(self):
        self.alert.refresh_from_db()
        return self.alert.resolved

    def test_examinee_cannot_patch_alert_resolved(self):
        self.client.force_authenticate(user=self.examinee)
        response = self.client.patch(self.url, {"resolved": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertFalse(self._resolved())

    def test_admin_cannot_use_generic_patch_either(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.patch(self.url, {"resolved": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertFalse(self._resolved())

    def test_examinee_cannot_use_resolve_action(self):
        self.client.force_authenticate(user=self.examinee)
        response = self.client.post(f"{self.url}resolve/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(self._resolved())

    def test_examinee_cannot_use_resolve_all(self):
        self.client.force_authenticate(user=self.examinee)
        response = self.client.post("/api/behavior/alerts/resolve_all/", {"session": str(self.session.id)}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(self._resolved())

    def test_examinee_cannot_delete_alert(self):
        self.client.force_authenticate(user=self.examinee)
        response = self.client.delete(self.url)
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertTrue(Alert.objects.filter(pk=self.alert.pk).exists())

    def test_admin_can_resolve_via_action(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.post(f"{self.url}resolve/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(self._resolved())
