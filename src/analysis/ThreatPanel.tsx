import { Button } from '../components/ui/button'
import { profiles, type Threat, type ThreatSettings } from './threat'
import type { Zone } from './report'

export type ThreatView = {
  result: Threat
  settings: ThreatSettings
  update: (change: ThreatSettings) => void
}

function ZonePicker({
  title,
  zone,
  zones,
  choose,
}: {
  title: string
  zone: Zone
  zones: Zone[]
  choose: (id: string) => void
}) {
  return (
    <label className="flex flex-col gap-1">
      {title}
      <select
        className="rounded border border-border bg-card p-2"
        value={zone.id}
        onChange={(e) => choose(e.target.value)}
      >
        {zones.map((z) => (
          <option key={z.id} value={z.id}>
            {z.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ThreatPanel({
  view,
  zones,
}: {
  view: ThreatView
  zones: Zone[]
}) {
  const { result: t, settings, update } = view
  const profile = profiles[t.profile]
  const clear = { firing: undefined, target: undefined }
  const reset = { ...clear, start: undefined }
  const worst = t.worst
  const stats = t.splash
    ? [
        ['Direct targets', t.coverage.size],
        ['Exposed with splash', t.exposed.size],
        ['Outside exposure', t.defenders.size - t.exposed.size],
        ['Most hit at once', worst ? t.blasts.get(worst)?.length : 0],
        [
          'Positions for best target',
          worst ? t.coverage.get(worst)?.length : 0,
        ],
        ['Targets hitting 5+', t.fivePlus],
      ]
    : [
        ['Firing positions', t.firing ? 1 : t.landings.size],
        ['Threatened spaces', t.coverage.size],
      ]
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold text-lg">{profile.name}</h2>
        <p className="text-muted-foreground">{profile.description}</p>
      </div>
      <div className="flex items-end gap-3">
        {(['move', 'range'] as const).map((field) => (
          <label key={field} className="flex flex-col gap-1">
            {field === 'move' ? 'Move' : 'Range'}
            <input
              className="w-20 rounded border border-border bg-card p-2"
              type="number"
              min={field === 'move' ? 0 : 1}
              max={30}
              value={t[field]}
              onChange={(e) =>
                update({
                  ...clear,
                  [field]: Math.min(
                    30,
                    Math.max(
                      field === 'move' ? 0 : 1,
                      Math.floor(Number(e.target.value)),
                    ),
                  ),
                })
              }
            />
          </label>
        ))}
        <Button
          size="sm"
          onClick={() =>
            update({ ...clear, move: profile.move, range: profile.range })
          }
        >
          Reset preset
        </Button>
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={!!settings.terrain}
          onChange={(e) => update({ ...clear, terrain: e.target.checked })}
        />
        Terrain-aware movement
      </label>
      {settings.terrain && (
        <p>
          {t.splash
            ? 'Flying uses one reference hex.'
            : 'Walking includes climbs, water, molten lava, power glyph stops and road bonuses. Routes assume survival on lava.'}{' '}
          {t.splash ? 'Height 11' : 'Height 5'} clearance estimate. Attacks use
          horizontal range.
        </p>
      )}
      {!t.attacker || (t.splash && !t.defender) ? (
        <p>
          {t.splash
            ? 'Add two different start zones to compare attacks.'
            : 'Add a start zone to preview range.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <ZonePicker
              title="Attacker"
              zone={t.attacker}
              zones={zones}
              choose={(attacker) =>
                update({
                  ...reset,
                  attacker,
                  defender:
                    attacker === t.defender?.id
                      ? t.attacker.id
                      : t.defender?.id,
                })
              }
            />
            {t.defender && (
              <>
                <ZonePicker
                  title="Defender"
                  zone={t.defender}
                  zones={t.others}
                  choose={(defender) => update({ ...clear, defender })}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    update({
                      ...reset,
                      attacker: t.defender?.id,
                      defender: t.attacker.id,
                    })
                  }
                >
                  Swap sides
                </Button>
              </>
            )}
          </div>
          <label className="flex items-center gap-3">
            Deploy from
            <select
              className="min-w-0 flex-1 rounded border border-border bg-card p-2"
              value={t.start ?? ''}
              onChange={(e) =>
                update({ ...clear, start: e.target.value || undefined })
              }
            >
              <option value="">Whole zone</option>
              {[...t.starts.keys()].map((id) => (
                <option value={id} key={id}>
                  Hex {id}
                </option>
              ))}
            </select>
          </label>
          <p>
            {t.splash
              ? `Assumes one figure on each of ${t.defenders.size} defending hexes. Splash uses horizontal neighbors.`
              : 'Shows possible shots by one agent. A whole zone combines alternative deployments.'}
          </p>
          <h3 className="font-semibold">
            {t.firing ? `From ${t.firing}` : 'All firing positions'}
          </h3>
          <dl className="grid grid-cols-2 gap-2">
            {stats.map(([label, value]) => (
              <div key={label} className="border-border border-b pb-1">
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd className="font-semibold text-lg">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            {t.splash && (
              <Button
                size="sm"
                variant="secondary"
                disabled={!worst}
                onClick={() => update({ target: worst })}
              >
                Show worst attack
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => update(clear)}>
              Show all attacks
            </Button>
          </div>
          {!t.splash && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!!settings.density}
                onChange={(e) => update({ density: e.target.checked })}
              />
              Count firing positions per space
            </label>
          )}
          {t.splash && (
            <p>
              Numbers show figures hit by one attack. The worst attack uses the
              current firing selection.
            </p>
          )}
        </>
      )}
    </div>
  )
}
