FROM python:3-slim

ENV PYTHONDONTWRITEBYTECODE 1
ENV PYTHONUNBUFFERED 1
ENV APP_PORT 4242

# Google Chrome stable, installed from Google's own apt repo instead of a
# distro-packaged chromium build: distro packages (e.g. Alpine's `chromium`)
# have historically lagged Google's own security releases by up to a week,
# and this container's whole job is pointing a real browser at
# attacker-supplied URLs, so staying current here matters. bot.py calls
# `webdriver.Chrome(options=options)` with no explicit driver path, so
# Selenium's built-in Selenium Manager (selenium>=4.6) auto-detects this
# browser and fetches the exact matching chromedriver build on first use.
RUN apt-get update && apt-get install -y --no-install-recommends \
      wget gnupg ca-certificates curl \
    && wget -q -O - https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /usr/share/keyrings/google-chrome.gpg \
    && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] http://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update && apt-get install -y --no-install-recommends google-chrome-stable \
    && rm -rf /var/lib/apt/lists/*
    # wget and gnupg are intentionally left installed: google-chrome-stable
    # depends on both directly (its own cron-based auto-update checker uses
    # them), so purging either cascades into removing Chrome too.

RUN mkdir -p /opt/app
COPY . /opt/app/
WORKDIR /opt/app

RUN pip install -r requirements.txt --no-cache-dir

RUN echo ADMIN_PASSWORD=\"$(cat /dev/urandom | tr -dc 'a-zA-Z0-9' | fold -w 32 | head -n 1)\" > .env

EXPOSE 4242
CMD ["/bin/sh", "/opt/app/serve.sh"]