import type { InfraPulse, MetricsPayload, NowPulse, SportState } from '../types/api';
import { HeroCard } from './HeroCard';
import { LiveStrip } from './LiveStrip';
import { SportCard } from './SportCard';
import { DomainsRow } from './DomainsRow';
import { TrendsCard } from './TrendsCard';
import { CorrelationsCard } from './CorrelationsCard';

interface OverviewViewProps {
  data: MetricsPayload;
  nowPulse: NowPulse | null;
  infraPulse: InfraPulse | null;
  onSportUpdated: (nextState: SportState) => void;
  onOpenInfra: () => void;
}

export function OverviewView({
  data,
  nowPulse,
  infraPulse,
  onSportUpdated,
  onOpenInfra,
}: OverviewViewProps) {
  return (
    <main className="view-container" aria-label="Обзор">
      <HeroCard data={data} />
      <LiveStrip
        data={data}
        nowPulse={nowPulse}
        infraPulse={infraPulse}
        onOpenInfra={onOpenInfra}
      />
      <SportCard data={data} onStateUpdated={onSportUpdated} />
      <DomainsRow data={data} />
      <section className="bottom-grid">
        <TrendsCard data={data} />
        <CorrelationsCard data={data} />
      </section>
    </main>
  );
}
