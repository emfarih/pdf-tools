# ---------- Base (build deps) ----------
FROM python:3.12-slim AS base

ARG APP_VERSION=1.0.6

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1 \
    APP_VERSION=${APP_VERSION}

WORKDIR /app

# Create non-root user
RUN addgroup --system app && adduser --system --ingroup app app

# Install runtime libs (kept minimal)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt \
    && pip install --no-cache-dir gunicorn

# Copy app source
COPY . /app

# Ensure permissions
RUN chown -R app:app /app

USER app

EXPOSE 8080

LABEL version=${APP_VERSION}

# Gunicorn (threaded is fine for IO + CPU light PDF operations)
CMD ["gunicorn", "-b", "0.0.0.0:8080", "app:app", "--workers=2", "--threads=4", "--timeout=60", "--access-logfile=-", "--error-logfile=-"]
