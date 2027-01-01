---
feature: dashboard-v3
title: Remote-first dashboard shell, Overview, Sport 2027, and 7-contour Infrastructure
status: approved
source: User approved full v3 redesign plan on 2027-01-01 (remote-first, no Signal, no Analytics/Chat/OmniRoute/Schedule/QuickEntry/Demo, Prometheus 7-contour graph without internal IPs)
entry_points: /, /#remote, /#overview, /#infra
related: weather-location
code_paths: api/server.js, api/contoursConfig.js, api/prometheusContours.js, api/sportState.js, dashboard/src/
updated: 2027-01-01
---

# Life Dashboard v3

## Main flow

1. Opening `/` checks session auth via `/api/auth-check`. Unauthenticated users see the login screen (`Life`).
2. Authenticated users land directly on **Удалёнка** (`#remote`), showing the full-bleed Guacamole iframe below a 48px topbar.
3. Switching to **Обзор** (`#overview`) or **Инфраструктура** (`#infra`) updates the URL hash and hides the remote iframe via CSS without unmounting it, preserving any active RDP session.
4. Clicking the temperature pill in the topbar opens a popover with Almaty current conditions and the next 8 hourly temperatures.
5. On **Обзор**, users see readiness hero + factors + 14d strip + AI brief, a 3-cell live strip (`Сейчас`, `Инфра`, `Стрик кода`), **Спорт 2027** with an expandable `+ Замер` form (`POST /api/sport`), 3 domain cards (`Тело`, `Разум`, `Работа`), **Тренды** (`7д / 30д / 90д`), and **Корреляции**.
6. On **Инфраструктура**, users see a summary bar (`X/7 контуров онлайн`, `1ч / 6ч / 24ч`), an interactive SVG topology graph across all 7 logical contours (`Edge`, `Personal`, `Apps`, `Dev`, `Agents`, `LLM`, `Corp`), and a detail panel with resource metrics, sparklines, egress category, live per-container breakdown (`CPU %`, `RAM`, relative bar from cAdvisor via Prometheus), and public services.

## Rules

- Removed features (`Аналитика`, `LibreChat`, `OmniRoute`, `Приложения`, `Расписание`, `+ Ввод` / QuickEntry, public demo) must not appear in the UI or API routes.
- When `Удалёнка` is active, an external link button (`↗`) opens `https://rdp.gigglin.tech/` in a new tab.
- When Prometheus is unavailable, `/api/infra/contours` returns `source: "fallback"` with all 7 logical contours (`status: "unknown"`) and public links intact.
- `/api/infra/contours` and the UI must never expose internal IPv4 addresses, proxy IPs, VLAN numbers, VMIDs, internal ports, SSH aliases, or `.home.arpa` hostnames.
- Sport 2027 check-in form saves measurements via `POST /api/sport` and immediately updates the card.
- When the weather service is unavailable, the temperature pill displays `—` and the popover shows an empty/unavailable state without breaking navigation.
