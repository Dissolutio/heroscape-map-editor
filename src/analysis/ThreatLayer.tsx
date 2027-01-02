import { cubeToPixel } from '../utils/hex-utils'
import { sightKey } from './threatSight'
import type { ThreatView } from './ThreatPanel'
import { Button } from '../components/ui/button'

const colors = {
  fire: '#126aa6',
  direct: '#b93348',
  splash: '#b95b00',
  start: '#12654f',
}
const hex = 'M0 -.96 .83 -.48 .83 .48 0 .96 -.83 .48 -.83 -.48Z'

const modes = {
  target: 'Pick target',
  fire: 'Pick firing hex',
  start: 'Pick start',
}
export type PickMode = keyof typeof modes
type Controls = {
  view: ThreatView
  mode: PickMode
  setMode: (mode: PickMode) => void
}
export function ThreatLegend({ view, mode, setMode }: Controls) {
  const { result: t, update, settings, sight } = view
  const firing = t.target && t.coverage.get(t.target)?.[0]
  const direct =
    firing && t.target
      ? sight?.results?.get(sightKey(firing, t.target))
      : undefined
  const pair =
    direct?.kind === 'visible'
      ? direct
      : firing &&
          t.paired &&
          t.target === settings.targetHead &&
          settings.targetTail
        ? sight?.results?.get(sightKey(firing, settings.targetTail))
        : undefined
  const hits = t.target ? t.blastCounts.get(t.target) : undefined
  return (
    <div className="flex flex-col gap-1 text-xs">
      <div className="flex flex-wrap gap-2">
        {Object.entries(colors).map(([k, color]) =>
          k === 'splash' && !t.splash ? null : (
            <span key={k} className="flex items-center gap-1">
              <i className="size-3 rounded-sm" style={{ background: color }} />
              {k === 'start'
                ? 'S · Start'
                : k === 'fire'
                  ? 'Firing'
                  : k === 'direct'
                    ? 'Target'
                    : 'Splash'}
            </span>
          ),
        )}
        {t.splash && <span>D · Defender</span>}
      </div>
      <div className="flex flex-wrap gap-1">
        {(Object.keys(modes) as PickMode[]).map((k) => (
          <Button
            key={k}
            size="sm"
            variant={mode === k ? 'secondary' : 'plain-outline'}
            aria-pressed={mode === k}
            onClick={() => setMode(k)}
          >
            {modes[k]}
          </Button>
        ))}
        <Button
          size="sm"
          onClick={() => {
            setMode('target')
            update({ target: undefined, firing: undefined, start: undefined })
          }}
        >
          Clear
        </Button>
      </div>
      <p aria-live="polite">
        {mode === 'start'
          ? 'Select a green starting hex. Clear restores the whole zone.'
          : mode === 'fire'
            ? 'Select a firing position to see its coverage.'
            : t.target
              ? `Target ${t.target} · ${t.positions.size} firing positions · ${t.origins.size} starts${hits ? ` · ${hits} hit` : ''}. ${pair?.kind === 'visible' ? `Clear ray from level ${pair.source?.level} to level ${pair.target?.level}.` : settings.sight ? 'Sight check is in progress.' : 'Line shows one possible shot.'}`
              : t.firing
                ? `Firing from ${t.firing} · ${t.coverage.size} targets`
                : 'Choose a target to trace possible shots or a firing hex to isolate its coverage.'}
      </p>
    </div>
  )
}

export function ThreatLayer({
  view,
  mode,
  dragged,
}: Omit<Controls, 'setMode'> & { dragged: () => boolean }) {
  const { result: t, settings, update } = view
  const shot = t.target && t.coverage.get(t.target)?.[0]
  const from = shot && t.spaces.get(shot)
  const to = t.target && t.spaces.get(t.target)
  const direct =
    shot && t.target
      ? view.sight?.results?.get(sightKey(shot, t.target))
      : undefined
  const witness =
    direct?.kind === 'visible'
      ? direct
      : shot &&
          t.paired &&
          t.target === settings.targetHead &&
          settings.targetTail
        ? view.sight?.results?.get(sightKey(shot, settings.targetTail))
        : undefined
  const line =
    witness?.kind === 'visible' && witness.result
      ? { from: witness.result.ray.from, to: witness.result.ray.to }
      : settings.sight
        ? null
        : from && to
          ? { from: cubeToPixel(from), to: cubeToPixel(to) }
          : null
  const victims = t.target ? t.blasts.get(t.target) : undefined
  return (
    <>
      {[...t.spaces].map(([id, coords]) => {
        const { x, y } = cubeToPixel(coords)
        const origin = mode === 'start' ? t.starts.has(id) : t.origins.has(id)
        const firing =
          mode === 'fire' ? t.landings.has(id) : t.positions.has(id)
        const direct = t.target ? t.target === id : t.coverage.has(id)
        const splash = victims ? victims.includes(id) : t.exposed.has(id)
        const enabled =
          mode === 'start'
            ? origin
            : mode === 'fire'
              ? firing
              : t.coverage.has(id)
        let category: keyof typeof colors | undefined
        if (firing) category = 'fire'
        if (origin) category = 'start'
        if (splash) category = 'splash'
        if (direct && (mode === 'target' || (!firing && !origin)))
          category = 'direct'
        if (!category && !enabled && !t.defenders.has(id)) return null
        const count =
          t.blastCounts.get(id) ??
          (settings.density ? t.coverage.get(id)?.length : undefined)
        let label: string | number = t.defenders.has(id) ? 'D' : ''
        if (firing) label = '•'
        if (origin) label = 'S'
        if (splash) label = '+'
        if (direct && count && category === 'direct') label = count
        const title =
          { start: 'Start at ', target: 'Target ', fire: 'Fire from ' }[mode] +
          id
        const pick = () => {
          if (!enabled) return
          if (mode === 'target') update({ target: id })
          if (mode === 'start')
            update({ start: id, firing: undefined, target: undefined })
          if (mode === 'fire')
            update({
              firing: id,
              target:
                t.target && t.coverage.get(t.target)?.includes(id)
                  ? t.target
                  : undefined,
            })
        }
        return (
          // biome-ignore lint/a11y/useSemanticElements: Interactive SVG hexes need SVG geometry.
          <g
            key={id}
            role="button"
            aria-disabled={!enabled}
            tabIndex={enabled ? 0 : undefined}
            aria-label={enabled ? title : `Hex ${id}`}
            className={enabled ? 'cursor-pointer hover:brightness-125' : ''}
            transform={`translate(${x} ${y})`}
            onClick={(e) => {
              if (!e.detail || !dragged()) pick()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                pick()
              }
            }}
          >
            <title>
              {id}
              {t.coverage.has(id)
                ? ` · ${t.coverage.get(id)?.length} firing positions`
                : ''}
            </title>
            <path
              opacity={!category && enabled ? 0.28 : 1}
              d={hex}
              fill={
                category
                  ? colors[category]
                  : enabled
                    ? colors.direct
                    : 'transparent'
              }
              stroke={
                t.firing === id || t.target === id
                  ? '#ffe170'
                  : mode !== 'target' && enabled
                    ? '#113864'
                    : 'white'
              }
              strokeWidth={t.firing === id || t.target === id ? '.16' : '.05'}
            />
            {firing && category !== 'fire' && (
              <circle r=".7" fill="none" stroke="#82d9ff" strokeWidth=".12" />
            )}
            {origin && category !== 'start' && (
              <circle r=".57" fill="none" stroke="#80ffd2" strokeWidth=".08" />
            )}
            <text
              textAnchor="middle"
              y=".23"
              fill={category ? 'white' : '#152636'}
              fontSize={String(label).length > 2 ? '.47' : '.66'}
              fontWeight="bold"
            >
              {label}
            </text>
          </g>
        )
      })}
      {line && (
        <line
          pointerEvents="none"
          x1={line.from.x}
          y1={line.from.y}
          x2={line.to.x}
          y2={line.to.y}
          stroke="#ffe170"
          strokeWidth=".11"
          strokeDasharray=".28 .14"
        />
      )}
    </>
  )
}
