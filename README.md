# Life Dashboard

Личный дашборд с главным экраном **Удалёнка** (Guacamole), разделом **Обзор** (здоровье, сон, Спорт 2027, код, тренды, корреляции, погода Алматы) и мониторингом **7 логических контуров** через Prometheus.

**Стек:** React 19 + TypeScript + Vite (`dashboard/`), Express + Socket.IO API (`api/`), Python-коллектор (`collector/`).

## Локальный запуск

```bash
npm --prefix api ci
npm --prefix dashboard ci

# Реальный API + фронт
npm --prefix api start
npm --prefix dashboard run dev        # http://localhost:5173

# Офлайн UI-режим с моками (без API/Prometheus)
npm --prefix dashboard run dev:mock   # http://localhost:5174
```

## Проверки

```bash
npm --prefix api test
npm --prefix dashboard run typecheck
npm --prefix dashboard test
npm --prefix dashboard run build
python3 -m pytest collector/tests
```

## Документация

- [Индекс фич](docs/features/INDEX.md)
- [Дизайн-спека v3](docs/superpowers/specs/2027-01-01-dashboard-v3-redesign-design.md)
- [Архитектура и runbook](docs/ORIENTATION.md)
