# Life Dashboard v3 — Remote-First Redesign & 7-Contour Prometheus Infrastructure

Date: 2027-01-01
Status: Approved

## Intent & Why

The previous dashboard accumulated visual clutter (blueprint grid background, SVG noise, oversized 4-column header with hourly weather and schedule, inconsistent borders/radii, 5,450+ lines of vanilla CSS) and outdated architecture (single-host Docker/Netdata `<status-map>` instead of the 7-contour Proxmox/OpenWrt HomeLab). Meanwhile, several sections (`Аналитика`, `LibreChat`, `OmniRoute`, `Расписание`, `QuickEntry`, and the public demo build) are unused.

The goal is a calm, timeless dark engineering UI (Linear/Raycast aesthetic) that makes **Удалёнка** (Guacamole) the instant primary screen while keeping **Обзор** (including **Спорт 2027** and Almaty weather) and an accurate, security-sanitized **Инфраструктура** view one click away.

## Approaches Considered

1. **Rewrite `dashboard/` from scratch in React 19 + TypeScript + Vite (Chosen):** Clean standalone design token layer (without Signal), predictable interactive SVG 7-contour topology graph, maintainable Sport 2027 check-in form, and clean test suite with Vitest + React Testing Library.
2. **Rewrite in Vanilla JS + Vite:** Lower dependency footprint, but manual DOM/innerHTML management quickly becomes brittle for interactive graph selection, popovers, and stateful forms.
3. **Patch existing vanilla frontend/CSS:** High risk of carrying over visual debt from 5,450 lines of accumulated CSS.

## Decisions

### Visual System (Standalone, No Signal)
- Calm dark palette keeping cool slate neutrals and restrained green accent (`oklch`), `color-scheme: dark`.
- Borders and translucent surfaces use `color-mix(in oklab, ...)` (avoiding `in oklch` with neutrals).
- Typography: `Inter` + `JetBrains Mono` with `tabular-nums` for metrics, streaks, dates, and telemetry.
- Removed visual noise: no blueprint grid, no SVG noise overlay, no green corner glows, no programmer quotes.

### Shell (48px Topbar)
- Left: `Life` wordmark + live sync indicator dot.
- Center/Nav (`<nav aria-label="Разделы">`): `Удалёнка` (default), `Обзор`, `Инфраструктура`, synced with URL hash (`#remote`, `#overview`, `#infra`), using `aria-current="page"` and bottom underline border indicator.
- Right:
  - Single-number Almaty temperature pill (`14°` + icon) opening a native `[popover="auto"]` panel with current conditions and next 8 hours.
  - External link `↗` to open Guacamole in a new tab (shown only when `Удалёнка` is active).

### Screens
1. **Удалёнка (`#remote`, default):** Full-bleed `iframe` (`https://rdp.gigglin.tech/`) filling `calc(100dvh - 48px)`. Mounted once visited and kept alive in DOM (hidden via CSS when inactive) so RDP sessions never drop.
2. **Обзор (`#overview`):** Preserves all analytics-free daily life content including **Спорт 2027** (`ea1be33`):
   - Hero readiness ring, 4 factor rows with sparklines & delta, 14d strip, recommendation, and AI daily brief.
   - Live strip (3 cells): `Сейчас` (WakaTime `now_pulse`), `Инфра` (`X/7 контуров` from Prometheus), `Стрик кода` (GitHub).
   - **Спорт 2027**: home strength (`2/2`), karting (`2/2`), green streak, freeze/penalty badges, 4 KPIs (weight 7d + delta, waist, AMRAP triad, best lap + track), milestone progress bar, and `+ Замер` form (`POST /api/sport`).
   - 3 Domain cards: `Тело` (Garmin), `Разум` (mood/stress/focus/link), `Работа` (WakaTime/GitHub).
   - Bottom 2 columns: `Тренды` (7д/30д/90д Chart.js multi-axis) and `Корреляции` (heatmap + strongest pairs + readiness drivers).
3. **Инфраструктура (`#infra`):**
   - Backed by `GET /api/infra/contours?minutes=60|360|1440` querying **Prometheus** (`PROMETHEUS_URL`, default `http://prometheus:9090`).
   - Interactive SVG topology graph: `Интернет` / `VPN` → `Маршрутизатор` → 7 logical contours (`Edge`, `Personal`, `Apps`, `Dev`, `Agents`, `LLM`, `Corp`) → egress categories (`Прямой выход`, `Резервный прокси`, `Выделенный прокси`).
   - Clicking/activating a contour highlights its connected edges and displays CPU/RAM/Disk/uptime, range sparklines (`1ч / 6ч / 24ч`), egress policy label, and services (with links only for public `https://*.gigglin.tech` URLs).

### Security Invariant (Infrastructure)
`/api/infra/contours` and the UI **must never expose**:
- Internal IPv4 addresses (`10.10.x.x`, `192.168.x.x`, `172.x.x.x`) or proxy IPs (`212.116.x.x`, `194.x.x.x`)
- VLAN numbers, Proxmox VMIDs, internal ports (`:9100`, `:9101`, `:20131`, `:20130`, `:18080`, etc.)
- SSH aliases or internal `.home.arpa` hostnames
Prometheus `instance` labels are mapped strictly server-side to opaque contour IDs and stripped from responses.

### Removed
- `Аналитика` tab (`Findings`, `AnalystChat`, `EvidenceBoard`, `api/analyze.js`, `POST /api/analyze`)
- `LibreChat`, `OmniRoute`, `Приложения` menu
- `Расписание` (`LiveSchedule`, `ScheduleEditor`, schedule modal, `По плану`, `GET/POST /api/schedule`)
- `QuickEntry` (`+ Ввод` button, modal, `GET/POST /api/entry`)
- Public Demo (`Dockerfile.demo`, `nginx.demo.conf`, `src/demo/`, `build:demo`, CI demo job, `mock-*.html`)
- External `<status-map>` bundle, `VITE_STATUS_MAP_API`, legacy single-host Docker/Netdata topology (`api/infraTopology.js`, `api/nginxRoutes.js`, `api/guacamole.js`, `/api/infra/topology`, `/api/metrics/server`, `dockerode`)

### Preserved
- Cookie auth (`/api/login`, `/api/auth-check`, protected `/api/*` & Socket.IO)
- `Спорт 2027` (`api/sportState.js`, `GET/POST /api/sport`, collector Garmin activities/weight)
- Almaty weather coordinates (`43.25249, 76.91150`) and existing uncommitted collector changes
- `GET /api/sync`, `GET /api/metrics`, `GET /api/forecast` (with `WEATHER_PROXY`), `now_pulse` Socket.IO event
