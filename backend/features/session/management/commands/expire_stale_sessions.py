"""Close exam sessions that are still open after their time ran out."""

from __future__ import annotations

from django.core.management.base import BaseCommand, CommandError

from features.session.services import expire_stale_sessions


class Command(BaseCommand):
    help = (
        "Auto-submit timed-out in-progress sessions, expire abandoned paused "
        "sessions (SESSION_PAUSE_MAX_MINUTES) and idle setup sessions. "
        "Schedule it every few minutes in production."
    )

    def handle(self, *args, **options):
        result = expire_stale_sessions()
        self.stdout.write(
            self.style.SUCCESS(f"Closed {result.expired} stale session(s).")
        )
        if result.failed:
            # Non-zero exit so the scheduler marks the run failed.
            raise CommandError(f"{result.failed} session(s) could not be closed; see the log.")
