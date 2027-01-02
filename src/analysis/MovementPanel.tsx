import { Button } from '../components/ui/button'
import { cubeToPixel } from '../utils/hex-utils'
import {
  itinerary,
  horizontal,
  column,
  type Board,
  type Surface,
  type Profile,
  type Route,
} from './movement'

export type MovementView = {
  board: Board
  origin?: Surface
  destination?: Surface
  paths?: Map<Surface, Route>
  limit: number
  pick: (id: string) => void
}

export function MovementControls({
  profile,
  update,
}: {
  profile: Profile
  update: (change: Partial<Profile>) => void
}) {
  return (
    <div className="my-3 grid gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">
          Movement
          <select
            className="rounded border border-border bg-card p-2"
            value={profile.flying ? 'Flying' : 'Walking'}
            onChange={(e) => update({ flying: e.target.value === 'Flying' })}
          >
            <option>Walking</option>
            <option>Flying</option>
          </select>
        </label>
        {(['move', 'height'] as const).map((k) => (
          <label key={k} className="grid gap-1">
            {k === 'move' ? 'Move' : 'Height'}
            <input
              className="w-16 rounded border border-border bg-card p-2"
              type="number"
              min={1}
              max={30}
              value={profile[k]}
              onChange={(e) =>
                update({
                  [k]: Math.min(
                    30,
                    Math.max(1, Math.floor(Number(e.target.value))),
                  ),
                })
              }
            />
          </label>
        ))}
      </div>
      <p className="text-muted-foreground">
        {profile.flying
          ? 'Flight counts horizontal distance to landing spaces, crossing gaps and obstacles. No road bonus.'
          : 'Walking costs 1 per hex plus levels climbed. Climbs must be below Height. Water, molten lava and power glyphs end a move. An all-road or wall-walk turn gets +3.'}
      </p>
      <details className="text-muted-foreground">
        <summary className="cursor-pointer">Movement assumptions</summary>
        Single-space figures with vertical clearance. Power glyphs force a
        walking stop. Treasure glyphs do not. Water includes Wellspring. Molten
        lava stops movement and may destroy the figure. Routes beyond it assume
        survival. No edge barriers, ladders, engagement, falling damage or
        special terrain effects. Flight assumes open access to each landing.
      </details>
    </div>
  )
}

export function RouteDetails({
  route,
  profile,
}: {
  route: Route
  profile: Profile
}) {
  return (
    <div className="my-2 text-sm">
      <b>
        {route.points} {route.points === 1 ? 'point' : 'points'} · {route.turns}{' '}
        {route.turns === 1 ? 'activation' : 'activations'}
      </b>
      <ol>
        {itinerary(route).map((leg, index) => {
          const last = leg.steps[leg.steps.length - 1].space
          return (
            <li key={last.id} className="border-border border-b py-2">
              <b>Turn {index + 1}</b> · {leg.cost}{' '}
              {leg.cost === 1 ? 'point' : 'points'}{' '}
              {leg.cost > profile.move ? ' · Road bonus' : ''}
              {!profile.flying && last.stop ? ` · ${last.stop} stop` : ''}
              <div className="text-muted-foreground text-xs">
                {leg.steps
                  .map(
                    (s) => `(${column(s.space)}) L${s.space.level} +${s.cost}`,
                  )
                  .join(' → ')}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function MovementPanel({
  view,
  profile,
  reset,
  setLimit,
}: {
  view: MovementView
  profile: Profile
  reset: () => void
  setLimit: (value: number) => void
}) {
  const { origin, destination, paths, limit } = view
  const route = destination && paths?.get(destination)
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label>
          Show through{' '}
          <select
            className="rounded border border-border bg-card p-2"
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
          >
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                Turn {n}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={reset}>Pick new start</Button>
      </div>
      <p className="my-3">
        {origin
          ? `From (${column(origin)}) level ${origin.level}. Select any destination to inspect its route.`
          : 'Select a starting space on the map. Split markers represent separate levels, highest first.'}
      </p>
      {paths && (
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3].slice(0, limit).map((turn) => (
            <span
              key={turn}
              className="rounded px-2 py-1 text-white"
              style={{ background: colors[turn] }}
            >
              Turn {turn} ·{' '}
              {[...paths.values()].filter((r) => r.turns === turn).length}
            </span>
          ))}
        </div>
      )}
      {origin && destination && (
        <div className="mt-3">
          <h3 className="font-semibold">
            To ({column(destination)}) level {destination.level}
          </h3>
          {horizontal(origin, destination)} hexes · Elevation change{' '}
          {destination.level - origin.level}
          {route ? (
            <RouteDetails route={route} profile={profile} />
          ) : (
            <p>Unreachable with this profile.</p>
          )}
        </div>
      )}
      {!view.board.board.size && <p>No surfaces with enough clearance.</p>}
    </>
  )
}

const colors = ['#155343', '#146790', '#5a4992', '#934669']
function mapPoint(space: Surface, board?: Board) {
  const point = cubeToPixel(space)
  const stack = board?.stacks.get(column(space))
  if (stack && stack.length > 1)
    point.x += 1.64 * ((stack.indexOf(space) + 0.5) / stack.length - 0.5)
  return point
}
export function RouteLines({
  routes,
  board,
  colors,
}: {
  routes: Route[]
  board?: Board
  colors?: string[]
}) {
  return (
    <g pointerEvents="none">
      {routes.map((route, i) => {
        const legs = itinerary(route)
        let first = route
        while (first.previous) first = first.previous
        let from = first.space
        return legs.map((leg, n) => {
          const coords = [from, ...leg.steps.map((step) => step.space)]
          from = coords[coords.length - 1]
          const points = coords
            .map((space) => {
              const { x, y } = mapPoint(space, board)
              return `${x},${y}`
            })
            .join(' ')
          return (
            <g key={`${from.id}-${i}`} fill="none" strokeLinejoin="round">
              <polyline points={points} stroke="#1e293b" strokeWidth=".21" />
              <polyline
                points={points}
                stroke={
                  colors?.[i % colors.length] ?? (i % 2 ? '#67e8f9' : '#fde047')
                }
                strokeWidth=".12"
                strokeDasharray={n % 2 ? '.22 .08' : undefined}
              />
            </g>
          )
        })
      })}
    </g>
  )
}

export function MovementLayer({
  view,
  dragged,
}: {
  view: MovementView
  dragged: () => boolean
}) {
  const { board, paths, origin, destination, limit } = view
  const route = destination && paths?.get(destination)
  return (
    <>
      {route && <RouteLines routes={[route]} board={board} />}
      {[...board.stacks.values()].map((stack) =>
        stack.map((space) => {
          const { x, y } = mapPoint(space, board)
          const path = paths?.get(space)
          const turn = path?.turns
          const label =
            space === origin
              ? 'S'
              : turn !== undefined && (turn <= limit || space === destination)
                ? turn
                : !path && origin
                  ? '×'
                  : stack.length > 1
                    ? `L${space.level}`
                    : ''
          const title = `Space ${column(space)} level ${space.level}`
          return (
            // biome-ignore lint/a11y/useSemanticElements: Interactive SVG surface.
            <g
              key={space.id}
              role="button"
              tabIndex={0}
              aria-label={title}
              aria-pressed={space === origin || space === destination}
              className="movement-space cursor-pointer hover:brightness-125"
              transform={`translate(${x} ${y}) scale(${1 / stack.length})`}
              onClick={(e) => {
                if (!e.detail || !dragged()) view.pick(space.id)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  view.pick(space.id)
                }
              }}
            >
              <title>{title}</title>
              <circle r=".85" fill="transparent" />
              <circle
                r=".56"
                stroke={space === destination ? '#facc15' : 'white'}
                strokeWidth={space === destination ? '.16' : '.045'}
                fill={
                  turn !== undefined && (turn <= limit || space === destination)
                    ? (colors[turn] ?? '#374151')
                    : '#374151'
                }
                fillOpacity={label ? 1 : 0.12}
              />
              <text
                fontSize=".64"
                fontWeight="bold"
                fill="white"
                y=".22"
                textAnchor="middle"
              >
                {label}
              </text>
            </g>
          )
        }),
      )}
    </>
  )
}
