import { useMemo, useState } from 'react'
import { cubeToPixel } from '../utils/hex-utils'
import type { Board, Profile, Surface } from './movement'
import {
  baseKey,
  doubleRoutes,
  startingBases,
  type Base,
} from './doubleMovement'
import { Button } from '../components/ui/button'

export function DoublePanel({
  board,
  profile,
  update,
}: {
  board: Board
  profile: Profile
  update: (change: Partial<Profile>) => void
}) {
  const [head, setHead] = useState('')
  const [tail, setTail] = useState('')
  const [destination, setDestination] = useState('')
  const [limit, setLimit] = useState(1)
  const starts = useMemo(
    () => startingBases(board, new Set(board.board.keys()), profile.height),
    [board, profile.height],
  )
  const base = starts.find((b) => b.head.id === head && b.tail.id === tail)
  const paths = useMemo(
    () => (base ? doubleRoutes(board, base, profile, limit) : undefined),
    [board, base, profile, limit],
  )
  const route = paths?.get(destination)
  const choices = starts.filter((b) => b.head.id === head)
  const bases = paths
    ? [...paths.values()].sort((a, b) => a.turns - b.turns || a.cost - b.cost)
    : []
  const bounds = [...board.board.values()].map(cubeToPixel)
  const minX = Math.min(...bounds.map((p) => p.x), 0) - 2,
    maxX = Math.max(...bounds.map((p) => p.x), 0) + 2
  const minY = Math.min(...bounds.map((p) => p.y), 0) - 2,
    maxY = Math.max(...bounds.map((p) => p.y), 0) + 2
  const describe = (s: Surface) => `(${s.q},${s.r}) level ${s.level}`
  return (
    <section className="p-4 overflow-y-auto">
      <h2 className="font-semibold text-lg">Double-space movement</h2>
      <p className="my-2 text-sm">
        Choose both halves of the starting base. The figure may flip for free.
        Pick a destination orientation to see the route. Results cover up to
        three activations.
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <label>
          Movement{' '}
          <select
            className="rounded border p-2 bg-card"
            value={profile.flying ? 'flying' : 'walking'}
            onChange={(e) => {
              update({ flying: e.target.value === 'flying' })
              setDestination('')
            }}
          >
            <option value="walking">Walking</option>
            <option value="flying">Flying</option>
          </select>
        </label>
        {(['move', 'height'] as const).map((k) => (
          <label key={k}>
            {k === 'move' ? 'Move' : 'Height'}{' '}
            <input
              className="w-16 rounded border p-2 bg-card"
              type="number"
              min="1"
              max="30"
              value={profile[k]}
              onChange={(e) => {
                update({
                  [k]: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                })
                setDestination('')
              }}
            />
          </label>
        ))}
        <label>
          Leading start{' '}
          <select
            className="rounded border p-2 bg-card"
            value={head}
            onChange={(e) => {
              setHead(e.target.value)
              setTail('')
              setDestination('')
            }}
          >
            <option value="">Choose a space</option>
            {[...new Map(starts.map((b) => [b.head.id, b.head])).values()].map(
              (s) => (
                <option key={s.id} value={s.id}>
                  {describe(s)}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          Trailing start{' '}
          <select
            className="rounded border p-2 bg-card"
            value={tail}
            onChange={(e) => {
              setTail(e.target.value)
              setDestination('')
            }}
          >
            <option value="">Choose a space</option>
            {choices.map(({ tail }) => (
              <option key={tail.id} value={tail.id}>
                {describe(tail)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="my-2 text-xs text-muted-foreground">
        Landings need two adjacent spaces at the same level with clearance for
        the figure. Flying uses a geometric estimate across gaps and assumes
        access from above. Edge barriers, figures and damage are not modeled.
        Water requires both halves before a forced stop. Molten lava assumes
        survival.
      </p>
      <label className="text-sm">
        Show through{' '}
        <select
          className="rounded border p-2 bg-card"
          value={limit}
          onChange={(e) => {
            setLimit(Number(e.target.value))
            setDestination('')
          }}
        >
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              Turn {n}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Destination orientation{' '}
        <select
          className="rounded border p-2 bg-card max-w-full"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value="">Choose a destination</option>
          {bases.map((r) => (
            <option key={baseKey(r.base)} value={baseKey(r.base)}>
              {describe(r.base.head)} / {describe(r.base.tail)} · turn {r.turns}
            </option>
          ))}
        </select>
      </label>
      {base && (
        <p className="my-2 text-sm">
          {bases.length} reachable orientations through turn {limit}.
        </p>
      )}
      <svg
        role="img"
        aria-label="Double-space movement map"
        viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
        className="w-full max-h-96 rounded border border-border bg-muted/50"
      >
        {[...board.board.values()].map((s) => {
          const { x, y } = cubeToPixel(s)
          const selected =
            route && (route.base.head === s || route.base.tail === s)
          const initial = base && (base.head === s || base.tail === s)
          return (
            <g key={s.id} transform={`translate(${x} ${y})`}>
              <path
                d="M0 -1 .866 -.5 .866 .5 0 1 -.866 .5 -.866 -.5Z"
                fill={selected ? '#9d2754' : initial ? '#12654f' : '#aebc8e'}
                stroke="white"
                strokeWidth=".05"
              />
              <title>{describe(s)}</title>
            </g>
          )
        })}
      </svg>
      {route && (
        <div className="my-3">
          <b>
            {route.turns} {route.turns === 1 ? 'activation' : 'activations'} ·{' '}
            {route.cost} movement points
          </b>
          <ol>
            {routeHistory(route).map((r, i) => (
              <li key={i}>
                Turn {i + 1} ·{' '}
                {r.steps
                  .map((b) => `${describe(b.head)} / ${describe(b.tail)}`)
                  .join(' → ')}
              </li>
            ))}
          </ol>
        </div>
      )}
      <Button
        onClick={() => {
          setHead('')
          setTail('')
          setDestination('')
        }}
      >
        Clear
      </Button>
    </section>
  )
}
function routeHistory(route: import('./doubleMovement').DoubleRoute) {
  const result: import('./doubleMovement').DoubleRoute[] = []
  for (
    let r: import('./doubleMovement').DoubleRoute | undefined = route;
    r?.previous;
    r = r.previous
  )
    result.push(r)
  return result.reverse()
}
