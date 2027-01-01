---
feature: weather-location
title: Weather for Almaty
status: approved
source: User request to apply the Almaty location update to the standalone dashboard on 2026-11-10
entry_points: /
related:
code_paths: api/server.js, collector/run_collect.py, collector/backfill.py, collector/backfill_2months.py, collector/sources/weather_source.py, dashboard/src/components/WeatherForecast.js
updated: 2026-11-10
---

# Weather for Almaty

## Main flow

1. Open the private dashboard. The weather card shows current conditions and the forecast for Almaty, Kazakhstan.
2. Forecast times follow the weather location's local time.

## Rules

- New weather imports use Almaty by default. The collector accepts explicit coordinates where supported.
- Stored historical readings retain their original values until the collector imports weather for those dates.
- When the weather service is unavailable, the dashboard can still be used and the weather card shows its initial placeholders.
