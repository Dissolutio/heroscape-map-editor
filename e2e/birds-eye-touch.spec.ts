import {
  expect,
  findPieceUid,
  FIXTURE_URL,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'
import { FIXTURE_HEX_MAP } from './fixture-map'
import { openSettingsTab } from './settings'

const viewedLevelMaps = [
  { name: 'fixed', map: FIXTURE_HEX_MAP },
  {
    name: 'infinite',
    map: {
      ...FIXTURE_HEX_MAP,
      id: 'e2e-birds-eye-infinite-touch',
      shape: 'infinite',
    },
  },
] as const

async function viewLevel(page: import('@playwright/test').Page, level: number) {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)

  const viewingLevel = () =>
    page.evaluate(() => window.__TEST__?.snapshot().viewingLevel)
  while (((await viewingLevel()) ?? 0) > level)
    await page.keyboard.press('PageDown')
  while (((await viewingLevel()) ?? 0) < level)
    await page.keyboard.press('PageUp')
  await expect.poll(viewingLevel).toBe(level)
}

async function unlockCamera(page: import('@playwright/test').Page) {
  const unlock = page.getByRole('button', { name: 'Unlock camera' })
  if (!(await unlock.isVisible())) return
  await unlock.click()
  await page.keyboard.press('Escape')
}

for (const mapType of viewedLevelMaps) {
  for (const look of ['Models', 'Flat tiles'] as const) {
    test(`touch only interacts with the viewed Bird’s-eye level (${mapType.name}, ${look})`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        baseURL: 'http://localhost:5173',
        hasTouch: true,
        isMobile: true,
        viewport: { width: 390, height: 844 },
      })
      const page = await context.newPage()
      try {
        await page.goto(
          mapUrl(mapType.map, [
            '0~0~2~0~r1',
            '0~2~2~0~g1',
            '1~2~2~0~r1',
            '0~4~2~0~g1',
            '1~4~2~0~g1',
            '2~4~2~0~r1',
          ]),
        )
        await waitForAppReady(page)
        const settings = await openSettingsTab(page, '3D View')
        await settings.getByRole('combobox', { name: 'Camera mode' }).click()
        await page.getByRole('option', { name: "Bird's eye" }).click()
        if (look === 'Flat tiles') {
          await settings
            .getByRole('combobox', { name: "Bird's eye look" })
            .click()
          await page.getByRole('option', { name: 'Flat tiles' }).click()
        }
        await settings
          .getByRole('checkbox', { name: 'Show higher levels (onion skin)' })
          .check()
        await settings.getByRole('button', { name: 'Close settings' }).click()
        await waitForAppReady(page)

        const level = () =>
          page.evaluate(() => window.__TEST__?.snapshot().viewingLevel)
        while (((await level()) ?? 0) > 2) await page.keyboard.press('PageDown')
        while (((await level()) ?? 0) < 2) await page.keyboard.press('PageUp')
        await expect.poll(level).toBe(2)
        await waitForAppReady(page)

        const tapAt = async (point: { x: number; y: number } | null) => {
          const bounds = await page.locator('canvas').first().boundingBox()
          if (!point || !bounds)
            throw new Error('Touch target is not on screen')
          const cdp = await context.newCDPSession(page)
          const x = bounds.x + point.x
          const y = bounds.y + point.y
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x, y, id: 1 }],
          })
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
          })
          await cdp.detach()
        }
        const tapPiece = async (uid: string) => {
          const point = await page.evaluate(
            (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
            uid,
          )
          await tapAt(point)
        }
        const lower = await findPieceUid(page, {
          inventoryID: 'r1',
          q: 0,
          r: 2,
        })
        const current = await findPieceUid(page, {
          inventoryID: 'r1',
          q: 2,
          r: 2,
          altitude: 1,
        })
        const higher = await findPieceUid(page, {
          inventoryID: 'r1',
          q: 4,
          r: 2,
          altitude: 2,
        })
        await setPen(page, 'select', 0)
        await tapPiece(lower)
        await tapPiece(higher)
        const selectedAfterHiddenTaps = await page.evaluate(
          () => window.__TEST__?.snapshot().selectedPieceIDs ?? [],
        )
        expect(selectedAfterHiddenTaps).not.toContain(lower)
        expect(selectedAfterHiddenTaps).not.toContain(higher)

        await setPen(page, 's', 1)
        await waitForStillMap(page)
        const countBefore = await page.evaluate(
          () => window.__TEST__?.snapshot().pieceCount,
        )
        await tapPiece(current)
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
          )
          .toContain(current)
        expect(
          await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
        ).toBe(countBefore)

        const emptyPoint = await page.evaluate(
          () =>
            window.__TEST__?.screenPosOfHex({
              q: 0,
              r: 2,
              altitude: 1,
            }) ?? null,
        )
        await tapAt(emptyPoint)
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
          )
          .toBe((countBefore ?? 0) + 1)
        expect(
          await page.evaluate(
            () =>
              window.__TEST__
                ?.listPieces()
                .find(
                  (piece) =>
                    piece.inventoryID === 's1' &&
                    piece.pieceCoords.q === 0 &&
                    piece.pieceCoords.r === 2,
                )?.altitude,
          ),
        ).toBe(1)
      } finally {
        await context.close()
      }
    })
  }
}

test('phone touch pans and pinches without placing a piece', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })

  const page = await context.newPage()
  try {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    const settings = await openSettingsTab(page, '3D View')
    await expect(
      settings.getByRole('combobox', { name: 'Camera mode' }),
    ).toContainText("Bird's eye")
    await settings.getByRole('combobox', { name: 'Camera mode' }).click()
    await page.getByRole('option', { name: 'Free camera' }).click()
    await page.reload()
    await waitForAppReady(page)
    const restoredSettings = await openSettingsTab(page, '3D View')
    await expect(
      restoredSettings.getByRole('combobox', { name: 'Camera mode' }),
    ).toContainText('Free camera')
    await restoredSettings
      .getByRole('combobox', { name: 'Camera mode' })
      .click()
    await page.getByRole('option', { name: "Bird's eye" }).click()
    await restoredSettings
      .getByRole('button', { name: 'Close settings' })
      .click()
    await waitForAppReady(page)
    await unlockCamera(page)
    await setPen(page, 'gn', 1)
    const point = await page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 1, r: 1, altitude: 0 }) ?? null,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    const countBeforeTap = await page.evaluate(
      () => window.__TEST__?.snapshot().pieceCount,
    )
    if (!bounds || !point || countBeforeTap === undefined)
      throw new Error('Touch target unavailable')
    const x = bounds.x + point.x
    const y = bounds.y + point.y
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
      .toBe(countBeforeTap + 1)
    const before = await page.evaluate(() => ({
      camera: window.__TEST__?.cameraPose(),
      count: window.__TEST__?.snapshot().pieceCount,
    }))
    if (!before.camera) throw new Error('Camera pose unavailable')
    await page.keyboard.press('Escape')
    // The new piece is selected, so a finger on it would drag it. Pan and
    // pinch from empty table instead.
    const emptyPoint = await page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 1, r: 4, altitude: 0 }) ?? null,
    )
    if (!emptyPoint) throw new Error('Empty table is not on screen')
    const panX = bounds.x + emptyPoint.x
    const panY = bounds.y + emptyPoint.y
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: panX, y: panY, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: panX + 50, y: panY + 30, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__TEST__?.cameraPose()))?.target,
      )
      .not.toEqual(before.camera.target)
    await waitForAppReady(page)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(before.count)
    const moved = await page.evaluate(() => window.__TEST__?.cameraPose())
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: panX - 25, y: panY, id: 1 },
        { x: panX + 25, y: panY, id: 2 },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: panX - 70, y: panY, id: 1 },
        { x: panX + 25, y: panY, id: 2 },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__TEST__?.cameraPose()))?.zoom,
      )
      .not.toBe(moved?.zoom)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(before.count)
  } finally {
    await context.close()
  }
})

for (const cameraMode of ['birdsEye', 'free'] as const) {
  test(`phone camera lock blocks touch pan and pinch in ${cameraMode}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      baseURL: 'http://localhost:5173',
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    })
    const page = await context.newPage()
    try {
      await page.goto(FIXTURE_URL)
      await waitForAppReady(page)
      const settings = await openSettingsTab(page, '3D View')
      await settings.getByRole('combobox', { name: 'Camera mode' }).click()
      await page
        .getByRole('option', {
          name: cameraMode === 'birdsEye' ? "Bird's eye" : 'Free camera',
        })
        .click()
      await settings.getByRole('button', { name: 'Close settings' }).click()
      await waitForAppReady(page)
      await setPen(page, 'select', 0)

      const before = await page.evaluate(
        () => window.__TEST__?.cameraPose() ?? null,
      )
      const bounds = await page.locator('canvas').first().boundingBox()
      const point = await page.evaluate(
        () =>
          window.__TEST__?.screenPosOfHex({ q: 1, r: 4, altitude: 0 }) ?? null,
      )
      if (!before || !bounds || !point)
        throw new Error('Locked camera touch target unavailable')
      const centerX = bounds.x + point.x
      const centerY = bounds.y + point.y
      const cdp = await context.newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: centerX, y: centerY, id: 1 }],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: centerX + 60, y: centerY + 35, id: 1 }],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: centerX - 30, y: centerY, id: 1 },
          { x: centerX + 30, y: centerY, id: 2 },
        ],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: centerX - 80, y: centerY, id: 1 },
          { x: centerX + 30, y: centerY, id: 2 },
        ],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await expect
        .poll(() => page.evaluate(() => window.__TEST__?.cameraPose() ?? null))
        .toEqual(before)
      await expect(
        page.getByText('The camera is locked. Tap the lock to move it.'),
      ).toBeVisible()

      await page.getByRole('button', { name: 'Unlock camera' }).click()
      await page.keyboard.press('Escape')
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: centerX - 30, y: centerY, id: 1 },
          { x: centerX + 30, y: centerY, id: 2 },
        ],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: centerX - 80, y: centerY, id: 1 },
          { x: centerX + 30, y: centerY, id: 2 },
        ],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await expect
        .poll(async () =>
          page.evaluate(() => window.__TEST__?.cameraPose() ?? null),
        )
        .not.toEqual(before)
      await cdp.detach()
    } finally {
      await context.close()
    }
  })
}

for (const cameraMode of ['birdsEye', 'free'] as const) {
  test(`phone pinch zoom tracks finger distance in ${cameraMode}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      baseURL: 'http://localhost:5173',
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    })
    const page = await context.newPage()
    try {
      await page.goto(FIXTURE_URL)
      await waitForAppReady(page)
      const settings = await openSettingsTab(page, '3D View')
      await settings.getByRole('combobox', { name: 'Camera mode' }).click()
      await page
        .getByRole('option', {
          name: cameraMode === 'birdsEye' ? "Bird's eye" : 'Free camera',
        })
        .click()
      await settings.getByRole('button', { name: 'Close settings' }).click()
      await waitForAppReady(page)
      await unlockCamera(page)

      const bounds = await page.locator('canvas').first().boundingBox()
      const point = await page.evaluate(
        () =>
          window.__TEST__?.screenPosOfHex({ q: 1, r: 4, altitude: 0 }) ?? null,
      )
      const before = await page.evaluate(() => window.__TEST__?.cameraPose())
      const isOrthoCamera =
        cameraMode === 'birdsEye' ||
        (await page.evaluate(
          () => window.__TEST__?.snapshot().isOrthoCam ?? false,
        ))
      const countBefore = await page.evaluate(
        () => window.__TEST__?.snapshot().pieceCount,
      )
      if (!bounds || !point || !before || countBefore === undefined)
        throw new Error('Pinch target unavailable')

      const centerX = bounds.x + point.x
      const centerY = bounds.y + point.y
      const cdp = await context.newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: centerX - 30, y: centerY, id: 1 },
          { x: centerX + 30, y: centerY, id: 2 },
        ],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: centerX - 90, y: centerY, id: 1 },
          { x: centerX + 30, y: centerY, id: 2 },
        ],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })

      const radius = (pose: typeof before) =>
        pose
          ? Math.hypot(
              pose.position[0] - pose.target[0],
              pose.position[1] - pose.target[1],
              pose.position[2] - pose.target[2],
            )
          : 0
      const magnification = async () => {
        const after = await page.evaluate(
          () => window.__TEST__?.cameraPose() ?? null,
        )
        if (!after) return 0
        return isOrthoCamera
          ? after.zoom / before.zoom
          : radius(before) / radius(after)
      }
      await expect.poll(magnification).toBeGreaterThan(1.8)
      expect(await magnification()).toBeLessThan(2.2)
      expect(
        await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
      ).toBe(countBefore)
      await cdp.detach()
    } finally {
      await context.close()
    }
  })
}

test('a second finger turns a selected piece without dropping until release', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  try {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await viewLevel(page, 1)
    await setPen(page, 'select', 0)
    await waitForStillMap(page)
    const uid = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 0,
      r: 2,
    })
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      uid,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    if (!point || !bounds) throw new Error('Touch target unavailable')
    const x = bounds.x + point.x
    const y = bounds.y + point.y
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(uid)
    const before = await page.evaluate(
      (pieceUID) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === pieceUID),
      uid,
    )
    const countBefore = await page.evaluate(
      () => window.__TEST__?.snapshot().pieceCount,
    )
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y + 64, id: 1 }],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag?.state))
      .toBe('dragging')
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x, y: y + 64, id: 1 },
        { x: x + 60, y, id: 2 },
      ],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag))
      .toMatchObject({ state: 'dragging' })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(() =>
        page.evaluate(
          (pieceUID) =>
            window.__TEST__
              ?.listPieces()
              .find((piece) => piece.uid === pieceUID),
          uid,
        ),
      )
      .toMatchObject({
        pieceCoords: before?.pieceCoords,
        altitude: before?.altitude,
        rotation: ((before?.rotation ?? 0) + 1) % 6,
      })
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().drag),
    ).toBeNull()

    await unlockCamera(page)
    const emptyPoint = await page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({
          q: 1,
          r: 1,
          altitude: 0,
        }) ?? null,
    )
    const cameraBeforePan = await page.evaluate(() =>
      window.__TEST__?.cameraPose(),
    )
    if (!emptyPoint || !cameraBeforePan)
      throw new Error('Pan target unavailable')
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        {
          x: bounds.x + emptyPoint.x,
          y: bounds.y + emptyPoint.y,
          id: 1,
        },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: bounds.x + emptyPoint.x + 30,
          y: bounds.y + emptyPoint.y + 20,
          id: 1,
        },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__TEST__?.cameraPose()))?.target,
      )
      .not.toEqual(cameraBeforePan.target)
  } finally {
    await context.close()
  }
})

test('movement and pointer cancellation cancel a long press without painting', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  try {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setPen(page, 'gn', 1)
    const uid = await findPieceUid(page, {
      inventoryID: 'r1',
      q: 1,
      r: 2,
      altitude: 1,
    })
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      uid,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    const countBefore = await page.evaluate(
      () => window.__TEST__?.snapshot().pieceCount,
    )
    if (!point || !bounds || countBefore === undefined)
      throw new Error('Touch target unavailable')
    const x = bounds.x + point.x
    const y = bounds.y + point.y
    const cdp = await context.newCDPSession(page)
    const menu = page.getByRole('menu', {
      name: 'Piece selection actions',
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 20, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(menu).toBeHidden()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)

    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchCancel',
      touchPoints: [],
    })
    await expect(menu).toBeHidden()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)

    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x, y, id: 1 },
        { x: x + 40, y, id: 2 },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(menu).toBeHidden()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)
  } finally {
    await context.close()
  }
})

test('long-pressing a piece opens its selection actions', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  try {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await viewLevel(page, 1)
    await setPen(page, 'select', 0)
    const uid = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 0,
      r: 2,
    })
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      uid,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    if (!point || !bounds) throw new Error('Touch target unavailable')
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: bounds.x + point.x, y: bounds.y + point.y, id: 1 }],
    })
    const menu = page.getByRole('menu', {
      name: 'Piece selection actions',
    })
    await expect(menu).toBeHidden()
    await page.waitForTimeout(600)
    await expect(menu).toBeHidden()
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(menu).toBeVisible()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    ).toContain(uid)
    await menu
      .getByRole('menuitem', { name: 'Select same type', exact: true })
      .click()
    await expect(menu).toBeHidden()
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(uid)
  } finally {
    await context.close()
  }
})
