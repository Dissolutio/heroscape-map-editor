import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/ui/button'
import { cubeToPixel } from '../utils/hex-utils'
import { virtualscapeTileColors } from '../world/maphex/hexColors'
import type { BoardHexes, BoardPiece } from '../types'
import type { Report, Zone } from './report'
import { column, surfaces, type Profile, type Surface } from './movement'
import { MovementControls, RouteDetails, RouteLines } from './MovementPanel'
import { cellResult, contestSteps, type Contest } from './contested'
import { lineOfSight, sightScene, type SightResult } from './sight'

type Settings = {
  excluded: string[]
  limit: number
  selected?: string
  sight: boolean
}
const sessions = new Map<string, Settings>()
const routeColors = [
  '#fde047',
  '#67e8f9',
  '#f0abfc',
  '#fb923c',
  '#ffffff',
  '#86efac',
  '#fda4af',
  '#c4b5fd',
]
const defaults: Settings = { excluded: [], limit: 2, sight: false }
function name(space: Surface) {
  return `(${column(space)}) level ${space.level}`
}
function short(zone: Zone) {
  return zone.name.replace('Player ', 'P')
}
function describe(turn: number | undefined, limit: number) {
  return turn === undefined
    ? `not within ${limit} turns`
    : turn === 0
      ? 'start'
      : `turn ${turn}`
}

export function ContestedPanel({
  mapId,
  hexes,
  pieces,
  report,
  profile,
  adjust,
}: {
  mapId: string
  hexes: BoardHexes
  pieces: BoardPiece[]
  report: Report
  profile: Profile
  adjust: (change: Partial<Profile>) => void
}) {
  const [settings, setSettings] = useState(
    () => sessions.get(mapId) ?? defaults,
  )
  function update(change: Partial<Settings>) {
    setSettings((current) => {
      const next = { ...current, ...change }
      sessions.set(mapId, next)
      return next
    })
  }
  const [zoom, setZoom] = useState(1)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const gesture = useRef({ x: 0, y: 0, moved: false })
  const board = useMemo(
    () =>
      surfaces(
        hexes,
        report.glyphs.map((g) => g.piece),
        profile.height,
      ),
    [hexes, report.glyphs, profile.height],
  )
  const zones = useMemo(
    () => report.zones.filter((z) => !settings.excluded.includes(z.id)),
    [report.zones, settings.excluded],
  )
  const all = useMemo(
    () =>
      [...board.board.values()].sort(
        (a, b) => a.r - b.r || a.q - b.q || a.level - b.level,
      ),
    [board],
  )
  const [computed, setComputed] = useState<{
    board: typeof board
    zones: Zone[]
    profile: Profile
    limit: number
    value: Contest
  }>()
  const [working, setWorking] = useState(false)
  useEffect(() => {
    if (!zones.length) {
      setComputed(undefined)
      setWorking(false)
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const iterator = contestSteps(board, zones, profile, settings.limit)
    setComputed(undefined)
    setWorking(true)
    const run = () => {
      const start = performance.now()
      do {
        const step = iterator.next()
        if (step.done) {
          if (!cancelled) {
            setComputed({
              board,
              zones,
              profile,
              limit: settings.limit,
              value: step.value,
            })
            setWorking(false)
          }
          return
        }
      } while (performance.now() - start < 12)
      if (!cancelled) timer = setTimeout(run, 0)
    }
    timer = setTimeout(run, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [board, zones, profile, settings.limit])
  const contest =
    computed?.board === board &&
    computed.zones === zones &&
    computed.profile === profile &&
    computed.limit === settings.limit
      ? computed.value
      : undefined
  const selected = board.board.get(settings.selected ?? '')
  const selectedResult =
    contest && selected ? cellResult(contest, selected) : undefined
  const scene = useMemo(
    () => (settings.sight && selected ? sightScene(hexes, pieces) : undefined),
    [settings.sight, selected, hexes, pieces],
  )
  const [sight, setSight] = useState<{
    scene: NonNullable<typeof scene>
    source: Surface
    height: number
    values: Map<string, SightResult>
  }>()
  const [sightProgress, setSightProgress] = useState({ done: 0, total: 0 })
  useEffect(() => {
    if (!scene || !selected) return
    let cancelled = false,
      index = 0
    let timer: ReturnType<typeof setTimeout>
    const targets = all.filter((s) => s !== selected)
    const values = new Map<string, SightResult>()
    setSight(undefined)
    setSightProgress({ done: 0, total: targets.length })
    const run = () => {
      const start = performance.now()
      do {
        const target = targets[index++]
        values.set(
          target.id,
          lineOfSight(scene, selected, target, profile.height, profile.height),
        )
      } while (index < targets.length && performance.now() - start < 12)
      if (cancelled) return
      setSightProgress({ done: index, total: targets.length })
      if (index < targets.length) timer = setTimeout(run, 0)
      else setSight({ scene, source: selected, height: profile.height, values })
    }
    if (targets.length) timer = setTimeout(run, 0)
    else setSight({ scene, source: selected, height: profile.height, values })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [scene, selected, all, profile.height])
  const sightValues =
    sight &&
    sight.scene === scene &&
    sight.source === selected &&
    sight.height === profile.height
      ? sight.values
      : undefined
  const bounds = all.reduce(
    (b, s) => {
      const p = cubeToPixel(s)
      return {
        left: Math.min(b.left, p.x),
        right: Math.max(b.right, p.x),
        top: Math.min(b.top, p.y),
        bottom: Math.max(b.bottom, p.y),
      }
    },
    { left: 0, right: 0, top: 0, bottom: 0 },
  )
  const w = (bounds.right - bounds.left + 3) / zoom,
    h = (bounds.bottom - bounds.top + 3) / zoom
  const routeArrivals = selectedResult?.arrivals.filter((a) => a.route) ?? []
  const selectedRoutes = routeArrivals.flatMap((a) =>
    a.route ? [a.route] : [],
  )
  const detail = (space: Surface) => {
    if (!contest) return 'Calculation pending'
    const item = cellResult(contest, space)
    const result =
      item.winners.length === 0
        ? 'No player within the limit'
        : item.winners.length > 1
          ? `Tie · ${item.winners.map((z) => z.name).join(', ')}`
          : `${item.winners[0].name} first`
    return `${result} · ${item.arrivals.map((a) => `${a.zone.name}: ${describe(a.route?.turns, settings.limit)}`).join(' · ')}`
  }
  function toggleZone(id: string) {
    update({
      excluded: settings.excluded.includes(id)
        ? settings.excluded.filter((x) => x !== id)
        : [...settings.excluded, id],
    })
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row">
      <div className="w-full p-4 md:w-[44%] md:overflow-y-auto">
        <h2 className="text-lg font-semibold">Contested ground</h2>
        <p className="my-2 text-sm">
          Compare the earliest activation from each start zone. A figure may
          start on any marked space. Ties show equal arrival turns.
        </p>
        <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <legend className="font-semibold">Players to compare</legend>
          {report.zones.map((zone) => (
            <label key={zone.id} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={!settings.excluded.includes(zone.id)}
                onChange={() => toggleZone(zone.id)}
              />
              {zone.name}
            </label>
          ))}
        </fieldset>
        {!report.zones.length && (
          <p>Add start zones to compare arrival times.</p>
        )}
        {zones.length === 1 && (
          <p className="text-sm">
            Choose another player to compare. One player’s reach is shown.
          </p>
        )}
        {report.zones.length > 0 && !zones.length && (
          <p>Choose at least one player.</p>
        )}
        <MovementControls profile={profile} update={adjust} />
        <label className="text-sm">
          Show through{' '}
          <select
            className="rounded border border-border bg-card p-2"
            value={settings.limit}
            onChange={(e) => update({ limit: Number(e.target.value) })}
          >
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                Turn {n}
              </option>
            ))}
          </select>
        </label>
        <p role="status" className="my-3 text-sm">
          {working || (!contest && zones.length)
            ? 'Calculating arrivals…'
            : contest
              ? contest.complete
                ? 'Arrival calculations complete.'
                : 'Some starting spaces have no usable surface. Results compare supported starts only.'
              : 'Choose players to begin.'}
        </p>
        <label className="block text-sm">
          Inspect a space{' '}
          <select
            className="mt-1 w-full rounded border border-border bg-card p-2"
            value={selected?.id ?? ''}
            onChange={(e) => update({ selected: e.target.value || undefined })}
          >
            <option value="">Choose a space</option>
            {all.map((s) => (
              <option key={s.id} value={s.id}>
                {name(s)}
              </option>
            ))}
          </select>
        </label>
        {selected && (
          <div
            className="my-3 rounded border border-border p-3"
            aria-live="polite"
          >
            <h3 className="font-semibold">{name(selected)}</h3>
            <p>{detail(selected)}</p>
            {selectedResult?.arrivals.map((a) => (
              <details key={a.zone.id}>
                <summary>
                  {a.zone.name} · {describe(a.route?.turns, settings.limit)}
                </summary>
                {a.route && <RouteDetails route={a.route} profile={profile} />}
              </details>
            ))}
          </div>
        )}
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.sight}
            disabled={!selected}
            onChange={(e) => update({ sight: e.target.checked })}
          />
          Show sight from the inspected space
        </label>
        {settings.sight && selected && (
          <p className="my-2 text-xs" role="status">
            {sightValues
              ? `Sight checked for ${sightValues.size} spaces. ${[...sightValues.values()].filter((v) => v.visible).length} visible.`
              : `Checking sight · ${Math.min(sightProgress.done, sightProgress.total)} of ${sightProgress.total} spaces.`}{' '}
            Sight uses the same generic figure height and simplified obstacle
            shapes as Line of sight. It does not change arrival times or check
            attack range.
          </p>
        )}
        <details className="mt-4">
          <summary>Results by space</summary>
          {contest && (
            <ul className="max-h-64 overflow-y-auto">
              {all.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={s === selected}
                    className="w-full border-b border-border p-2 text-left text-sm hover:bg-accent"
                    onClick={() => update({ selected: s.id })}
                  >
                    {name(s)} · {detail(s)}
                    {sightValues?.has(s.id)
                      ? ` · sight ${sightValues.get(s.id)?.visible ? 'visible' : `blocked by ${sightValues.get(s.id)?.blocker?.name ?? 'terrain'}`}`
                      : ''}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>
      <div className="flex min-h-[500px] min-w-0 flex-1 flex-col gap-2 border-border border-t bg-muted/20 p-4 md:border-t-0 md:border-l">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-auto text-sm font-semibold">Arrival map</span>
          <Button
            size="sm"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(1, z / 1.5))}
          >
            −
          </Button>
          <Button
            size="sm"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(8, z * 1.5))}
          >
            +
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setZoom(1)
              setPosition({ x: 0, y: 0 })
            }}
          >
            Fit map
          </Button>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {zones.map((z) => (
            <span key={z.id} className="flex items-center gap-1">
              <i
                className="size-3 rounded"
                style={{ background: virtualscapeTileColors[z.id] }}
              />
              {short(z)} {z.name}
            </span>
          ))}
          <span>= tie</span>
          <span>— none within limit</span>
          {settings.sight && <span>V visible · B blocked</span>}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: SVG viewport with equivalent HTML selectors and results. */}
        <svg
          role="group"
          aria-label="Contested ground map"
          viewBox={`${(bounds.left + bounds.right - w) / 2 + position.x} ${(bounds.top + bounds.bottom - h) / 2 + position.y} ${w} ${h}`}
          className="min-h-80 w-full flex-1 rounded border border-border bg-muted/50 touch-none"
          onWheel={(e) =>
            setZoom((z) =>
              Math.min(8, Math.max(1, z * (e.deltaY < 0 ? 1.2 : 1 / 1.2))),
            )
          }
          onPointerDown={(e) => {
            gesture.current = { x: e.clientX, y: e.clientY, moved: false }
          }}
          onPointerMove={(e) => {
            if (!e.buttons) return
            const d = gesture.current,
              dx = e.clientX - d.x,
              dy = e.clientY - d.y
            if (!d.moved && Math.hypot(dx, dy) < 4) return
            d.moved = true
            e.currentTarget.setPointerCapture(e.pointerId)
            const scale = e.currentTarget.getScreenCTM()?.a ?? 1
            setPosition((p) => ({ x: p.x - dx / scale, y: p.y - dy / scale }))
            d.x = e.clientX
            d.y = e.clientY
          }}
        >
          {all.map((s) => {
            const p = cubeToPixel(s),
              stack = board.stacks.get(column(s)) ?? [s],
              offset = 1.4 * ((stack.indexOf(s) + 0.5) / stack.length - 0.5)
            const result = contest && cellResult(contest, s),
              winner = result?.winners
            const fill =
              !winner || winner.length === 0
                ? '#5b6672'
                : winner.length > 1
                  ? '#70458a'
                  : (virtualscapeTileColors[winner[0].id] ?? '#2563a5')
            const los = sightValues?.get(s.id)
            return (
              // biome-ignore lint/a11y/useSemanticElements: equivalent native space selector and results list.
              <g
                key={s.id}
                role="button"
                tabIndex={-1}
                aria-label={`${name(s)} · ${detail(s)}`}
                aria-pressed={s === selected}
                transform={`translate(${p.x + offset} ${p.y}) scale(${1 / stack.length})`}
                onClick={(e) => {
                  if (!e.detail || !gesture.current.moved)
                    update({ selected: s.id })
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    update({ selected: s.id })
                  }
                }}
              >
                <title>
                  {name(s)} · {detail(s)}
                  {los ? ` · sight ${los.visible ? 'visible' : 'blocked'}` : ''}
                </title>
                <path
                  d="M0 -1 .866 -.5 .866 .5 0 1 -.866 .5 -.866 -.5Z"
                  fill={fill}
                  stroke={s === selected ? '#facc15' : 'white'}
                  strokeWidth={s === selected ? '.15' : '.05'}
                />
              </g>
            )
          })}
          <RouteLines
            routes={selectedRoutes}
            board={board}
            colors={routeColors}
          />
          <g pointerEvents="none">
            {all.map((s) => {
              const p = cubeToPixel(s),
                stack = board.stacks.get(column(s)) ?? [s]
              const offset =
                1.4 * ((stack.indexOf(s) + 0.5) / stack.length - 0.5)
              const winner = contest && cellResult(contest, s).winners
              const label = !contest
                ? '…'
                : !winner || winner.length === 0
                  ? '—'
                  : winner.length > 1
                    ? '='
                    : short(winner[0])
              const los = sightValues?.get(s.id)
              return (
                <g
                  key={s.id}
                  transform={`translate(${p.x + offset} ${p.y}) scale(${1 / stack.length})`}
                >
                  <text
                    textAnchor="middle"
                    y=".15"
                    fontWeight="bold"
                    fill="white"
                    stroke="#111"
                    strokeWidth=".12"
                    paintOrder="stroke"
                    fontSize=".62"
                  >
                    {label}
                  </text>
                  {los && (
                    <text
                      textAnchor="middle"
                      y=".75"
                      fill="white"
                      stroke="#111"
                      strokeWidth=".10"
                      paintOrder="stroke"
                      fontSize=".45"
                    >
                      {los.visible ? 'V' : 'B'}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        </svg>
        <p className="text-sm">
          {selected
            ? `${name(selected)} · ${detail(selected)}`
            : 'Select a space to compare arrivals and see routes.'}
        </p>
        {routeArrivals.length > 0 && (
          <div className="flex flex-wrap gap-3 text-xs">
            <span>Routes</span>
            {routeArrivals.map((a, i) => (
              <span key={a.zone.id} className="flex items-center gap-1">
                <i
                  className="h-1 w-5 border border-black"
                  style={{ background: routeColors[i % routeColors.length] }}
                />
                {a.zone.name} route
              </span>
            ))}
          </div>
        )}
        <p className="text-xs">
          Labels identify the earliest player. The routes are alternatives for
          one figure per player. Initiative, opposing figures, attack range and
          engagement are not modeled.
        </p>
      </div>
    </div>
  )
}
