export { pickPieceByName } from './build-tools'
import { mkdir, writeFile } from 'node:fs/promises'
import { type Locator, type Page, test as base, expect } from '@playwright/test'
import JSONCrush from 'jsoncrush'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'

/**
 * The app URL that loads this map. Same encoding as getUrlMapString in
 * src/data/jsonCrush.ts: the map header (portrait and notes blanked) followed
 * by the encoded piece ids, crushed.
 *
 * Open `/hs` directly, not `/`: the router redirects `/` to `/hs` and drops
 * the query string. `e2e=1` turns on the test hooks; `m=` loads the map.
 */
export const mapUrl = (hexMap: object, pieceIds: string[]) =>
  `/hs?e2e=1&m=${encodeURIComponent(
    JSONCrush.crush(
      JSON.stringify([
        { ...hexMap, mapPortraitBase64: '', mapNotes: '' },
        ...pieceIds,
      ]),
    ),
  )}`

export const FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS)
export const OBJECTIVE_MARKERS_FIXTURE_PIECE_IDS = [
  ...FIXTURE_PIECE_IDS,
  '0~-1~2~0~g1',
]
export const OBJECTIVE_MARKERS_FIXTURE_HEX_MAP = {
  ...FIXTURE_HEX_MAP,
  objectiveMarkers: [
    {
      uid: 'objective-ground',
      anchor: { q: 0, r: 2, s: -2, altitude: 1 },
      size: 2,
      rotation: 3,
      style: 'black',
      content: { kind: 'number', value: 7 },
    },
    {
      uid: 'objective-stacked',
      anchor: { q: 1, r: 2, s: -3, altitude: 2 },
      size: 1,
      rotation: 2,
      style: 'white',
      content: { kind: 'text', value: 'A2' },
      name: 'Elite',
    },
  ],
}

const READY_TIMEOUT_MS = 60_000
const pageErrors = new WeakMap<Page, string[]>()

function capturePageErrors(page: Page) {
  let errors = pageErrors.get(page)
  if (errors) return errors
  errors = []
  const addError = (message: string) => {
    errors?.push(message)
    if (errors && errors.length > 10) errors.shift()
  }
  page.on('console', (message) => {
    if (message.type() === 'error') addError(message.text())
  })
  page.on('pageerror', (error) => addError(error.message))
  pageErrors.set(page, errors)
  return errors
}

/** Resolves once the current map is loaded and the camera is still. */
export async function waitForAppReady(page: Page, timeout = READY_TIMEOUT_MS) {
  const errors = capturePageErrors(page)
  try {
    await page.waitForFunction(() => window.__APP_READY__ === true, null, {
      timeout,
    })
    // A late web font can resize the header and shift the canvas.
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    await page.waitForFunction(() => window.__APP_READY__ === true, null, {
      timeout,
    })
    // Settings, or a taller dock on a phone, changes the space for the map at
    // once, but the drawn map follows up to a second later on a slow machine.
    // Until then every projected point is stale.
    await page.waitForFunction(
      () => {
        const canvas = document.querySelector('canvas[data-engine]')
        const space = canvas?.parentElement?.getBoundingClientRect()
        const map = canvas?.getBoundingClientRect()
        return (
          !space ||
          !map ||
          (Math.abs(space.width - map.width) < 1 &&
            Math.abs(space.height - map.height) < 1)
        )
      },
      null,
      { timeout },
    )
    await page.waitForFunction(() => window.__APP_READY__ === true, null, {
      timeout,
    })
  } catch (error) {
    if (!String(error).includes('Timeout')) throw error
    let snapshot: unknown
    try {
      snapshot = await page.evaluate(() => {
        const now = performance.now()
        const debug = window.__READY_DEBUG__
        const canvas = document.querySelector('canvas')
        return {
          appReady: window.__APP_READY__ ?? false,
          documentHidden: document.hidden,
          url: window.location.href,
          status: document.querySelector('[data-testid="app-status"]')
            ?.textContent,
          canvasReady: canvas?.dataset.ready ?? null,
          canvasMapID: canvas?.dataset.mapId ?? null,
          readyDebug: debug
            ? {
                ...debug,
                frameAgeMs:
                  debug.lastFrameAt === null ? null : now - debug.lastFrameAt,
                loaderIdleMs: now - debug.lastLoaderActiveAt,
              }
            : null,
        }
      })
    } catch {
      snapshot = { unavailable: 'page closed or evaluation failed' }
    }
    throw new Error(
      `App-ready timeout after ${timeout} ms.\n${String(error)}\nDiagnostics: ${JSON.stringify(
        { snapshot, consoleErrors: errors },
        null,
        2,
      )}`,
    )
  }
}

type PieceMatch = {
  inventoryID: string
  q?: number
  r?: number
  altitude?: number
}

/**
 * The uid of a placed piece. Uids are random on every load, so find pieces by
 * what they are and where they sit instead.
 */
export async function findPieceUid(page: Page, match: PieceMatch) {
  const uid = await page.evaluate((m) => {
    const piece = window.__TEST__
      ?.listPieces()
      .find(
        (p) =>
          p.inventoryID === m.inventoryID &&
          (m.q === undefined || p.pieceCoords.q === m.q) &&
          (m.r === undefined || p.pieceCoords.r === m.r) &&
          (m.altitude === undefined || p.altitude === m.altitude),
      )
    return piece?.uid ?? null
  }, match)
  if (!uid) {
    throw new Error(`No placed piece matches ${JSON.stringify(match)}`)
  }
  return uid
}

async function clickCanvasAt(
  page: Page,
  point: { x: number; y: number } | null,
  what: string,
) {
  if (!point) {
    throw new Error(
      `${what} is not on screen (missing, behind the camera, or off the canvas). Move the camera with window.__TEST__.setCamera(...) and try again.`,
    )
  }
  await page.locator('canvas').first().click({ position: point })
}

/** Left-click the top of a placed piece, as a user would. */
export async function clickPiece(page: Page, uid: string) {
  await waitForStillMap(page)
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  await clickCanvasAt(page, point, `Piece ${uid}`)
}

/**
 * Click a piece and check that it is, and stays, selected. If not, the error
 * lists what the page saw: pointer events with their targets, and each change
 * of selection, canvas box, camera and piece position. CI's screenshots and
 * traces aren't always at hand; its log is.
 */
export async function clickPieceAndExpectSelected(page: Page, uid: string) {
  await waitForStillMap(page)
  await page.evaluate((id) => {
    const log: string[] = []
    const note = (text: string) =>
      log.push(`${Math.round(performance.now())} ${text}`)
    const onEvent = (event: Event) => {
      const { clientX, clientY, target } = event as PointerEvent
      note(
        `${event.type} ${Math.round(clientX)},${Math.round(clientY)} on ${
          target instanceof Element
            ? `${target.tagName} ${target.getAttribute('aria-label') ?? ''}`
            : 'window'
        }`,
      )
    }
    const types = ['pointerdown', 'pointerup', 'pointercancel', 'click']
    for (const type of types) window.addEventListener(type, onEvent, true)
    let last = ''
    let frame = 0
    const watch = () => {
      const box = document.querySelector('canvas')?.getBoundingClientRect()
      const now = JSON.stringify({
        selected: window.__TEST__?.snapshot().selectedPieceIDs,
        canvas: box && [box.top, box.width, box.height].map(Math.round),
        piece: window.__TEST__?.screenPosOfPiece(id),
        camera: window.__TEST__?.cameraPose(),
        ready: window.__APP_READY__,
      })
      if (now !== last) note(now)
      last = now
      frame = requestAnimationFrame(watch)
    }
    watch()
    Object.assign(window, {
      __STOP_CLICK_LOG__: () => {
        cancelAnimationFrame(frame)
        for (const type of types) {
          window.removeEventListener(type, onEvent, true)
        }
        return log
      },
    })
  }, uid)
  await clickPiece(page, uid)
  const isSelected = () =>
    page.evaluate(
      (id) => window.__TEST__?.snapshot().selectedPieceIDs.includes(id),
      uid,
    )
  let selected = false
  try {
    await expect.poll(isSelected, { timeout: 10_000 }).toBe(true)
    // Long enough to see a selection that is taken away again
    await page.waitForTimeout(500)
    selected = Boolean(await isSelected())
  } catch {
    // reported below, with the log
  }
  const log = await page.evaluate(() =>
    (
      window as unknown as { __STOP_CLICK_LOG__: () => string[] }
    ).__STOP_CLICK_LOG__(),
  )
  if (!selected) {
    throw new Error(
      `Piece ${uid} is not selected after a click:\n${log.slice(0, 60).join('\n')}`,
    )
  }
}

/** Left-click the top surface of a hex. */
export async function clickHex(
  page: Page,
  hex: { q: number; r: number; altitude: number },
) {
  await waitForAppReady(page)
  const point = await page.evaluate(
    (h) => window.__TEST__?.screenPosOfHex(h) ?? null,
    hex,
  )
  await clickCanvasAt(page, point, `Hex ${JSON.stringify(hex)}`)
}

/**
 * The canvas point of a placed ship's deck section (its own mesh), once the
 * model has rendered it.
 */
async function shipDeckPoint(
  page: Page,
  uid: string,
  section: 'forward' | 'aft',
) {
  await waitForAppReady(page)
  const handle = await page.waitForFunction(
    ({ id, deck }) => window.__TEST__?.screenPosOfShipDeck(id, deck) ?? null,
    { id: uid, deck: section },
  )
  return (await handle.jsonValue()) as { x: number; y: number }
}

/** Move the pointer onto a placed ship's deck section. */
export async function hoverShipDeck(
  page: Page,
  uid: string,
  section: 'forward' | 'aft',
) {
  const point = await toPagePoint(
    page,
    await shipDeckPoint(page, uid, section),
    `Ship ${uid} ${section} deck`,
  )
  await page.mouse.move(point.x, point.y)
}

/** Left-click a placed ship's deck section. */
export async function clickShipDeck(
  page: Page,
  uid: string,
  section: 'forward' | 'aft',
) {
  await clickCanvasAt(
    page,
    await shipDeckPoint(page, uid, section),
    `Ship ${uid} ${section} deck`,
  )
}

/**
 * Pick an option from the open dropdown (a Select such as the graphics tier), then wait until the menu is fully gone. The listbox turns
 * aria-hidden (so "hidden") as soon as the menu starts to close, but its
 * full-screen root and invisible backdrop stay over the canvas through the
 * exit transition. A hover or click made before then lands on that layer and
 * the canvas never sees it (CI traces, 2026-11-11 and 2026-11-13). Use this
 * whenever the test goes on to touch the map.
 */
export async function pickFromMenu(page: Page, name: string | RegExp) {
  await page.getByRole('option', { name }).click()
  await waitForPopupsClosed(page)
}

/**
 * Wait until no dropdown or menu popup is left in the page (MUI's menu root,
 * or the Base UI positioners used by src/components/ui). Their layers can
 * cover the canvas during the closing transition.
 */
export async function waitForPopupsClosed(page: Page) {
  await expect(
    page.locator(
      // Base UI keeps a closed Select's positioner in the page, hidden.
      '.MuiMenu-root, [data-slot="select-positioner"]:not([hidden]), [data-slot="menu-positioner"]:not([hidden])',
    ),
  ).toHaveCount(0)
}

/** Move the pointer to a hex using its projected canvas position. */
export async function hoverHex(
  page: Page,
  hex: { q: number; r: number; altitude: number },
) {
  await waitForAppReady(page)
  const point = await page.evaluate(
    (h) => window.__TEST__?.screenPosOfHex(h) ?? null,
    hex,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!point || !canvas) {
    throw new Error(`Hex ${JSON.stringify(hex)} is not on screen`)
  }
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y)
}

/** A canvas point (from screenPosOf*) in page coordinates, for page.mouse. */
async function toPagePoint(
  page: Page,
  point: { x: number; y: number } | null,
  what: string,
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!point || !canvas) throw new Error(`${what} is not on screen`)
  return { x: canvas.x + point.x, y: canvas.y + point.y }
}

const piecePagePoint = async (page: Page, uid: string) =>
  toPagePoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      uid,
    ),
    `Piece ${uid}`,
  )

const objectiveMarkerPagePoint = async (page: Page, uid: string) =>
  toPagePoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfObjectiveMarker(id) ?? null,
      uid,
    ),
    `Objective marker ${uid}`,
  )

const hexPagePoint = async (
  page: Page,
  hex: { q: number; r: number; altitude: number },
) =>
  toPagePoint(
    page,
    await page.evaluate((h) => window.__TEST__?.screenPosOfHex(h) ?? null, hex),
    `Hex ${JSON.stringify(hex)}`,
  )

const hexEdgePagePoint = async (
  page: Page,
  hex: { q: number; r: number; altitude: number; edge: number },
) =>
  toPagePoint(
    page,
    await page.evaluate(
      (target) => window.__TEST__?.screenPosOfHexEdge(target) ?? null,
      hex,
    ),
    `Edge ${JSON.stringify(hex)}`,
  )

/**
 * Press the left button on a piece and move to a hex in several steps (past
 * the 5 px click tolerance), without releasing. Only an already selected
 * piece starts a drag; on any other the camera orbits, as it does today.
 */
export async function startDrag(
  page: Page,
  uid: string,
  toHex: { q: number; r: number; altitude: number },
  steps = 8,
) {
  await waitForStillMap(page)
  const from = await piecePagePoint(page, uid)
  const to = await hexPagePoint(page, toHex)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    )
  }
}

/** Drag a piece onto a hex and release there (see startDrag). */
export async function dragPiece(
  page: Page,
  uid: string,
  toHex: { q: number; r: number; altitude: number },
  steps = 8,
) {
  await startDrag(page, uid, toHex, steps)
  await page.mouse.up()
}

/** Click or drag a marker at the position exposed by the app test bridge. */
export async function clickObjectiveMarker(page: Page, uid: string) {
  await waitForStillMap(page)
  const point = await objectiveMarkerPagePoint(page, uid)
  await page.mouse.click(point.x, point.y)
}

export async function dragObjectiveMarker(
  page: Page,
  uid: string,
  toHex: { q: number; r: number; altitude: number },
  steps = 8,
) {
  await waitForStillMap(page)
  const from = await objectiveMarkerPagePoint(page, uid)
  const to = await hexPagePoint(page, toHex)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    )
  }
  await page.mouse.up()
}

/** Press and drag a piece to one edge of a hex without releasing. */
export async function startDragToHexEdge(
  page: Page,
  uid: string,
  target: { q: number; r: number; altitude: number; edge: number },
  steps = 8,
) {
  await waitForAppReady(page)
  const from = await piecePagePoint(page, uid)
  const to = await hexEdgePagePoint(page, target)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    )
  }
}

/** Press and drag between model positions reported by the app test bridge. */
export async function startDragToPiece(
  page: Page,
  uid: string,
  targetUID: string,
  steps = 8,
) {
  await waitForAppReady(page)
  const from = await piecePagePoint(page, uid)
  const to = await piecePagePoint(page, targetUID)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    )
  }
}

/** Drag a piece between model positions reported by the app test bridge. */
export async function dragPieceToPiece(
  page: Page,
  uid: string,
  targetUID: string,
  steps = 8,
) {
  await startDragToPiece(page, uid, targetUID, steps)
  await page.mouse.up()
}

/** Set paint controls through the E2E-only setup hook. */
export async function setPen(
  page: Page,
  penMode: string,
  size: number,
  rotation?: number,
  preserveSelection?: boolean,
) {
  // Use the visible stock button for ordinary paint setup. The bridge
  // also supports exact rotations, hidden families and preserved selections.
  if (
    rotation === undefined &&
    !preserveSelection &&
    /^[a-zA-Z0-9_-]+$/.test(penMode)
  ) {
    const id = penMode + (size || '')
    const tile = page.locator(`[data-stock="${id}"]`)
    if ((await tile.isVisible()) && (await tile.isEnabled())) {
      if ((await tile.getAttribute('aria-pressed')) !== 'true')
        await tile.dblclick()
      const paint = page.getByRole('button', { name: 'Paint', exact: true })
      if ((await paint.getAttribute('aria-pressed')) !== 'true')
        await paint.click()
      return
    }
  }
  await page.evaluate(
    ({ mode, pieceSize, penRotation, preserveSelection: preserve }) =>
      window.__TEST__?.setPen(mode, pieceSize, penRotation, preserve),
    {
      mode: penMode,
      pieceSize: size,
      penRotation: rotation,
      preserveSelection,
    },
  )
}

export async function saveEvidence(
  page: Page,
  name: string,
  options?: Omit<NonNullable<Parameters<Page['screenshot']>[0]>, 'path'>,
) {
  if (process.env.E2E_EVIDENCE !== '1') return
  await mkdir('docs/evidence', { recursive: true })
  await page.screenshot({
    ...options,
    path: `docs/evidence/${name}.png`,
  })
}

export async function saveLocatorEvidence(locator: Locator, name: string) {
  if (process.env.E2E_EVIDENCE !== '1') return
  await mkdir('docs/evidence', { recursive: true })
  await locator.screenshot({ path: `docs/evidence/${name}.png` })
}

export async function saveSvgEvidence(
  locator: Locator,
  name: string,
  scale = 2,
) {
  if (process.env.E2E_EVIDENCE !== '1') return
  await mkdir('docs/evidence', { recursive: true })
  const png = await locator.evaluate(
    async (element: SVGGraphicsElement, scale: number) => {
      const bounds = element.getBBox()
      const width = Math.ceil(bounds.width * scale)
      const height = Math.ceil(bounds.height * scale)
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      svg.setAttribute('width', String(width))
      svg.setAttribute('height', String(height))
      svg.setAttribute(
        'viewBox',
        `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`,
      )
      svg.appendChild(element.cloneNode(true))
      const blob = new Blob([new XMLSerializer().serializeToString(svg)], {
        type: 'image/svg+xml',
      })
      const url = URL.createObjectURL(blob)
      const image = new Image()
      image.src = url
      await image.decode()
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Unable to rasterize the SVG piece key')
      context.fillStyle = 'white'
      context.fillRect(0, 0, width, height)
      context.drawImage(image, 0, 0, width, height)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    scale,
  )
  await writeFile(`docs/evidence/${name}.png`, Buffer.from(png, 'base64'))
}

export const test = base.extend({
  // Every test starts on the fixture map, loaded and ready.
  page: async ({ page }, use) => {
    capturePageErrors(page)
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await use(page)
  },
})

export { expect }

/**
 * Records every frame's turn animations, starting now. A turn lasts about
 * 150 ms, which polling from the test can miss on a slow machine. Call the
 * returned function to get everything seen so far.
 */
export async function recordRotationPresentations(page: Page) {
  await page.evaluate(() => {
    const recorder = window as unknown as {
      __rotationFrames?: ReturnType<
        NonNullable<typeof window.__TEST__>['rotationPresentations']
      >
    }
    const isRunning = recorder.__rotationFrames !== undefined
    recorder.__rotationFrames = []
    if (isRunning) return
    const record = () => {
      recorder.__rotationFrames?.push(
        ...(window.__TEST__?.rotationPresentations() ?? []),
      )
      requestAnimationFrame(record)
    }
    requestAnimationFrame(record)
  })
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __rotationFrames?: ReturnType<
              NonNullable<typeof window.__TEST__>['rotationPresentations']
            >
          }
        ).__rotationFrames ?? [],
    )
}

/**
 * Waits until the map has kept its size and place for 300 ms. On phones the
 * dock changes height with the piece, which resizes the map a moment later;
 * a point read before that is stale.
 */
export async function waitForStillMap(page: Page) {
  await waitForAppReady(page)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = ''
        let since = performance.now()
        const check = () => {
          const box = document
            .querySelector('canvas[data-engine]')
            ?.getBoundingClientRect()
          const now = JSON.stringify([
            box && [box.top, box.left, box.width, box.height],
            window.__TEST__?.screenPosOfHex({ q: 0, r: 0, altitude: 0 }),
          ])
          if (now !== last) {
            last = now
            since = performance.now()
          }
          if (performance.now() - since >= 300) resolve()
          else requestAnimationFrame(check)
        }
        check()
      }),
  )
}

export async function waitForStillCamera(page: Page) {
  return page.evaluate(
    () =>
      new Promise<ReturnType<NonNullable<Window['__TEST__']>['cameraPose']>>(
        (resolve) => {
          let previous = ''
          let stillFrames = 0
          const check = () => {
            const pose = window.__TEST__?.cameraPose() ?? null
            const current = JSON.stringify(pose)
            stillFrames = current === previous ? stillFrames + 1 : 0
            previous = current
            if (stillFrames >= 10) resolve(pose)
            else requestAnimationFrame(check)
          }
          requestAnimationFrame(check)
        },
      ),
  )
}

/**
 * Look straight down at the whole map. The 3D view first opens tilted; a spec
 * that needs to reach pieces and hexes from above asks for that here.
 */
export async function viewFromAbove(page: Page) {
  await waitForStillCamera(page)
  await page
    .getByRole('button', { name: /^Zoom to map/ })
    .first()
    .click()
  await page.mouse.move(0, 0)
  await waitForStillCamera(page)
  await waitForStillMap(page)
}
