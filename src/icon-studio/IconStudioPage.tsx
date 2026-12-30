import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  categoryScenes,
  landPictures,
  pictureFamilies,
  studioPictureFamilies,
} from '../data/pieceIcons'
import { piecesSoFar } from '../data/pieces'
import { IconControls } from './IconControls'
import { MAX_ICON_SIZE, type IconRenderer } from './IconRenderer'
import { IconScene } from './IconScene'
import { buildMini } from './miniBuild'
import { blobToBase64, encodeIcon, ICON_SIZE } from './iconFile'
import {
  copyToFamily,
  defaultIconSettings,
  differsFromGlobal,
  type IconSettings,
  type IconTarget,
  parseIconSettings,
  resetToFamily,
  resetToGlobal,
  serializeIconSettings,
  setIconValue,
} from './iconSettings'

const ENDPOINT = '/__icon-studio/settings'
/** --card in the app's dark and light themes: what the Build dock shows. */
const docks = { dark: '#1e1e1e', light: '#fffef9' }
const REAL_SIZES = [28, 40, 64]

const allPieces = studioPictureFamilies.flatMap(({ family, ids }) =>
  ids.map((id) => ({
    family,
    id,
    title:
      categoryScenes.find((scene) => scene.id === id)?.title ??
      piecesSoFar[id]?.title ??
      id,
  })),
)

declare global {
  interface Window {
    /** For `npm run icons:build` (scripts/icon-studio/build.mjs). */
    __ICON_STUDIO__?: {
      families: typeof pictureFamilies
      /** Land tiles, which have one fixed look and no settings. */
      categories: typeof categoryScenes
      land: string[]
      problems: string[]
      /** The saved settings' picture of a piece: a WebP file in base64. */
      build: (id: string) => Promise<string>
      /** A piece's mini model, for `npm run minis:build`. */
      mini: (id: string) => ReturnType<typeof buildMini>
    }
  }
}

type Icon = { signature: string; url: string; bytes: number }

/** The text Save would write, in the order the server writes it. */
const savedText = (settings: IconSettings) =>
  serializeIconSettings(
    parseIconSettings(settings, studioPictureFamilies).settings,
  )

async function request(init?: RequestInit) {
  const response = await fetch(ENDPOINT, init)
  const body = await response.json()
  if (!response.ok) {
    throw new Error(body.problems?.join('. ') ?? response.statusText)
  }
  return parseIconSettings(body, studioPictureFamilies)
}

export default function IconStudioPage() {
  const [renderer, setRenderer] = useState<IconRenderer>()
  const [settings, setSettings] = useState<IconSettings>()
  const [saved, setSaved] = useState('')
  const [message, setMessage] = useState<{ error: boolean; text: string }>()
  const [selected, setSelected] = useState(0)
  const [level, setLevel] = useState<IconTarget['level']>('global')
  const [gridDock, setGridDock] = useState<'both' | 'dark' | 'light'>('both')
  const [icons, setIcons] = useState<ReadonlyMap<string, Icon>>(new Map())
  const drawn = useRef(new Map<string, Icon>())
  const bigCanvas = useRef<HTMLCanvasElement>(null)
  const piece = allPieces[selected]
  const isDirty = settings ? savedText(settings) !== saved : false

  useEffect(() => {
    request()
      .then(({ settings: loaded, problems }) => {
        setSettings(loaded)
        setSaved(savedText(loaded))
        if (problems.length) {
          setMessage({
            error: true,
            text: `Left out of the saved settings: ${problems.join('. ')}`,
          })
        }
      })
      .catch((error: Error) => {
        setSettings(defaultIconSettings())
        setMessage({ error: true, text: error.message })
      })
  }, [])

  // The build script always works from the saved file, not from the sliders.
  useEffect(() => {
    if (!renderer) return
    let isCurrent = true
    request()
      .then(({ settings: file, problems }) => {
        if (!isCurrent) return
        window.__ICON_STUDIO__ = {
          families: pictureFamilies,
          categories: categoryScenes,
          land: landPictures,
          problems,
          mini: (id) => buildMini(renderer.root(id)),
          build: async (id) => {
            if (landPictures.includes(id)) {
              return blobToBase64(
                await encodeIcon(renderer.renderLand(id, ICON_SIZE)),
              )
            }
            const entry = allPieces.find((candidate) => candidate.id === id)
            if (!entry) throw new Error(`Unknown piece ${id}`)
            return blobToBase64(
              await encodeIcon(
                renderer.render(file, entry.family, id, ICON_SIZE),
              ),
            )
          },
        }
      })
      .catch(() => undefined) // already shown by the load above
    return () => {
      isCurrent = false
      window.__ICON_STUDIO__ = undefined
    }
  }, [renderer])

  useEffect(() => {
    const context = bigCanvas.current?.getContext('2d')
    if (!renderer || !settings || !context) return
    context.putImageData(
      renderer.render(settings, piece.family, piece.id, MAX_ICON_SIZE),
      0,
      0,
    )
  }, [renderer, settings, piece])

  // Redraw the icons whose look changed, one per frame, this piece first.
  useEffect(() => {
    if (!renderer || !settings) return
    let isCurrent = true
    const redraw = async () => {
      const { family } = piece
      const queue = [
        piece,
        ...allPieces.filter((entry) => entry.family === family),
        ...allPieces,
      ]
      for (const entry of queue) {
        const signature = renderer.signature(settings, entry.family, entry.id)
        const old = drawn.current.get(entry.id)
        if (old?.signature === signature) continue
        await new Promise(requestAnimationFrame)
        if (!isCurrent) return
        const blob = await encodeIcon(
          renderer.render(settings, entry.family, entry.id, ICON_SIZE),
        )
        if (!isCurrent) return
        const icon = {
          signature,
          url: URL.createObjectURL(blob),
          bytes: blob.size,
        }
        drawn.current.set(entry.id, icon)
        setIcons(new Map(drawn.current))
        // After the <img> elements have moved on to the new picture.
        if (old) setTimeout(() => URL.revokeObjectURL(old.url), 1000)
      }
    }
    redraw().catch((error: Error) =>
      setMessage({ error: true, text: error.message }),
    )
    return () => {
      isCurrent = false
    }
  }, [renderer, settings, piece])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Sliders use the arrow keys themselves.
      if (event.target instanceof HTMLInputElement) return
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (!step || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      setSelected(
        (index) => (index + step + allPieces.length) % allPieces.length,
      )
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!isDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  const select = useCallback((id: string, nextLevel?: IconTarget['level']) => {
    setSelected(allPieces.findIndex((entry) => entry.id === id))
    if (nextLevel) setLevel(nextLevel)
  }, [])

  const target: IconTarget = useMemo(
    () => (level === 'global' ? { level } : { level, ...piece }),
    [level, piece],
  )

  const save = async () => {
    if (!settings) return
    try {
      const { settings: written } = await request({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: serializeIconSettings(settings),
      })
      setSaved(savedText(written))
      setMessage({
        error: false,
        text: 'Saved. Run "npm run icons:build" to make the pictures.',
      })
    } catch (error) {
      setMessage({
        error: true,
        text: `Not saved: ${(error as Error).message}`,
      })
    }
  }

  const sizes = [...icons.values()].map(({ bytes }) => bytes)
  const isReady = !!renderer && icons.size === allPieces.length
  const icon = icons.get(piece.id)
  const differs = (family: string, id: string) =>
    !!settings && differsFromGlobal(settings, family, id)
  const familyCount =
    pictureFamilies.find(({ family }) => family === piece.family)?.ids.length ??
    0
  const targetText = {
    global: `every piece (${allPieces.length})`,
    family: `every piece in ${piece.family} (${familyCount})`,
    piece: `only ${piece.title}`,
  }[level]

  return (
    <main
      className="h-dvh overflow-auto bg-background p-4 text-foreground"
      data-testid="icon-studio"
      data-ready={isReady}
    >
      <IconScene onReady={setRenderer} />
      <header className="mb-3 flex flex-wrap items-center gap-3">
        <h1 className="m-0 font-bold text-lg">Icon studio</h1>
        <Button variant="default" disabled={!isDirty} onClick={save}>
          Save
        </Button>
        <span className="text-muted-foreground text-sm" role="status">
          {isDirty ? 'Unsaved changes. ' : ''}
          {!isReady && `Drawing ${icons.size} of ${allPieces.length}… `}
          {isReady &&
            `${sizes.length} pictures, ${(sizes.reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KB, largest ${(Math.max(...sizes) / 1024).toFixed(1)} KB`}
        </span>
      </header>
      {message && (
        <Alert severity={message.error ? 'error' : 'success'} className="mb-3">
          {message.text}
        </Alert>
      )}
      <div className="mb-6 flex flex-wrap items-start gap-6">
        <section aria-label="Preview" className="w-96">
          <div className="mb-2 flex items-center gap-2">
            <Button
              size="sm"
              aria-label="Previous piece"
              onClick={() =>
                setSelected(
                  (selected + allPieces.length - 1) % allPieces.length,
                )
              }
            >
              ←
            </Button>
            <h2 className="m-0 flex-1 text-center font-bold text-base">
              {piece.title}
              <small className="block font-normal text-muted-foreground">
                {piece.family}
                {differs(piece.family, piece.id) && ' · differs from global'}
                {icon && ` · ${(icon.bytes / 1024).toFixed(1)} KB`}
              </small>
            </h2>
            <Button
              size="sm"
              aria-label="Next piece"
              onClick={() => setSelected((selected + 1) % allPieces.length)}
            >
              →
            </Button>
          </div>
          <canvas
            ref={bigCanvas}
            width={MAX_ICON_SIZE}
            height={MAX_ICON_SIZE}
            className="w-full rounded border border-border"
            style={{
              background:
                'repeating-conic-gradient(#8a8a8a 0 25%, #a5a5a5 0 50%) 0 0 / 24px 24px',
            }}
          />
          <div className="mt-2 flex gap-2">
            {Object.entries(docks).map(([name, background]) => (
              <div
                key={name}
                className="flex flex-1 items-end justify-around rounded border border-border p-2"
                style={{ background }}
              >
                {REAL_SIZES.map((size) => (
                  <span
                    key={size}
                    className="text-center text-xs"
                    style={{ color: name === 'dark' ? '#fff' : '#20342c' }}
                  >
                    {icon && (
                      <img
                        src={icon.url}
                        width={size}
                        height={size}
                        alt={`${size} pixels on the ${name} dock`}
                        className="mx-auto block"
                      />
                    )}
                    {size}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>
        {settings && (
          <section aria-label="Settings" className="min-w-72 max-w-3xl flex-1">
            <ToggleGroup
              aria-label="What to change"
              value={level}
              onValueChange={setLevel}
            >
              <ToggleGroupItem value="global">All pieces</ToggleGroupItem>
              <ToggleGroupItem value="family">
                Family: {piece.family}
              </ToggleGroupItem>
              <ToggleGroupItem value="piece">
                Piece: {piece.title}
              </ToggleGroupItem>
            </ToggleGroup>
            <div className="my-2 flex flex-wrap items-center gap-2">
              <strong className="text-sm" data-testid="icon-studio-target">
                Changing {targetText}
              </strong>
              {level === 'piece' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSettings(copyToFamily(settings, piece.family, piece.id))
                    setLevel('family')
                  }}
                >
                  Copy to family
                </Button>
              )}
              {level === 'piece' &&
                settings.families[piece.family] &&
                settings.pieces[piece.id] && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSettings(resetToFamily(settings, piece.id))
                    }
                  >
                    Reset to family
                  </Button>
                )}
              {level !== 'global' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSettings(resetToGlobal(settings, target))}
                >
                  Reset to global
                </Button>
              )}
            </div>
            <IconControls
              settings={settings}
              target={target}
              piece={piece}
              onChange={(control, value) =>
                setSettings(setIconValue(settings, target, control, value))
              }
            />
          </section>
        )}
      </div>
      <section aria-label="All icons">
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <h2 className="m-0 font-bold text-base">All icons</h2>
          <ToggleGroup
            size="sm"
            aria-label="Grid background"
            value={gridDock}
            onValueChange={setGridDock}
          >
            <ToggleGroupItem value="both">Both</ToggleGroupItem>
            <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
            <ToggleGroupItem value="light">Light</ToggleGroupItem>
          </ToggleGroup>
          <span className="text-muted-foreground text-sm">
            ● differs from global. Arrow keys: previous and next piece.
          </span>
        </div>
        <div className="flex gap-2" data-testid="icon-studio-grid">
          {Object.entries(docks)
            .filter(([name]) => gridDock === 'both' || gridDock === name)
            .map(([name, background]) => (
              <div
                key={name}
                className="min-w-0 flex-1 rounded border border-border p-3"
                style={{
                  background,
                  color: name === 'dark' ? '#fff' : '#20342c',
                }}
              >
                {studioPictureFamilies.map(({ family, ids }) => (
                  <div key={family} className="mb-3">
                    <button
                      type="button"
                      className="mb-1 font-bold text-sm underline-offset-4 hover:underline"
                      aria-label={`Tune family ${family}`}
                      onClick={() => {
                        if (family !== piece.family) select(ids[0], 'family')
                        else setLevel('family')
                      }}
                    >
                      {family}
                      {settings?.families[family] && ' · own look'}
                    </button>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1">
                      {ids.map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={id === piece.id}
                          aria-label={
                            categoryScenes.find((scene) => scene.id === id)
                              ?.title ??
                            piecesSoFar[id]?.title ??
                            id
                          }
                          className="relative flex flex-col items-center rounded p-1 text-center text-[10px] leading-tight aria-pressed:outline-2 aria-pressed:outline-info"
                          onClick={() => select(id, 'piece')}
                        >
                          <span className="block size-10">
                            {icons.has(id) && (
                              <img
                                src={icons.get(id)?.url}
                                alt=""
                                className="block size-10"
                              />
                            )}
                          </span>
                          {categoryScenes.find((scene) => scene.id === id)
                            ?.title ??
                            piecesSoFar[id]?.title ??
                            id}
                          {differs(family, id) && (
                            <span
                              className="absolute top-0 right-1"
                              title="Differs from global"
                            >
                              ●
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
        </div>
      </section>
    </main>
  )
}
