import type { ContourItem, ContourStatus, GraphEdge } from '../types/api';

interface TopologyGraphProps {
  contours: ContourItem[];
  edges: GraphEdge[];
  selectedId: string;
  onSelect: (id: string) => void;
}

const CONTOUR_W = 232;
const CONTOUR_H = 48;
const CONTOUR_X = 432;
const CONTOUR_START_Y = 38;
const CONTOUR_STEP = 58;

const STATIC_NODES: Record<string, { x: number; y: number; w: number; h: number; title: string; role: string }> = {
  internet: { x: 20, y: 150, w: 132, h: 52, title: 'Интернет', role: 'Публичный трафик' },
  vpn: { x: 20, y: 256, w: 132, h: 52, title: 'VPN', role: 'Частный доступ' },
  router: { x: 196, y: 196, w: 164, h: 68, title: 'Маршрутизатор', role: 'Сегментация и правила' },
  'egress-direct': { x: 858, y: 100, w: 198, h: 56, title: 'Прямой выход', role: 'Прямой маршрут' },
  'egress-failover': { x: 858, y: 202, w: 198, h: 56, title: 'Резервный прокси', role: 'Failover egress' },
  'egress-dedicated': { x: 858, y: 304, w: 198, h: 56, title: 'Выделенный прокси', role: 'Строгий маршрут' },
};

const EDGE_COLOR: Record<GraphEdge['kind'], string> = {
  ingress: 'var(--blue)',
  vpn: 'var(--aqua)',
  route: 'color-mix(in oklab, white 38%, transparent)',
  llm: 'var(--purple)',
  monitor: 'var(--accent)',
  egress: 'color-mix(in oklab, white 30%, transparent)',
};

function statusFill(status: ContourStatus): string {
  if (status === 'up') return 'var(--accent)';
  if (status === 'down') return 'var(--red)';
  return 'var(--fg-subtle)';
}

function statusText(status: ContourStatus): string {
  if (status === 'up') return 'онлайн';
  if (status === 'down') return 'недоступен';
  return 'нет данных';
}

export function TopologyGraph({ contours, edges, selectedId, onSelect }: TopologyGraphProps) {
  const contourPos = new Map<string, { x: number; y: number; w: number; h: number }>();
  contours.forEach((c, idx) => {
    contourPos.set(c.id, {
      x: CONTOUR_X,
      y: CONTOUR_START_Y + idx * CONTOUR_STEP,
      w: CONTOUR_W,
      h: CONTOUR_H,
    });
  });

  function boxOf(id: string) {
    return contourPos.get(id) || STATIC_NODES[id];
  }

  function buildEdgePath(edge: GraphEdge): string {
    const a = boxOf(edge.from);
    const b = boxOf(edge.to);
    if (!a || !b) return '';

    // Inter-contour links drawn cleanly on dedicated vertical arc rails
    const isContourA = contourPos.has(edge.from);
    const isContourB = contourPos.has(edge.to);

    if (isContourA && isContourB) {
      const y1 = a.y + a.h / 2;
      const y2 = b.y + b.h / 2;
      if (edge.kind === 'monitor') {
        const x = CONTOUR_X + CONTOUR_W;
        const rail = x + 36;
        return `M ${x} ${y1} C ${rail} ${y1}, ${rail} ${y2}, ${x} ${y2}`;
      }
      if (edge.kind === 'llm') {
        const x = CONTOUR_X + CONTOUR_W;
        const rail = x + 64;
        return `M ${x} ${y1} C ${rail} ${y1}, ${rail} ${y2}, ${x} ${y2}`;
      }
      // edge -> contour proxy links on left inner rail
      const x = CONTOUR_X;
      const rail = x - 34;
      return `M ${x} ${y1} C ${rail} ${y1}, ${rail} ${y2}, ${x} ${y2}`;
    }

    // Standard left-to-right bezier
    const x1 = a.x + a.w;
    const y1 = a.y + a.h / 2;
    const x2 = b.x;
    const y2 = b.y + b.h / 2;
    const dx = Math.max(40, (x2 - x1) * 0.5);
    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  }

  const connectedNodes = new Set<string>([selectedId]);
  if (selectedId) {
    for (const edge of edges) {
      if (edge.from === selectedId) connectedNodes.add(edge.to);
      if (edge.to === selectedId) connectedNodes.add(edge.from);
    }
  }

  return (
    <section className="card topo-card" aria-label="Топология контуров">
      <div className="card-header">
        <h2 className="card-title">Топология сети</h2>
        <div className="topo-legend" aria-hidden="true">
          <span>
            <i className="legend-line" style={{ background: 'color-mix(in oklab, white 42%, transparent)' }} />
            маршрут
          </span>
          <span>
            <i className="legend-line" style={{ background: 'var(--purple)' }} />
            LLM-шлюз
          </span>
          <span>
            <i className="legend-line" style={{ background: 'var(--accent)' }} />
            мониторинг
          </span>
        </div>
      </div>

      <div className="topo-wrap">
        <svg className="topo-svg" viewBox="0 0 1080 462" role="img" aria-label="Граф из 7 логических контуров">
          <text x="20" y="20" className="col-label">Вход</text>
          <text x="196" y="20" className="col-label">Шлюз</text>
          <text x="432" y="20" className="col-label">Контуры (7)</text>
          <text x="858" y="20" className="col-label">Выход (Egress)</text>

          {/* Edges */}
          <g>
            {edges.map((edge, idx) => {
              const d = buildEdgePath(edge);
              if (!d) return null;
              const isRelevant = !selectedId || edge.from === selectedId || edge.to === selectedId;
              const cls = isRelevant ? 'topo-edge topo-edge--active' : 'topo-edge topo-edge--dim';
              const strokeDasharray = edge.kind === 'monitor' ? '4 4' : undefined;
              return (
                <path
                  key={`${edge.from}-${edge.to}-${edge.kind}-${idx}`}
                  d={d}
                  className={cls}
                  stroke={EDGE_COLOR[edge.kind]}
                  strokeDasharray={strokeDasharray}
                />
              );
            })}
          </g>

          {/* Static Ingress / Router / Egress Nodes */}
          {Object.entries(STATIC_NODES).map(([id, node]) => {
            const dimmed = Boolean(selectedId) && !connectedNodes.has(id);
            return (
              <g key={id} className={dimmed ? 'topo-node--dim' : undefined}>
                <rect x={node.x} y={node.y} width={node.w} height={node.h} rx={9} className="node-box--static" />
                <text x={node.x + 12} y={node.y + 23} className="node-title">
                  {node.title}
                </text>
                <text x={node.x + 12} y={node.y + 39} className="node-role">
                  {node.role}
                </text>
              </g>
            );
          })}

          {/* 7 Interactive Contour Nodes */}
          {contours.map((contour, idx) => {
            const x = CONTOUR_X;
            const y = CONTOUR_START_Y + idx * CONTOUR_STEP;
            const isSelected = contour.id === selectedId;
            const isDim = Boolean(selectedId) && !isSelected && !connectedNodes.has(contour.id);
            const cpu = contour.metrics.cpuPct;
            const ram = contour.metrics.ramPct;
            const cpuW = cpu != null ? Math.round((Math.max(0, Math.min(100, cpu)) / 100) * 58) : 0;
            const ramW = ram != null ? Math.round((Math.max(0, Math.min(100, ram)) / 100) * 58) : 0;

            return (
              <g
                key={contour.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${contour.name}: ${contour.role}, ${statusText(contour.status)}`}
                className={`topo-node${isSelected ? ' topo-node--selected' : ''}${isDim ? ' topo-node--dim' : ''}`}
                onClick={() => onSelect(contour.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(contour.id);
                  }
                }}
              >
                <rect x={x} y={y} width={CONTOUR_W} height={CONTOUR_H} rx={9} className="node-box" />
                <circle cx={x + 14} cy={y + 17} r={3.5} fill={statusFill(contour.status)} />
                <text x={x + 24} y={y + 21} className="node-title">
                  {contour.name}
                </text>
                <text x={x + 14} y={y + 36} className="node-role">
                  {contour.isolated ? 'Изолированный' : contour.role}
                </text>

                {/* Mini CPU/RAM bars */}
                <g aria-hidden="true">
                  <rect x={x + 158} y={y + 15} width={58} height={3.5} rx={2} fill="var(--bg)" />
                  <rect x={x + 158} y={y + 15} width={cpuW} height={3.5} rx={2} fill="var(--accent)" />
                  <rect x={x + 158} y={y + 29} width={58} height={3.5} rx={2} fill="var(--bg)" />
                  <rect x={x + 158} y={y + 29} width={ramW} height={3.5} rx={2} fill="var(--blue)" />
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
