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
  const reset = {
    ...clear,
    start: undefined,
    targetHead: undefined,
    targetTail: undefined,
  }
  const worst = t.worst
  const stats = t.splash
    ? [
        ['Direct targets', t.coverage.size],
        ['Exposed with splash', t.exposed.size],
        ['Outside exposure', t.defenders.size - t.exposed.size],
        ['Most hit at once', worst ? t.blastCounts.get(worst) : 0],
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
            ? 'Flying tests two-space deployment and landing at equal height. Orientations are combined by firing hex.'
            : 'Walking includes climbs, water, molten lava, power glyph stops and road bonuses. Routes assume survival on lava.'}{' '}
          {t.splash ? 'Height 11' : 'Height 5'} clearance estimate. Attacks use
          horizontal range.
        </p>
      )}
      {settings.terrain &&
        t.splash &&
        t.attacker &&
        t.defender &&
        !t.landings.size && (
          <p>
            No valid two-space deployment and landing was found in the selected
            start zone.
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
                  choose={(defender) =>
                    update({
                      ...clear,
                      defender,
                      targetHead: undefined,
                      targetTail: undefined,
                    })
                  }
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
              ? `Assumes figures occupy ${t.defenders.size} defending hexes. Splash uses horizontal neighbors and, when terrain-aware, height.`
              : 'Shows possible shots by one agent. A whole zone combines alternative deployments.'}
          </p>
          {t.splash && (
            <>
              <label>
                Defender height{' '}
                <input
                  type="number"
                  min="1"
                  max="30"
                  className="w-16 rounded border p-2 bg-card"
                  value={settings.defenderHeight ?? 5}
                  onChange={(e) =>
                    update({
                      defenderHeight: Math.max(
                        1,
                        Math.min(30, Number(e.target.value) || 1),
                      ),
                    })
                  }
                />
              </label>
              {(['targetHead', 'targetTail'] as const).map((field) => (
                <label key={field}>
                  {field === 'targetHead'
                    ? 'Double-space figure first hex'
                    : 'Double-space figure second hex'}{' '}
                  <select
                    className="rounded border p-2 bg-card max-w-full"
                    value={settings[field] ?? ''}
                    onChange={(e) =>
                      update({
                        [field]: e.target.value || undefined,
                        target: undefined,
                      })
                    }
                  >
                    <option value="">None</option>
                    {[...t.defenders.keys()].map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              {settings.targetHead && settings.targetTail && !t.paired && (
                <p>
                  Choose adjacent defending hexes at the same level for a
                  double-space figure.
                </p>
              )}
              <p className="text-xs">
                The two selected hexes represent one defending figure. Other
                occupied spaces contain single-space figures. Adjacency uses the
                chosen defender height.
              </p>
            </>
          )}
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
