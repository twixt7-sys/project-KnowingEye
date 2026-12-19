"""
Shared Django settings for Knowing Eye (development + production).

Environment-specific overrides live in ``development.py`` and ``production.py``.
Select via ``DJANGO_ENV=development|production`` (see ``__init__.py``).
"""

from __future__ import annotations

import os
from datetime import timedelta
from pathlib import Path

try:
    from decouple import Csv, config as decouple_config  # type: ignore
except ImportError:  # pragma: no cover

    def decouple_config(key, default=None, cast=None):
        value = os.environ.get(key, default)
        if cast is None or value is None:
            return value
        if cast is bool:
            return str(value).lower() in {"1", "true", "yes", "on"}
        if callable(cast):
            return cast(value)
        return value

    def Csv():  # type: ignore[misc]
        return lambda v: [item.strip() for item in str(v).split(",") if item.strip()]


def env_bool(key: str, default: bool) -> bool:
    return decouple_config(key, default=default, cast=bool)


BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent  # backend/
REPO_ROOT = BASE_DIR.parent
AI_PIPELINE_CONFIG = BASE_DIR / "ai" / "config" / "pipeline.yaml"

SECRET_KEY = decouple_config(
    "DJANGO_SECRET_KEY",
    default="django-insecure-change-me-in-production-via-DJANGO_SECRET_KEY",
)
ALLOWED_HOSTS = decouple_config(
    "DJANGO_ALLOWED_HOSTS",
    default="localhost,127.0.0.1,0.0.0.0,testserver",
    cast=Csv(),
)

INSTALLED_APPS = [
    "daphne",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "channels",
    "core",
    "features.authentication",
    "features.exams",
    "features.session",
    "features.monitoring",
    "features.behavior",
    "features.reports",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "core.config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "core.config.wsgi.application"
ASGI_APPLICATION = "core.config.asgi.application"

DB_ENGINE = decouple_config("DB_ENGINE", default="django.db.backends.sqlite3")

if DB_ENGINE == "django.db.backends.postgresql":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": decouple_config("DB_NAME", default="knowing_eye"),
            "USER": decouple_config("DB_USER", default="postgres"),
            "PASSWORD": decouple_config("DB_PASSWORD", default="postgres"),
            "HOST": decouple_config("DB_HOST", default="localhost"),
            "PORT": decouple_config("DB_PORT", default="5432"),
            # Default to 0 (no persistent connections). A pooled host (e.g.
            # Supabase's pgbouncer) has a small, fixed client slot count -
            # holding a connection open per Daphne worker/WebSocket thread
            # for CONN_MAX_AGE seconds exhausts that pool under any real
            # concurrency ("FATAL: max clients reached in session mode").
            # Only raise this if connecting directly to Postgres, uncooled.
            "CONN_MAX_AGE": int(decouple_config("DB_CONN_MAX_AGE", default="0")),
            # Required when the pooler runs in transaction-pooling mode
            # (e.g. Supabase's port 6543) - server-side cursors can't span
            # the pooler's per-transaction connection reassignment. Harmless
            # to leave on for session-mode/direct connections too.
            "DISABLE_SERVER_SIDE_CURSORS": True,
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
            "OPTIONS": {"timeout": 30},
        }
    }

REDIS_URL = decouple_config("REDIS_URL", default="")
if REDIS_URL:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [REDIS_URL]},
        }
    }
    # Shared across workers, so cached responses and their invalidation hold
    # for every process (LocMemCache below is per-process).
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
            "KEY_PREFIX": "knowing-eye",
        }
    }
else:
    CHANNEL_LAYERS = {
        "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"},
    }
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "knowing-eye",
        }
    }

# Seconds to cache expensive read-only aggregate endpoints (reports).
# 0 disables response caching entirely.
API_CACHE_TTL_SECONDS = int(decouple_config("API_CACHE_TTL_SECONDS", default="30"))
# Month (1-12) the academic year begins in. Reports group sessions into school
# years by submission date: with 6, June 2025 - May 2026 is "2025-2026".
SCHOOL_YEAR_START_MONTH = int(decouple_config("SCHOOL_YEAR_START_MONTH", default="6"))

# Seconds to cache rarely-changing reference lists (departments, categories).
# Writes invalidate them immediately; this is only the upper bound.
API_REFERENCE_CACHE_TTL_SECONDS = int(
    decouple_config("API_REFERENCE_CACHE_TTL_SECONDS", default="300")
)

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = decouple_config("DJANGO_TIME_ZONE", default="UTC")
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [BASE_DIR / "static"] if (BASE_DIR / "static").exists() else []

MEDIA_URL = "/media/"
# Point MEDIA_ROOT at a persistent volume in production (e.g. a Railway volume
# mounted at /data -> DJANGO_MEDIA_ROOT=/data/media). The container filesystem
# is wiped on every deploy, which would delete uploaded question pictures.
MEDIA_ROOT = Path(decouple_config("DJANGO_MEDIA_ROOT", default=str(BASE_DIR / "media")))

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_USER_MODEL = "authentication.User"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_PAGINATION_CLASS": "core.pagination.StandardResultsPagination",
    "PAGE_SIZE": 10,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "EXCEPTION_HANDLER": "core.exceptions.handlers.custom_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "60/min",
        "user": "1200/min",
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(
        minutes=int(decouple_config("JWT_ACCESS_TTL_MIN", default="60"))
    ),
    "REFRESH_TOKEN_LIFETIME": timedelta(
        days=int(decouple_config("JWT_REFRESH_TTL_DAYS", default="7"))
    ),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
}

LOGS_DIR = BASE_DIR / "logs"
LOGS_DIR.mkdir(parents=True, exist_ok=True)

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{asctime} [{levelname}] {name}: {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
            "level": "INFO",
        },
        "file": {
            "class": "logging.handlers.RotatingFileHandler",
            "filename": str(LOGS_DIR / "knowing_eye.log"),
            "maxBytes": 5 * 1024 * 1024,
            "backupCount": 5,
            "formatter": "verbose",
            "level": "INFO",
        },
    },
    "loggers": {
        "django": {
            "handlers": ["console", "file"],
            "level": "INFO",
            "propagate": False,
        },
        "knowing_eye": {
            "handlers": ["console", "file"],
            "level": "INFO",
            "propagate": False,
        },
    },
    "root": {"handlers": ["console", "file"], "level": "INFO"},
}

KNOWING_EYE = {
    "PIPELINE_CONFIG": str(AI_PIPELINE_CONFIG),
    "ENABLE_PIPELINE": env_bool("KE_ENABLE_PIPELINE", default=True),
    "STORE_FRAMES": env_bool("KE_STORE_FRAMES", default=False),
    "ALERT_THRESHOLD": float(decouple_config("KE_ALERT_THRESHOLD", default="80")),
}

DEFAULT_FROM_EMAIL = decouple_config("DEFAULT_FROM_EMAIL", default="no-reply@knowingeye.local")
EMAIL_SUBJECT_PREFIX = "[Knowing Eye] "

# Supabase (optional). When set, ``EMAIL_BACKEND`` defaults to
# ``core.utils.supabase_email_backend.SupabaseEmailBackend``, which relays
# outgoing mail (OTP codes included) through the ``send-email`` Supabase Edge
# Function - see ``supabase/functions/send-email`` and ``docs/backend`` for
# setup. Leave both blank to keep the console/SMTP backends unchanged.
SUPABASE_URL = decouple_config("SUPABASE_URL", default="")
SUPABASE_OTP_FUNCTION_SECRET = decouple_config("SUPABASE_OTP_FUNCTION_SECRET", default="")
# Sender address for mail relayed through the Supabase edge function. Left
# blank on purpose: Django's DEFAULT_FROM_EMAIL defaults to a placeholder
# (no-reply@knowingeye.local) that Resend will never accept as a verified
# sender, so SupabaseEmailBackend omits "from" unless this is explicitly
# set - letting the edge function's own RESEND_FROM_EMAIL/onboarding@resend.dev
# default apply instead of silently failing every send.
SUPABASE_FROM_EMAIL = decouple_config("SUPABASE_FROM_EMAIL", default="")

# Seed administrator credentials (consumed by ``manage.py seed_db``).
# Kept out of the committed CSV seed so the bootstrap admin password is
# supplied via the environment (see ``backend/.env``, gitignored) rather
# than living in version control. Defaults are dev-only conveniences.
SEED_ADMIN = {
    "username": decouple_config("SEED_ADMIN_USERNAME", default="admin"),
    "email": decouple_config("SEED_ADMIN_EMAIL", default="admin@knowingeye.test"),
    "password": decouple_config("SEED_ADMIN_PASSWORD", default="adminpass"),
    "first_name": decouple_config("SEED_ADMIN_FIRST_NAME", default="Admin"),
    "last_name": decouple_config("SEED_ADMIN_LAST_NAME", default="User"),
}

# Exam sessions. A proctor-paused attempt that nobody resumes would otherwise
# stay "paused" (and show as a live candidate on the monitoring page) forever,
# because its exam clock is frozen. Past this many minutes in one pause it is
# expired. 0 disables the cap.
SESSION_PAUSE_MAX_MINUTES = int(decouple_config("SESSION_PAUSE_MAX_MINUTES", default="120"))
# A timed-out attempt is auto-submitted and graded. The examinee is emailed
# "results are ready" only if that happens within this many minutes of the
# attempt's deadline; closing one later (a stale session found by the sweep)
# grades it silently.
SESSION_AUTO_SUBMIT_EMAIL_GRACE_MINUTES = int(
    decouple_config("SESSION_AUTO_SUBMIT_EMAIL_GRACE_MINUTES", default="60")
)

# OTP / email verification (Directive Area 01 - "Registration & verification").
# Environment-overridable so a longer TTL or lower attempt cap can be tuned
# without a code change; defaults match what's documented in Chapter 2.
OTP_CODE_LENGTH = 6
OTP_TTL_MINUTES = int(decouple_config("OTP_TTL_MINUTES", default="10"))
OTP_RESEND_COOLDOWN_SECONDS = int(decouple_config("OTP_RESEND_COOLDOWN_SECONDS", default="60"))
OTP_MAX_ATTEMPTS = int(decouple_config("OTP_MAX_ATTEMPTS", default="5"))
# Dev/test convenience: echoes the plaintext code back on the verify-email
# request endpoint so a code can be verified with no working mail transport
# at all. Off by default everywhere; only meaningful when DEBUG is also on
# (the view checks both) - never enable this against a real deployment.
OTP_DEBUG_RETURN_CODE = env_bool("OTP_DEBUG_RETURN_CODE", default=False)
