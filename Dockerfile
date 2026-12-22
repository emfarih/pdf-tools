# ---------- Builder ----------
FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .

# Install deps into a venv so the runtime stage only gets what it needs
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt gunicorn \
    && rm -rf /opt/venv/lib/python3.12/site-packages/pip* \
              /opt/venv/lib/python3.12/site-packages/setuptools* \
              /opt/venv/lib/python3.12/site-packages/_distutils_hack \
              /opt/venv/lib/python3.12/site-packages/distutils-precedence.pth

# ---------- Runtime ----------
FROM python:3.12-slim AS runtime

ARG APP_VERSION=1.0.6

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    HOME=/app \
    APP_VERSION=${APP_VERSION}

WORKDIR /app

# Create non-root user
RUN addgroup --system app && adduser --system --ingroup app app

# Copy the prepared venv and app source (owned by the app user)
COPY --from=builder /opt/venv /opt/venv
COPY --chown=app:app . /app

USER app

EXPOSE 8080

LABEL version=${APP_VERSION}

# Gunicorn (threaded is fine for IO + CPU light PDF operations)
CMD ["gunicorn", "-b", "0.0.0.0:8080", "app:app", "--workers=2", "--threads=4", "--timeout=60", "--no-control-socket", "--access-logfile=-", "--error-logfile=-"]
