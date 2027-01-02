import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/ui/button'
import { cubeToPixel } from '../utils/hex-utils'
import { column, surfaces, type Surface } from './movement'
import { lineOfSight, sightScene } from './sight'
import type { BoardHexes, BoardPiece } from '../types'

type Settings = {
  source?: string
  target?: string
  sourceHeight: number
  targetHeight: number
  showAll: boolean
}
const sightSessions = new Map<string, Settings>()
const initial: Settings = { sourceHeight: 5, targetHeight: 5, showAll: false }
function name(s: Surface) {
  return `(${column(s)}) level ${s.level}`
}
function fits(s: Surface, height: number) {
  return s.ceiling - s.level >= height
}
export function SightPanel({
  hexes,
  pieces,
  mapId,
}: {
  hexes: BoardHexes
  pieces: BoardPiece[]
  mapId: string
}) {
  const [settings, setSettings] = useState(
    () => sightSessions.get(mapId) ?? initial,
  )
  const [pick, setPick] = useState<'source' | 'target'>('source')
  const [zoom, setZoom] = useState(1)
  const gesture = useRef({ x: 0, y: 0, moved: false })
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const board = useMemo(() => surfaces(hexes, [], 1), [hexes])
  const scene = useMemo(() => sightScene(hexes, pieces), [hexes, pieces])
  const all = useMemo(
    () =>
      [...board.board.values()].sort(
        (a, b) => a.r - b.r || a.q - b.q || a.level - b.level,
      ),
    [board],
  )
  const source = board.board.get(settings.source ?? '')
  const target = board.board.get(settings.target ?? '')
  const validSource =
    source && fits(source, settings.sourceHeight) ? source : undefined
  const validTarget =
    target && fits(target, settings.targetHeight) ? target : undefined
  const single = useMemo(
    () =>
      validSource && validTarget && validSource !== validTarget
        ? lineOfSight(
            scene,
            validSource,
            validTarget,
            settings.sourceHeight,
            settings.targetHeight,
          )
        : undefined,
    [
      scene,
      validSource,
      validTarget,
      settings.sourceHeight,
      settings.targetHeight,
    ],
  )
  const [coverage, setCoverage] =
    useState<Map<string, ReturnType<typeof lineOfSight>>>()
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  useEffect(() => {
    if (!settings.showAll || !validSource) {
      setCoverage(undefined)
      setProgress({ done: 0, total: 0 })
      return
    }
    const targets = all.filter(
      (t) => t !== validSource && fits(t, settings.targetHeight),
    )
    let next = 0
    let timer: ReturnType<typeof setTimeout>
    let cancelled = false
    const results = new Map<string, ReturnType<typeof lineOfSight>>()
    setCoverage(new Map())
    setProgress({ done: 0, total: targets.length })
    const run = () => {
      const started = performance.now()
      do {
        const t = targets[next++]
        results.set(
          t.id,
          lineOfSight(
            scene,
            validSource,
            t,
            settings.sourceHeight,
            settings.targetHeight,
          ),
        )
      } while (next < targets.length && performance.now() - started < 12)
      if (cancelled) return
      setCoverage(new Map(results))
      setProgress({ done: next, total: targets.length })
      if (next < targets.length) timer = setTimeout(run, 0)
    }
    if (targets.length) timer = setTimeout(run, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    settings.showAll,
    validSource,
    all,
    scene,
    settings.sourceHeight,
    settings.targetHeight,
  ])
  const points = all.map((s) => cubeToPixel(s))
  const minX = Math.min(...points.map((p) => p.x), 0) - 1.5,
    maxX = Math.max(...points.map((p) => p.x), 0) + 1.5
  const minY = Math.min(...points.map((p) => p.y), 0) - 1.5,
    maxY = Math.max(...points.map((p) => p.y), 0) + 1.5
  const w = (maxX - minX) / zoom,
    h = (maxY - minY) / zoom
  function update(change: Partial<Settings>) {
    setSettings((current) => {
      const next = { ...current, ...change }
      sightSessions.set(mapId, next)
      return next
    })
  }
  function select(s: Surface) {
    if (pick === 'source') {
      update({ source: s.id })
      setPick('target')
    } else update({ target: s.id })
  }
  const resultText = single
    ? (single.visible ? 'Visible' : 'Blocked') +
      ' · geometric estimate' +
      (single.blocker
        ? ` · ${single.blocker.name} blocks the most sampled rays`
        : '')
    : undefined
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row">
      <div className="w-full p-4 md:w-[42%] md:overflow-y-auto">
        <h2 className="text-lg font-semibold">Line of sight</h2>
        <p className="my-2 text-sm">
          Choose two spaces and figure heights. The result uses a fixed eye
          point and a generic target shape.
        </p>
        <div className="grid gap-2">
          {(['source', 'target'] as const).map((which) => (
            <label key={which} className="grid gap-1 text-sm">
              {which === 'source' ? 'Observer' : 'Target'}
              <select
                className="rounded border border-border bg-card p-2"
                value={settings[which] ?? ''}
                onChange={(e) =>
                  update({ [which]: e.target.value || undefined })
                }
              >
                <option value="">Choose a space</option>
                {all
                  .filter((s) =>
                    fits(
                      s,
                      which === 'source'
                        ? settings.sourceHeight
                        : settings.targetHeight,
                    ),
                  )
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {name(s)}
                    </option>
                  ))}
              </select>
            </label>
          ))}
          <div className="flex gap-3">
            {(['sourceHeight', 'targetHeight'] as const).map((which) => (
              <label className="grid gap-1 text-sm" key={which}>
                {which === 'sourceHeight' ? 'Observer height' : 'Target height'}
                <input
                  className="w-20 rounded border border-border bg-card p-2"
                  type="number"
                  min="1"
                  max="30"
                  value={settings[which]}
                  onChange={(e) =>
                    update({
                      [which]: Math.max(
                        1,
                        Math.min(30, Math.floor(Number(e.target.value) || 1)),
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.showAll}
              onChange={(e) => update({ showAll: e.target.checked })}
              disabled={!validSource}
            />
            Check every target space
          </label>
        </div>
        <div
          className="my-4 rounded-lg border border-border p-3"
          role="status"
          aria-live="polite"
        >
          {single ? (
            <>
              <strong>{resultText}</strong>
              <p className="mt-1 text-sm">
                Observer {name(validSource as Surface)}, height{' '}
                {settings.sourceHeight}. Target {name(validTarget as Surface)},
                height {settings.targetHeight}. {single.tested} target points
                tested.
              </p>
            </>
          ) : (
            <p>
              {(source && !validSource) || (target && !validTarget)
                ? 'A selected space does not have enough clearance for the chosen height. Choose another space.'
                : source && source === target
                  ? 'Choose two different spaces.'
                  : 'Choose an observer and a target to check sight.'}
            </p>
          )}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer">How sight is estimated</summary>
          <p className="mt-2">
            The observer looks from the center of its space, half a level below
            its height. The target is a generic upright shape sampled at fixed
            points. Any clear ray counts as visible. Solid terrain blocks as
            full hex prisms. Walls and other obstacles use simplified placement
            footprints, not their actual model shapes. Figure silhouettes, other
            figures, and official hit zones are not modeled. Range is not
            checked. Sight may pass over gaps. Results are deterministic
            estimates.
          </p>
        </details>
        {coverage && (
          <div className="mt-4">
            <h3 className="font-semibold">Results by space</h3>
            <p
              aria-live={progress.done === progress.total ? 'polite' : 'off'}
              className="text-sm"
            >
              {progress.done < progress.total
                ? `Checking ${progress.done} of ${progress.total} spaces. `
                : ''}
              {[...coverage.values()].filter((r) => r.visible).length} visible,{' '}
              {[...coverage.values()].filter((r) => !r.visible).length} blocked.
            </p>
            <p className="text-sm">
              Choose a result to inspect the ray and blocker.
            </p>
            <ul className="max-h-64 overflow-y-auto">
              {all
                .filter((s) => coverage.has(s.id))
                .map((s) => {
                  const result = coverage.get(s.id)
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        className="w-full border-b border-border px-2 py-2 text-left text-sm hover:bg-accent"
                        onClick={() => update({ target: s.id })}
                        aria-pressed={settings.target === s.id}
                      >
                        {name(s)} ·{' '}
                        {result?.visible
                          ? 'Visible'
                          : `Blocked by ${result?.blocker?.name ?? 'terrain'}`}
                      </button>
                    </li>
                  )
                })}
            </ul>
          </div>
        )}
      </div>
      <div className="flex min-h-[480px] flex-1 flex-col gap-2 border-border border-t bg-muted/20 p-4 md:border-t-0 md:border-l">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto font-semibold text-sm">Map preview</span>
          <Button
            size="sm"
            variant={pick === 'source' ? 'secondary' : 'plain-outline'}
            onClick={() => setPick('source')}
          >
            Pick observer
          </Button>
          <Button
            size="sm"
            variant={pick === 'target' ? 'secondary' : 'plain-outline'}
            onClick={() => setPick('target')}
          >
            Pick target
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
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(1, z / 1.5))}
          >
            −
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
        <p className="text-xs">
          Green O marks the observer. Gold T marks the target. The dashed ray
          stops at a blocker. Outlines mark approximate obstacles. Split markers
          are different levels. Use the space selectors for keyboard or
          screen-reader navigation.
        </p>
        {/* biome-ignore lint/a11y/useSemanticElements: An SVG viewport cannot be a fieldset. */}
        <svg
          role="group"
          aria-label="Line of sight map"
          viewBox={`${(minX + maxX - w) / 2 + position.x} ${(minY + maxY - h) / 2 + position.y} ${w} ${h}`}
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
            const drag = gesture.current
            const dx = e.clientX - drag.x,
              dy = e.clientY - drag.y
            if (!drag.moved && Math.hypot(dx, dy) < 4) return
            drag.moved = true
            e.currentTarget.setPointerCapture(e.pointerId)
            const scale = e.currentTarget.getScreenCTM()?.a ?? 1
            setPosition((p) => ({ x: p.x - dx / scale, y: p.y - dy / scale }))
            drag.x = e.clientX
            drag.y = e.clientY
          }}
        >
          {all.map((s) => {
            const { x, y } = cubeToPixel(s),
              stack = board.stacks.get(column(s)) ?? [s]
            const dx = 1.4 * ((stack.indexOf(s) + 0.5) / stack.length - 0.5),
              scale = 1 / stack.length
            const state = coverage?.get(s.id)
            const selected = s === source ? 'O' : s === target ? 'T' : s.level
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG markers also have equivalent HTML space selectors.
              <g
                role="button"
                tabIndex={-1}
                aria-label={name(s)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    select(s)
                  }
                }}
                key={s.id}
                transform={`translate(${x + dx} ${y}) scale(${scale})`}
                onClick={(e) => {
                  if (!e.detail || !gesture.current.moved) select(s)
                }}
                className="cursor-pointer"
              >
                <title>
                  {name(s)}
                  {state ? (state.visible ? ' · Visible' : ' · Blocked') : ''}
                </title>
                <path
                  d="M0 -1 .866 -.5 .866 .5 0 1 -.866 .5 -.866 -.5Z"
                  stroke="white"
                  strokeWidth=".06"
                  fill={
                    s === source
                      ? '#12654f'
                      : s === target
                        ? '#9a5b00'
                        : state
                          ? state.visible
                            ? '#287d70'
                            : '#983b46'
                          : '#a7b88a'
                  }
                />
                <text
                  textAnchor="middle"
                  y=".22"
                  fontWeight="bold"
                  fill="white"
                  fontSize=".65"
                >
                  {selected}
                </text>
              </g>
            )
          })}
          {scene
            .filter((b) => b.approximate)
            .map((b, index) => (
              <polygon
                key={index}
                points={b.shape.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="#4b4540"
                fillOpacity=".05"
                stroke="#403930"
                strokeWidth=".08"
                pointerEvents="none"
              >
                <title>{b.name} · approximate obstacle</title>
              </polygon>
            ))}
          {single && (
            <line
              x1={single.ray.from.x}
              y1={single.ray.from.y}
              x2={single.ray.to.x}
              y2={single.ray.to.y}
              stroke={single.visible ? '#12654f' : '#a52b3b'}
              strokeWidth=".12"
              strokeDasharray=".22 .12"
              pointerEvents="none"
            />
          )}
        </svg>
        <p className="text-sm">
          {resultText ??
            (pick === 'source' ? 'Select the observer.' : 'Select a target.')}
        </p>
      </div>
    </div>
  )
}
