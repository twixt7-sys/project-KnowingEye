"""The exam list must cost a fixed number of queries, however many exams it returns.

The examiner dashboard loads the whole catalog through this endpoint; before the
list queryset loaded its relations up front, every exam added ~5 queries
(creator, home department, category, department set, question count).
"""

from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APITestCase

from features.exams.models import Department, Exam, ExamCategory, Question

User = get_user_model()


class ExamListQueryCountTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_list",
            email="admin_list@test.local",
            password="TestPass123!",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(user=self.admin)
        self.home = Department.objects.create(name="Home Dept", abbreviation="HOM")
        self.other = Department.objects.create(name="Other Dept", abbreviation="OTH")
        self.category, _ = ExamCategory.objects.get_or_create(
            slug="psychological", defaults={"name": "Psychological"}
        )

    def _make_exams(self, count, *, start=0, questions=2):
        for i in range(start, start + count):
            exam = Exam.objects.create(
                title=f"Exam {i}",
                description="d",
                department=self.home,
                category=self.category,
                created_by=self.admin,
                duration_minutes=30,
                passing_score=50,
            )
            exam.departments.set([self.home, self.other])
            for q in range(questions):
                Question.objects.create(
                    exam=exam,
                    question_text=f"Q{q}",
                    question_type="true_false",
                    correct_answer="true",
                    points=1,
                    order=q,
                )

    def _list(self, **params):
        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get("/api/exams/", {"page_size": 100, **params})
        self.assertEqual(response.status_code, 200)
        return response.data["results"], len(ctx)

    def test_query_count_does_not_grow_with_exam_count(self):
        self._make_exams(3)
        _, few = self._list()

        self._make_exams(12, start=3)
        results, many = self._list()

        self.assertEqual(len(results), 15)
        self.assertEqual(many, few, "exam list issues extra queries per exam (N+1)")

    def test_question_count_is_exact(self):
        self._make_exams(2, questions=3)
        results, _ = self._list()
        self.assertEqual({row["question_count"] for row in results}, {3})

    def test_question_count_is_exact_when_filtering_on_the_departments_join(self):
        # Filtering on the many-to-many joins one row per matching department; the
        # annotated count must not be multiplied by that join.
        self._make_exams(2, questions=3)
        results, _ = self._list(departments=self.other.pk)
        self.assertEqual(len(results), 2)
        self.assertEqual({row["question_count"] for row in results}, {3})
