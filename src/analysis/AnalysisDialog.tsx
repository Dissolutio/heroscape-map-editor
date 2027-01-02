import { useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
} from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import { useMediaQuery } from '../hooks/useMediaQuery'
import useBoundStore from '../store/store'
import { virtualscapeTileColors } from '../world/maphex/hexColors'
import { AnalysisMap } from './AnalysisMap'
import { analyze, distance, glyphRows, type Zone, type Report } from './report'
import { ThreatPanel, type ThreatView } from './ThreatPanel'
import { threat, type Profile, type ThreatSettings } from './threat'
import {
  glyphRoutes,
  planner,
  standard,
  surfaces,
  type Profile as MovementProfile,
  type Metric,
  type Race,
  type Route,
} from './movement'
import {
  MovementControls,
  MovementPanel,
  RouteDetails,
  type MovementView,
} from './MovementPanel'
import { DoublePanel } from './DoublePanel'
import { SightPanel } from './SightPanel'
import { ContestedPanel } from './ContestedPanel'
import { sightScene } from './sight'
import { sightKey } from './threatSight'
import { useThreatSight } from './useThreatSight'
import './analysis.css'

const sections = [
  'Overview',
  'Glyph access',
  'Start zones',
  'Movement',
  'Contested ground',
  'Double-space movement',
  'Line of sight',
  'Ranged threat',
  'Zelrig',
] as const
type Section = (typeof sections)[number]
type Settings = {
  section: Section
  hidden: string[]
  movement?: MovementProfile
  measure?: Metric | 'hex'
  origin?: string
  destination?: string
  limit?: number
  threats?: Partial<Record<Profile, ThreatSettings>>
  glyph?: string
  player?: string
  pair?: string
  budget?: number
  within?: boolean
}
const sessions = new Map<string, Settings>()

function Player({ zone }: { zone: Zone }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        className="size-3 rounded-full border border-black/30"
        style={{ background: virtualscapeTileColors[zone.id] }}
      />
      {zone.name}
    </span>
  )
}

function Summary({ report: r }: { report: Report }) {
  const stats = [
    ['Players', r.zones.length],
    ['Glyphs', r.glyphs.length],
    ['Start spaces', r.zones.reduce((n, z) => n + z.starts.length, 0)],
    ['Closest zones', r.pairs.length ? `${r.pairs[0].distance} hexes` : '—'],
    ['Visible terrain hexes', r.land],
    ['Terrain levels', r.land ? `${r.low} – ${r.high}` : '—'],
    [
      'Built hex footprint',
      r.footprint
        ? r.footprint.width.toFixed(1) +
          ' × ' +
          r.footprint.height.toFixed(1) +
          ' in'
        : '—',
    ],
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 pb-4">
      {stats.map(([label, value]) => (
        <div key={label} className="border-border border-b pb-1">
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="font-semibold text-base">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function pairKey(a: Zone, b: Zone) {
  return [a.id, b.id].sort().join('/')
}

export default function AnalysisDialog() {
  const map = useBoundStore((s) => s.hexMap)
  const pieces = useBoundStore((s) => s.boardPieces)
  const hexes = useBoundStore((s) => s.boardHexes)
  const toggle = useBoundStore((s) => s.toggleCurrentDialog)
  const small = useMediaQuery('(max-width:900px)')
  const report = useMemo(() => analyze(pieces, hexes), [pieces, hexes])
  const [expanded, setExpanded] = useState(false)
  const [settings, set] = useState<Settings>(
    () => sessions.get(map.id) ?? { section: 'Overview', hidden: [] },
  )
  function update(change: Partial<Settings>) {
    const next = { ...settings, ...change }
    sessions.set(map.id, next)
    set(next)
  }
  const { section, player } = settings
  const zoneView = section === 'Start zones'
  const profile =
    section === 'Ranged threat' || section === 'Zelrig' ? section : undefined
  const options = profile ? settings.threats?.[profile] : undefined
  const movement = settings.movement ?? standard
  const measuring =
    section === 'Glyph access' && settings.measure && settings.measure !== 'hex'
      ? settings.measure
      : undefined
  const active =
    section === 'Movement' ||
    section === 'Double-space movement' ||
    !!measuring ||
    !!options?.terrain
  const height = profile === 'Zelrig' ? 11 : profile ? 5 : movement.height
  const board = useMemo(
    () =>
      active
        ? surfaces(
            hexes,
            report.glyphs.map((g) => g.piece),
            height,
          )
        : undefined,
    [active, hexes, report, height],
  )
  const race = useMemo(
    () =>
      board && measuring && report.glyphs.length
        ? glyphRoutes(
            board,
            movement,
            measuring,
            report.zones.flatMap((z) => z.starts),
            report.glyphs.map((g) => g.piece),
          )
        : undefined,
    [board, measuring, movement, report],
  )
  const origin = settings.origin ? board?.board.get(settings.origin) : undefined
  const paths = useMemo(
    () =>
      section === 'Movement' && board && origin
        ? planner(board, movement, 'turns')(origin)
        : undefined,
    [section, board, movement, origin],
  )
  const reach: MovementView | undefined =
    section === 'Movement' && board
      ? {
          board,
          origin,
          paths,
          limit: settings.limit ?? 1,
          destination:
            origin && settings.destination
              ? board.board.get(settings.destination)
              : undefined,
          pick: (id) =>
            update(
              origin
                ? { destination: id }
                : { origin: id, destination: undefined },
            ),
        }
      : undefined
  function adjust(change: Partial<MovementProfile>) {
    update({ movement: { ...movement, ...change } })
  }
  const sightBoard = useMemo(
    () =>
      options?.sight || (profile === 'Zelrig' && options?.terrain)
        ? surfaces(hexes, [], 1)
        : undefined,
    [options?.sight, options?.terrain, profile, hexes],
  )
  const sightGeometry = useMemo(
    () => (options?.sight ? sightScene(hexes, pieces) : undefined),
    [options?.sight, hexes, pieces],
  )
  // Check all candidate shots once. Selecting a target or firing hex then
  // filters the cached results without rerunning the rays.
  const baseThreat = useMemo(
    () =>
      profile && options?.sight
        ? threat(
            report,
            profile,
            {
              attacker: options.attacker,
              defender: options.defender,
              start: options.start,
              move: options.move,
              range: options.range,
            },
            board,
            sightBoard,
          )
        : undefined,
    [
      profile,
      report,
      board,
      sightBoard,
      options?.sight,
      options?.attacker,
      options?.defender,
      options?.start,
      options?.move,
      options?.range,
    ],
  )
  const threatSight = useThreatSight(
    baseThreat,
    sightGeometry,
    sightBoard,
    profile === 'Zelrig' ? 11 : 5,
    profile === 'Zelrig'
      ? (options?.defenderHeight ?? 5)
      : (options?.targetHeight ?? 5),
  )
  const result = useMemo(() => {
    if (!profile) return undefined
    const outcomes = threatSight?.results
    return threat(
      report,
      profile,
      options ?? {},
      board,
      sightBoard,
      outcomes
        ? (firing, target) =>
            outcomes.get(sightKey(firing, target))?.kind === 'visible'
        : undefined,
    )
  }, [profile, threatSight?.results, report, options, board, sightBoard])
  const view: ThreatView | undefined =
    result && profile
      ? {
          result,
          sight: threatSight,
          settings: options ?? {},
          update: (change) =>
            update({
              threats: {
                ...settings.threats,
                [profile]: { ...options, ...change },
              },
            }),
        }
      : undefined
  const comparison = compareGlyphs(report, settings, race)
  const { highlighted, caption } = mapSelection(report, settings, comparison)
  function selectGlyph(glyph: string, player?: string, within = false) {
    update({
      section: zoneView ? 'Glyph access' : section,
      glyph,
      player,
      within,
      pair: undefined,
    })
  }
  function selectZone(player: string) {
    update({ section: 'Start zones', player, pair: undefined, within: false })
  }
  function changeSection(section: Section) {
    setExpanded(false)
    update({ section, player: undefined, pair: undefined, within: false })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) toggle('')
      }}
    >
      <DialogContent
        fullScreen={small}
        fullWidth
        size="lg"
        showCloseButton
        focusSelf
        className={small ? '' : 'h-[min(820px,90dvh)]'}
      >
        <DialogHeader className="border-border border-b pb-3 pr-14">
          <DialogTitle className="truncate">
            Analyze Map{' '}
            <span className="ml-2 font-normal text-muted-foreground text-sm">
              {map.name}
            </span>
          </DialogTitle>
          {small && (
            <select
              aria-label="Report section"
              className="mt-1 rounded-md border border-border bg-card p-2"
              value={section}
              onChange={(e) => changeSection(e.target.value as Section)}
            >
              {sections.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </DialogHeader>
        <div className="flex min-h-0 flex-1">
          {!small && !expanded && (
            <nav
              aria-label="Report sections"
              className="flex flex-col gap-1 overflow-y-auto border-border border-r p-3"
            >
              {sections.map((s) => (
                <Button
                  key={s}
                  className="justify-start"
                  variant={s === section ? 'secondary' : 'plain'}
                  aria-current={s === section ? 'page' : undefined}
                  onClick={() => changeSection(s)}
                >
                  {s}
                </Button>
              ))}
            </nav>
          )}
          <div
            className={
              'min-w-0 flex-1 ' +
              (small && !expanded ? 'overflow-y-auto' : 'flex')
            }
          >
            {section === 'Contested ground' ? (
              <ContestedPanel
                mapId={map.id}
                hexes={hexes}
                pieces={pieces}
                report={report}
                profile={movement}
                adjust={adjust}
              />
            ) : section === 'Line of sight' ? (
              <SightPanel mapId={map.id} hexes={hexes} pieces={pieces} />
            ) : section === 'Double-space movement' && board ? (
              <DoublePanel board={board} profile={movement} update={adjust} />
            ) : (
              <>
                {!expanded && (
                  <div
                    key={section}
                    className={
                      'analysis-report p-4 text-sm ' +
                      (small ? '' : 'w-[48%] overflow-y-auto')
                    }
                  >
                    {reach ? (
                      <>
                        <h2 className="font-semibold text-lg">Reachability</h2>
                        <MovementControls profile={movement} update={adjust} />
                        <MovementPanel
                          view={reach}
                          profile={movement}
                          reset={() =>
                            update({
                              origin: undefined,
                              destination: undefined,
                            })
                          }
                          setLimit={(limit) => update({ limit })}
                        />
                      </>
                    ) : view ? (
                      <ThreatPanel view={view} zones={report.zones} />
                    ) : (
                      <>
                        {section === 'Overview' && <Summary report={report} />}
                        <h2 className="font-semibold text-lg">
                          {zoneView ? 'Start zones' : 'Glyph access'}
                        </h2>
                        {section === 'Glyph access' && (
                          <label className="my-2 flex items-center gap-2">
                            Measure
                            <select
                              className="rounded border border-border bg-card p-2"
                              value={settings.measure ?? 'hex'}
                              onChange={(e) =>
                                update({
                                  measure: e.target
                                    .value as Settings['measure'],
                                  budget: undefined,
                                  within: false,
                                })
                              }
                            >
                              <option value="hex">Hex distance</option>
                              <option value="points">Movement points</option>
                              <option value="turns">Activations</option>
                            </select>
                          </label>
                        )}
                        {measuring ? (
                          <MovementControls
                            profile={movement}
                            update={adjust}
                          />
                        ) : (
                          <p className="mb-3 text-muted-foreground">
                            Horizontal hex distance ignores elevation, terrain
                            and obstacles.
                          </p>
                        )}
                        {!report.zones.length && (
                          <p>Add start zones to measure distances.</p>
                        )}
                        {zoneView ? (
                          <ZoneTable
                            report={report}
                            player={player}
                            pair={settings.pair}
                            selectZone={selectZone}
                            selectPair={(pair) =>
                              update({ pair, player: undefined })
                            }
                          />
                        ) : (
                          <GlyphTable
                            report={report}
                            settings={settings}
                            update={update}
                            comparison={comparison}
                            selectGlyph={selectGlyph}
                          />
                        )}
                      </>
                    )}
                  </div>
                )}
                <div
                  className={
                    'flex min-w-0 flex-1 border-border bg-muted/20 px-4 py-2 ' +
                    (small && !expanded
                      ? view
                        ? 'h-[72dvh] min-h-[440px] border-t'
                        : 'h-[55dvh] min-h-72 border-t'
                      : 'border-l')
                  }
                >
                  <AnalysisMap
                    key={profile ?? 'overview'}
                    movement={reach}
                    routes={comparison.routes}
                    threatView={view}
                    report={report}
                    highlighted={highlighted}
                    expanded={expanded}
                    expand={() => setExpanded(!expanded)}
                    caption={caption}
                    select={(uid, zone) =>
                      zone ? selectZone(zone) : selectGlyph(uid)
                    }
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ZoneTable({
  report,
  player,
  pair,
  selectZone,
  selectPair,
}: {
  report: Report
  player?: string
  pair?: string
  selectZone: (id: string) => void
  selectPair: (key: string) => void
}) {
  const { zones, pairs } = report
  const nearest = pairs[0]
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {zones.map((z) => (
          <Button
            key={z.id}
            variant={player === z.id ? 'secondary' : 'plain-outline'}
            onClick={() => selectZone(z.id)}
          >
            <Player zone={z} />
            {z.starts.length} spaces
          </Button>
        ))}
      </div>
      {zones.length === 1 && (
        <p className="mt-4">Add another player to compare zones.</p>
      )}
      {zones.length === 2 && (
        <Button
          className="mt-4"
          variant="outline"
          aria-pressed={pair === pairKey(nearest.a, nearest.b)}
          onClick={() => selectPair(pairKey(nearest.a, nearest.b))}
        >
          Closest starts · {nearest.distance} hexes
        </Button>
      )}
      {zones.length > 2 && (
        <div className="mt-4 overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Closest</th>
                {zones.map((z) => (
                  <th key={z.id}>{z.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {zones.map((a) => (
                <tr key={a.id}>
                  <th>
                    <Player zone={a} />
                  </th>
                  {zones.map((b) => {
                    const key = pairKey(a, b)
                    const match = pairs.find((p) => pairKey(p.a, p.b) === key)
                    return (
                      <td key={b.id}>
                        {match ? (
                          <button
                            type="button"
                            aria-label={
                              a.name +
                              ' to ' +
                              b.name +
                              ' · ' +
                              match.distance +
                              ' hexes'
                            }
                            aria-pressed={key === pair}
                            onClick={() => selectPair(key)}
                          >
                            {match.distance}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function compareGlyphs(report: Report, settings: Settings, race?: Race) {
  const measure = race?.measure ?? distance
  const unit =
    race?.metric === 'turns' ? 'activations' : race ? 'points' : 'hexes'
  const filtered = report.zones.filter((z) => !settings.hidden.includes(z.id))
  const zones =
    report.zones.length > 2 && filtered.length ? filtered : report.zones
  const rows = glyphRows(report.glyphs, zones, measure)
  const selected = rows.find((r) => r.glyph.piece.uid === settings.glyph)
  const budget = settings.budget ?? (unit === 'activations' ? 2 : 6)
  const counts = selected?.cells.map(({ zone }) => ({
    zone,
    starts: zone.starts.filter(
      (s) => measure(s, selected.glyph.piece) <= budget,
    ),
  }))
  const routes: Route[] = []
  if (selected && race && !settings.within) {
    for (const cell of selected.cells) {
      if (settings.player && settings.player !== cell.zone.id) continue
      const start = cell.zone.starts.find((s) => cell.ids.has(s.uid))
      const path = start && race.route(start, selected.glyph.piece)
      if (path) routes.push(path)
    }
  }
  function display(
    cell: (typeof rows)[number]['cells'][number],
    glyph: (typeof rows)[number]['glyph'],
  ) {
    if (Number.isFinite(cell.distance)) return String(cell.distance)
    return race?.supported(glyph.piece) &&
      cell.zone.starts.some((s) => race.supported(s))
      ? 'Unreachable'
      : 'No surface'
  }
  return { rows, zones, selected, budget, counts, unit, routes, display }
}
type Comparison = ReturnType<typeof compareGlyphs>

function mapSelection(
  report: Report,
  settings: Settings,
  comparison: Comparison,
) {
  const pair = report.pairs.find((p) => pairKey(p.a, p.b) === settings.pair)
  const { player, section, within } = settings
  const zoneView = section === 'Start zones'
  const { selected, counts, budget, zones } = comparison
  const highlighted = new Set<string>()
  let caption =
    'Letters mark glyphs. Numbers mark players. Select a marker to inspect it.'
  if (zoneView) {
    const zone = report.zones.find((z) => z.id === player)
    if (pair) {
      for (const id of pair.ids) highlighted.add(id)
      caption =
        pair.a.name +
        ' and ' +
        pair.b.name +
        ' · ' +
        pair.distance +
        ' hexes apart at their closest.'
    } else if (zone) {
      for (const start of zone.starts) highlighted.add(start.uid)
      caption = `${zone.name} · ${zone.starts.length} starting spaces`
    } else
      caption =
        'Select a player or a distance to highlight the closest starting spaces.'
  } else if (selected) {
    highlighted.add(selected.glyph.piece.uid)
    caption = `${selected.glyph.label} · ${selected.glyph.name} — `
    const cell = selected.cells.find((c) => c.zone.id === player)
    const count = counts?.find((c) => c.zone.id === player)
    if (within && count) {
      for (const start of count.starts) highlighted.add(start.uid)
      caption +=
        count.starts.length +
        ' ' +
        count.zone.name +
        ' starts within ' +
        budget +
        ' ' +
        comparison.unit
    } else {
      for (const c of cell ? [cell] : selected.cells)
        for (const id of c.ids) highlighted.add(id)
      caption += cell
        ? cell.zone.name +
          ' · ' +
          comparison.display(cell, selected.glyph) +
          (Number.isFinite(cell.distance)
            ? ` ${comparison.unit} from the nearest start`
            : '')
        : zones.length
          ? comparison.routes.length
            ? 'One best route per reachable player'
            : 'Nearest starts for each selected player'
          : 'Add start zones to compare access'
    }
  }

  return { highlighted, caption }
}

function GlyphTable({
  report,
  settings,
  update,
  comparison,
  selectGlyph,
}: {
  report: Report
  settings: Settings
  update: (change: Partial<Settings>) => void
  comparison: Comparison
  selectGlyph: (glyph: string, player?: string, within?: boolean) => void
}) {
  const { player, within } = settings
  const { rows, zones, selected, budget, counts } = comparison
  return (
    <>
      {!rows.length && <p>Place a glyph to compare access.</p>}
      {report.zones.length > 2 && (
        <div className="mb-3 flex flex-wrap gap-3">
          {report.zones.map((z) => (
            <label key={z.id} className="inline-flex items-center gap-1">
              <input
                type="checkbox"
                checked={zones.includes(z)}
                disabled={zones.length === 1 && zones.includes(z)}
                onChange={() =>
                  update({
                    hidden: zones.includes(z)
                      ? report.zones
                          .filter(
                            (other) => !zones.includes(other) || other === z,
                          )
                          .map((other) => other.id)
                      : settings.hidden.filter((id) => id !== z.id),
                    player: undefined,
                    within: false,
                  })
                }
              />
              <Player zone={z} />
            </label>
          ))}
        </div>
      )}
      {!!rows.length && (
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Glyph</th>
                {zones.map((z) => (
                  <th key={z.id}>
                    <Player zone={z} />
                  </th>
                ))}
                {zones.length > 1 && (
                  <th>{zones.length === 2 ? 'Advantage' : 'Spread'}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const { glyph, cells, advantage } = row
                return (
                  <tr key={glyph.piece.uid}>
                    <th>
                      <button
                        type="button"
                        aria-pressed={row === selected}
                        onClick={() => selectGlyph(glyph.piece.uid)}
                      >
                        <b>{glyph.label}</b> · {glyph.name}
                      </button>
                    </th>
                    {cells.map((c) => (
                      <td key={c.zone.id}>
                        <button
                          type="button"
                          aria-label={
                            glyph.label +
                            ' ' +
                            c.zone.name +
                            ' · ' +
                            comparison.display(c, glyph) +
                            ' ' +
                            comparison.unit
                          }
                          aria-pressed={
                            row === selected && player === c.zone.id && !within
                          }
                          className={
                            Number.isFinite(c.distance) &&
                            c.distance === row.min
                              ? 'font-bold'
                              : ''
                          }
                          onClick={() =>
                            selectGlyph(glyph.piece.uid, c.zone.id)
                          }
                        >
                          {comparison.display(c, glyph)}
                        </button>
                      </td>
                    ))}
                    {zones.length > 1 && <td>{advantage ?? '—'}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {selected && !!counts?.length && (
        <div className="mt-5">
          {comparison.routes.length === 1 && (
            <RouteDetails
              route={comparison.routes[0]}
              profile={settings.movement ?? standard}
            />
          )}
          <h3 className="font-semibold">
            {selected.glyph.label} · Deployment options
          </h3>
          <label className="my-2 flex flex-wrap items-center gap-2">
            Starts within
            <input
              type="number"
              min={0}
              value={budget}
              className="w-20 rounded border border-border bg-card p-2"
              onChange={(e) =>
                update({
                  budget: Math.max(0, Math.floor(Number(e.target.value))),
                })
              }
            />{' '}
            {comparison.unit}
          </label>
          <div className="flex flex-wrap gap-2">
            {counts.map(({ zone, starts }) => (
              <Button
                key={zone.id}
                variant={
                  within && player === zone.id ? 'secondary' : 'plain-outline'
                }
                onClick={() =>
                  selectGlyph(selected.glyph.piece.uid, zone.id, true)
                }
              >
                <Player zone={zone} />
                {starts.length} / {zone.starts.length}
              </Button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
