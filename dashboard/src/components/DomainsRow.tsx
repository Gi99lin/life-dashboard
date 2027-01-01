import type { DayEntry, MetricsPayload } from '../types/api';
import { getDays } from '../lib/metrics';
import { Sparkline } from './Sparkline';

const LANG_COLORS = ['var(--blue)', 'var(--yellow)', 'var(--aqua)', 'var(--orange)'];

function rangeOf(days: DayEntry[], get: (d: DayEntry) => number | null | undefined) {
  const values = days.map(get).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (!values.length) return { min: 0, max: 1 };
  return { min: Math.min(...values), max: Math.max(...values) };
}

function RangeBar({
  value,
  min,
  max,
  color,
}: {
  value: number | null | undefined;
  min: number;
  max: number;
  color: string;
}) {
  if (value == null || !Number.isFinite(value)) return <div className="range-track" />;
  const span = max - min || 1;
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  return (
    <div className="range-track" aria-hidden="true">
      <div className="range-band" style={{ left: '25%', right: '20%' }} />
      <div className="range-dot" style={{ left: `${pct}%`, background: color }} />
    </div>
  );
}

function LanguageDonut({ entries, centerText }: { entries: Array<[string, number]>; centerText: string }) {
  const total = entries.reduce((sum, [, h]) => sum + h, 0) || 1;
  const r = 24;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--surface-active)" strokeWidth="7" />
      {entries.map(([name, hours], idx) => {
        const len = (hours / total) * circ;
        const el = (
          <circle
            key={name}
            cx="32"
            cy="32"
            r={r}
            fill="none"
            stroke={LANG_COLORS[idx % LANG_COLORS.length]}
            strokeWidth="7"
            strokeDasharray={`${len} ${circ - len}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 32 32)"
          />
        );
        offset += len;
        return el;
      })}
      <text
        x="32"
        y="36"
        textAnchor="middle"
        fill="var(--fg)"
        fontFamily="var(--font-mono)"
        fontSize="11"
        fontWeight="600"
      >
        {centerText}
      </text>
    </svg>
  );
}

interface DomainsRowProps {
  data: MetricsPayload;
}

export function DomainsRow({ data }: DomainsRowProps) {
  const days = getDays(data);
  const last = days[days.length - 1];
  const garmin = last?.garmin || {};
  const wakatime = last?.wakatime;
  const github = last?.github;

  const phases = garmin.sleep_phases || {};
  const deep = phases.deep_h ?? phases.deep ?? 0;
  const light = phases.light_h ?? phases.light ?? 0;
  const rem = phases.rem_h ?? phases.rem ?? 0;
  const awake = phases.awake_h ?? phases.awake ?? 0;
  const phaseTotal = deep + light + rem + awake;
  const sleepHoursDisplay =
    typeof garmin.sleep_hours === 'number' && Number.isFinite(garmin.sleep_hours)
      ? +garmin.sleep_hours.toFixed(1)
      : '—';
  const hrRange = rangeOf(days, (d) => d.garmin?.resting_hr);
  const spo2Range = rangeOf(days, (d) => d.garmin?.spo2_avg);
  const bbRange = rangeOf(days, (d) => d.garmin?.body_battery_max);
  const stressRange = rangeOf(days, (d) => d.garmin?.stress_avg);

  const moodSeries = days
    .slice(-14)
    .map((d) => d.manual?.mood)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const sleepMoodCorr = (data.meta?.correlations?.strongest || []).find(
    (item) => (item.a === 'Сон' && item.b === 'Наст') || (item.a === 'Наст' && item.b === 'Сон'),
  );

  const langEntries = Object.entries(wakatime?.by_language || {}).slice(0, 4);

  return (
    <section className="domains-grid" aria-label="Ключевые домены">
      {/* Тело */}
      <article className="card">
        <div className="card-header">
          <h2 className="card-title">Тело</h2>
          <span className="source-tag">Garmin</span>
        </div>
        <div className="domain-primary">
          <span className="domain-num num" style={{ color: 'var(--aqua)' }}>
            {sleepHoursDisplay}
          </span>
          <span className="domain-unit">ч сна</span>
        </div>

        {phaseTotal > 0 && (
          <>
            <div className="stage-bar" aria-label="Фазы сна">
              {deep ? <span style={{ flex: deep, background: '#3b5566' }} /> : null}
              {light ? <span style={{ flex: light, background: 'var(--aqua)' }} /> : null}
              {rem ? <span style={{ flex: rem, background: 'var(--blue)' }} /> : null}
              {awake ? <span style={{ flex: awake, background: 'var(--red)' }} /> : null}
            </div>
            <div className="stage-legend">
              <span><i style={{ background: '#3b5566' }} />Глубокий</span>
              <span><i style={{ background: 'var(--aqua)' }} />Лёгкий</span>
              <span><i style={{ background: 'var(--blue)' }} />REM</span>
              <span><i style={{ background: 'var(--red)' }} />Бодр.</span>
            </div>
          </>
        )}

        <div className="sub-rows">
          <div className="sub-row">
            <span className="sub-label">Пульс покоя</span>
            <RangeBar value={garmin.resting_hr} min={hrRange.min} max={hrRange.max} color="var(--accent)" />
            <span className="sub-val">{garmin.resting_hr ?? '—'}</span>
          </div>
          <div className="sub-row">
            <span className="sub-label">SpO₂</span>
            <RangeBar value={garmin.spo2_avg} min={spo2Range.min} max={spo2Range.max} color="var(--blue)" />
            <span className="sub-val">{garmin.spo2_avg != null ? `${garmin.spo2_avg}%` : '—'}</span>
          </div>
          <div className="sub-row">
            <span className="sub-label">Body Battery</span>
            <RangeBar value={garmin.body_battery_max} min={bbRange.min} max={bbRange.max} color="var(--accent)" />
            <span className="sub-val">{garmin.body_battery_max ?? '—'}</span>
          </div>
        </div>
      </article>

      {/* Разум */}
      <article className="card">
        <div className="card-header">
          <h2 className="card-title">Разум</h2>
          <span className="source-tag">Obsidian · Garmin</span>
        </div>
        <div className="domain-primary">
          <span className="domain-num num" style={{ color: 'var(--yellow)' }}>
            {last?.manual?.mood ?? '—'}
          </span>
          <span className="domain-unit">/ 5 настроение</span>
        </div>

        <div className="spark-box">
          <Sparkline values={moodSeries} color="var(--purple)" width={240} height={36} fill />
        </div>

        <div className="sub-rows">
          <div className="sub-row">
            <span className="sub-label">Стресс ср.</span>
            <RangeBar value={garmin.stress_avg} min={stressRange.min} max={stressRange.max} color="var(--yellow)" />
            <span className="sub-val">{garmin.stress_avg ?? '—'}</span>
          </div>
          <div className="sub-row">
            <span className="sub-label">Фокус</span>
            <RangeBar value={wakatime?.focus_h} min={0} max={8} color="var(--accent)" />
            <span className="sub-val">{wakatime?.focus_h != null ? `${wakatime.focus_h}ч` : '—'}</span>
          </div>
          <div className="sub-row">
            <span className="sub-label">Сон ↔ Наст</span>
            <span className="domain-note">корреляция</span>
            <span className="sub-val" style={{ color: 'var(--accent)' }}>
              {sleepMoodCorr ? `r=${sleepMoodCorr.r > 0 ? '+' : ''}${sleepMoodCorr.r}` : '—'}
            </span>
          </div>
        </div>
      </article>

      {/* Работа */}
      <article className="card">
        <div className="card-header">
          <h2 className="card-title">Работа</h2>
          <span className="source-tag">{wakatime ? 'WakaTime · GitHub' : 'GitHub'}</span>
        </div>
        <div className="domain-primary">
          <span className="domain-num num" style={{ color: 'var(--accent)' }}>
            {wakatime?.total_h ?? last?.git?.commits ?? '—'}
          </span>
          <span className="domain-unit">{wakatime ? 'ч кода' : 'коммитов'}</span>
        </div>

        {langEntries.length > 0 && (
          <div className="donut-row">
            <LanguageDonut entries={langEntries} centerText={`${wakatime?.total_h ?? ''}ч`} />
            <div className="lang-list">
              {langEntries.map(([name, hours], idx) => (
                <span key={name} className="lang-item">
                  <i style={{ background: LANG_COLORS[idx % LANG_COLORS.length] }} />
                  {name} · {hours}ч
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="sub-rows">
          <div className="sub-row">
            <span className="sub-label">Коммиты</span>
            <RangeBar value={last?.git?.commits} min={0} max={20} color="var(--accent)" />
            <span className="sub-val">
              {last?.git?.commits != null
                ? github?.streak != null
                  ? `${last.git.commits} · ${github.streak}д`
                  : last.git.commits
                : '—'}
            </span>
          </div>
          <div className="sub-row">
            <span className="sub-label">PR / review</span>
            <RangeBar value={github?.prs_merged} min={0} max={8} color="var(--blue)" />
            <span className="sub-val">
              {github ? `${github.prs_merged ?? 0}/${github.reviews ?? 0}` : '—'}
            </span>
          </div>
          <div className="sub-row">
            <span className="sub-label">Deep-work</span>
            <RangeBar value={wakatime?.focus_h} min={0} max={8} color="var(--accent)" />
            <span className="sub-val">{wakatime?.focus_h != null ? `${wakatime.focus_h}ч` : '—'}</span>
          </div>
        </div>
      </article>
    </section>
  );
}
