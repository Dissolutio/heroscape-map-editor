import { openSettingsTab } from './settings'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import {
  FIXTURE_URL,
  clickHex,
  clickPiece,
  dragPiece,
  expect,
  findPieceUid,
  hoverHex,
  mapUrl,
  pickFromMenu,
  saveEvidence,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'

// Settings stays open beside the map while these tests sample the canvas.
// At 1280 px the dock and Settings leave the canvas about 645 px wide; 1600 px
// gives it roughly the width it had before the redesign.
test.use({ viewport: { width: 1600, height: 720 } })

const HIVE_FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  '0~0~0~0~h',
])
const EVERGREEN_FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  '0~0~0~0~tr10',
  '0~5~0~0~tr11',
  '0~-3~5~0~tr12',
  '0~2~5~0~tr15',
])
const ROAD_WALL_FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  '0~2~4~0~rw',
])

const RUINS_FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  '0~3~0~0~rs2',
  '0~0~5~0~rs3',
])

const EVERGREEN_PIECES = [
  { inventoryID: 'tr10', q: 0, r: 0 },
  { inventoryID: 'tr11', q: 5, r: 0 },
  { inventoryID: 'tr12', q: -3, r: 5 },
  { inventoryID: 'tr15', q: 2, r: 5 },
]

const MARVEL_RUIN_PIECES = [
  {
    inventoryID: 'rm',
    q: 0,
    r: 0,
    parts: [
      'MarvelRuinLeft',
      'MarvelRuinFront',
      'MarvelRuinBack',
      'MarvelRuinUpperFloor',
    ],
  },
  {
    inventoryID: 'rmb',
    q: 4,
    r: 0,
    parts: [
      'MarvelRuinLeft',
      'MarvelRuinFrontBroken',
      'MarvelRuinBackBroken',
      'MarvelRuinUpperFloor',
    ],
  },
  {
    inventoryID: 'rmn',
    q: -2,
    r: 5,
    parts: ['MarvelRuinLeft', 'MarvelRuinFront', 'MarvelRuinBack'],
  },
  {
    inventoryID: 'rmnb',
    q: 3,
    r: 5,
    parts: ['MarvelRuinLeft', 'MarvelRuinFrontBroken', 'MarvelRuinBackBroken'],
  },
] as const
const PALM_PIECES = [
  { inventoryID: 'tp14', q: 0, r: 0 },
  { inventoryID: 'lp13', q: 3, r: 0 },
] as const
const PALM_FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  '0~0~0~0~tp14',
  '0~3~0~0~lp13',
])
const MARVEL_RUIN_FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  ...MARVEL_RUIN_PIECES.map(
    ({ inventoryID, q, r }) => `0~${q}~${r}~0~${inventoryID}`,
  ),
])

test('Marvel Ruins render their parts and stay selectable by graphics tier', async ({
  page,
}) => {
  await page.goto(MARVEL_RUIN_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  await graphics.click()
  await pickFromMenu(page, 'Low (classic look)')
  const ruinUIDs = await Promise.all(
    MARVEL_RUIN_PIECES.map((piece) => findPieceUid(page, piece)),
  )
  const tiers = [
    { label: 'Low (classic look)', hasMap: false },
    { label: 'Medium (diffuse textures)', hasMap: true },
    { label: 'High (PBR textures)', hasMap: true },
  ]

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().marvelRuinMaterials),
      )
      .toEqual(
        expect.arrayContaining(
          MARVEL_RUIN_PIECES.flatMap(({ parts }, index) =>
            parts.map((part) =>
              expect.objectContaining({
                uid: ruinUIDs[index],
                part,
                hasMap: tier.hasMap,
              }),
            ),
          ),
        ),
      )

    for (const uid of ruinUIDs) {
      await page.mouse.move(0, 0)
      const alreadySelected = await page.evaluate(
        (id) =>
          window.__TEST__?.snapshot().selectedPieceIDs.includes(id) ?? false,
        uid,
      )
      if (alreadySelected) await clickPiece(page, uid)
      await clickPiece(page, uid)
      await expect
        .poll(async () =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toContain(uid)
    }
  }
})

test('the Marro Hive stays selectable and uses texture maps by graphics tier', async ({
  page,
}) => {
  await page.goto(HIVE_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  const hiveUID = await findPieceUid(page, {
    inventoryID: 'h',
    q: 0,
    r: 0,
  })
  const tiers = [
    { label: 'Low (classic look)', hasMap: false },
    { label: 'Medium (diffuse textures)', hasMap: true },
    { label: 'High (PBR textures)', hasMap: true },
  ]

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    await expect
      .poll(async () =>
        page.evaluate(
          (uid) =>
            window.__TEST__
              ?.snapshot()
              .marroHiveMaterials.find((material) => material.uid === uid) ??
            null,
          hiveUID,
        ),
      )
      .toMatchObject({ hasMap: tier.hasMap })

    await page.mouse.move(10, 700)
    const selected = await page.evaluate(
      (uid) =>
        window.__TEST__?.snapshot().selectedPieceIDs.includes(uid) ?? false,
      hiveUID,
    )
    if (selected) await clickPiece(page, hiveUID)
    await clickPiece(page, hiveUID)
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(hiveUID)
  }
})

test('evergreen trees stay selectable and use texture maps by graphics tier', async ({
  page,
}) => {
  await page.goto(EVERGREEN_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  await graphics.click()
  await pickFromMenu(page, 'Low (classic look)')
  const treeUIDs = await Promise.all(
    EVERGREEN_PIECES.map((piece) => findPieceUid(page, piece)),
  )
  const tiers = [
    { label: 'Low (classic look)', hasTreeMaps: false },
    { label: 'Medium (diffuse textures)', hasTreeMaps: true },
    { label: 'High (PBR textures)', hasTreeMaps: true },
  ]

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().evergreenTreeMaterials),
      )
      .toEqual(
        expect.arrayContaining(
          treeUIDs.flatMap((uid, index) =>
            (index === treeUIDs.length - 1
              ? ['tree', 'boulders', 'base']
              : ['tree']
            ).map((part) =>
              expect.objectContaining({
                uid,
                part,
                hasMap:
                  tier.hasTreeMaps && (part === 'tree' || part === 'boulders'),
              }),
            ),
          ),
        ),
      )

    for (const uid of treeUIDs) {
      await page.mouse.move(0, 0)
      const alreadySelected = await page.evaluate(
        (id) =>
          window.__TEST__?.snapshot().selectedPieceIDs.includes(id) ?? false,
        uid,
      )
      if (alreadySelected) await clickPiece(page, uid)
      await clickPiece(page, uid)
      await expect
        .poll(async () =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toContain(uid)
    }
  }
})

test('the Stone Wall stays selectable and uses texture maps by graphics tier', async ({
  page,
}) => {
  await page.goto(ROAD_WALL_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  await graphics.click()
  await pickFromMenu(page, 'Low (classic look)')
  const roadWallUID = await findPieceUid(page, {
    inventoryID: 'rw',
    q: 2,
    r: 4,
  })
  const tiers = [
    { label: 'Low (classic look)', hasMap: false },
    { label: 'Medium (diffuse textures)', hasMap: true },
    { label: 'High (PBR textures)', hasMap: true },
  ]

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().roadWallMaterials),
      )
      .toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            uid: roadWallUID,
            part: 'wall',
            hasMap: tier.hasMap,
          }),
          expect.objectContaining({
            uid: roadWallUID,
            part: 'road',
            hasMap: tier.hasMap,
          }),
        ]),
      )

    await page.mouse.move(0, 0)
    const alreadySelected = await page.evaluate(
      (uid) =>
        window.__TEST__?.snapshot().selectedPieceIDs.includes(uid) ?? false,
      roadWallUID,
    )
    if (alreadySelected) await clickPiece(page, roadWallUID)
    await clickPiece(page, roadWallUID)
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(roadWallUID)
  }
})

test('Ruins 2 and 3 stay selectable and use texture maps by graphics tier', async ({
  page,
}) => {
  await page.goto(RUINS_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  const cameraTarget = await page.evaluate(
    () => window.__TEST__?.cameraPose()?.target ?? null,
  )
  if (cameraTarget) {
    await page.evaluate(
      async (target) =>
        window.__TEST__?.setCamera(
          [target[0] + 6, target[1] + 8, target[2] + 8],
          target,
        ),
      cameraTarget,
    )
    await waitForAppReady(page)
  }

  const graphics = page.getByTestId('graphics-tier-select')
  await graphics.click()
  await pickFromMenu(page, 'Low (classic look)')
  const ruins = [
    { inventoryID: 'rs2', q: 3, r: 0 },
    { inventoryID: 'rs3', q: 0, r: 5 },
  ]
  const ruinUIDs = await Promise.all(
    ruins.map((piece) => findPieceUid(page, piece)),
  )
  const tiers = [
    { label: 'Low (classic look)', hasMaps: false },
    { label: 'Medium (diffuse textures)', hasMaps: true },
    { label: 'High (PBR textures)', hasMaps: true },
  ]

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().ruinsMaterials),
      )
      .toEqual(
        expect.arrayContaining(
          ruinUIDs.flatMap((uid) =>
            (['face', 'columns'] as const).map((part) =>
              expect.objectContaining({
                uid,
                part,
                hasMap: tier.hasMaps,
              }),
            ),
          ),
        ),
      )

    for (const uid of ruinUIDs) {
      await page.mouse.move(0, 0)
      const alreadySelected = await page.evaluate(
        (id) =>
          window.__TEST__?.snapshot().selectedPieceIDs.includes(id) ?? false,
        uid,
      )
      if (alreadySelected) await clickPiece(page, uid)
      await clickPiece(page, uid)
      await expect
        .poll(async () =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toContain(uid)
    }
  }
})

test('graphics tier loads Medium textures and returns to the classic Low renderer', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('legacy')
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  const lookSettings = page.getByRole('button', { name: '3D look...' })
  await expect(graphics).toBeVisible()
  await expect(lookSettings).toHaveCount(0)
  await page.getByText('Graphics', { exact: true }).hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    'Low uses the classic look with no textures. Medium uses diffuse textures. High adds PBR normal and ORM maps, enables lights and shadows, and uses alternate cap images.',
  )
  await page.mouse.move(0, 0)
  await expect(page.getByRole('tooltip')).toBeHidden()
  await graphics.click()
  await pickFromMenu(page, 'Medium (diffuse textures)')
  await expect(page.getByTestId('graphics-texture-status')).toHaveText(
    'Textures ready',
  )
  await expect(lookSettings).toBeVisible()
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('per-hex')
  await lookSettings.click()
  const lookDialog = page.getByRole('dialog', { name: '3D look settings' })
  await expect(lookDialog).toBeVisible()

  await graphics.click()
  await pickFromMenu(page, 'Low (classic look)')
  await expect(graphics).toContainText('Low (classic look)')
  await expect(lookSettings).toHaveCount(0)
  await expect(lookDialog).toBeHidden()
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('legacy')
  await expect(page.getByTestId('graphics-texture-status')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('hover, paint, select, and drag work in every graphics tier', async ({
  page,
}) => {
  const shadowWarnings: string[] = []
  page.on('console', (message) => {
    const text = message.text()
    if (
      text.includes('Cannot update a component') ||
      text.includes('PCFSoftShadowMap')
    ) {
      shadowWarnings.push(text)
    }
  })

  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  const graphics = page.getByTestId('graphics-tier-select')
  const rockUID = await findPieceUid(page, { inventoryID: 'r1' })
  let rockHex = { q: 1, r: 2, altitude: 1 }

  const tiers = [
    {
      label: 'Low (classic look)',
      renderer: 'legacy',
      paintHex: { q: 0, r: 0, altitude: 0 },
      dragHex: { q: 2, r: 2, altitude: 1 },
    },
    {
      label: 'Medium (diffuse textures)',
      renderer: 'per-hex',
      paintHex: { q: 1, r: 0, altitude: 0 },
      dragHex: { q: 1, r: 2, altitude: 1 },
    },
    {
      label: 'High (PBR textures)',
      renderer: 'per-hex',
      paintHex: { q: 2, r: 0, altitude: 0 },
      dragHex: { q: 2, r: 2, altitude: 1 },
    },
  ] as const

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
      )
      .toBe(tier.renderer)
    if (index > 0) {
      await expect
        .poll(async () =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toEqual([])
    }

    await hoverHex(page, rockHex)
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().hoveredPieceID),
      )
      .toBe(rockUID)
    await clickPiece(page, rockUID)
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([rockUID])

    await dragPiece(page, rockUID, tier.dragHex)
    await expect
      .poll(async () =>
        page.evaluate(
          (uid) =>
            window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
              ?.pieceCoords,
          rockUID,
        ),
      )
      .toMatchObject({ q: tier.dragHex.q, r: tier.dragHex.r })
    rockHex = tier.dragHex

    await setPen(page, 'gn', 1)
    await clickHex(page, tier.paintHex)
    await expect
      .poll(async () =>
        page.evaluate(
          ({ paintHex }) =>
            window.__TEST__
              ?.listPieces()
              .some(
                (piece) =>
                  piece.inventoryID === 'gn1' &&
                  piece.pieceCoords.q === paintHex.q &&
                  piece.pieceCoords.r === paintHex.r,
              ),
          { paintHex: tier.paintHex },
        ),
      )
      .toBe(true)
    await setPen(page, 'select', 1)
  }

  expect(shadowWarnings).toEqual([])
})

test('picture-only High restores the previous graphics and lighting settings', async ({
  page,
}) => {
  await page.goto(HIVE_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  const hiveUID = await findPieceUid(page, {
    inventoryID: 'h',
    q: 0,
    r: 0,
  })
  await expect
    .poll(async () =>
      page.evaluate(
        (uid) =>
          window.__TEST__
            ?.snapshot()
            .marroHiveMaterials.find((material) => material.uid === uid) ??
          null,
        hiveUID,
      ),
    )
    .toMatchObject({ hasMap: false })
  await page.getByRole('button', { name: 'Take map picture' }).click()

  const pictureHigh = page.getByRole('checkbox', {
    name: 'High Quality graphics by default',
  })
  await expect(pictureHigh).toBeVisible()
  await pictureHigh.check()
  // Move the pointer off the checkbox so its tooltip cannot cover the button.
  await page.mouse.move(0, 0)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await page.getByRole('button', { name: 'Take picture', exact: true }).click()

  const cropDialog = page.getByRole('dialog', { name: 'Crop map picture' })
  await expect(cropDialog).toBeVisible({ timeout: 60_000 })
  await cropDialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(cropDialog).toBeHidden()
  await expect(page.getByTestId('graphics-tier-select')).toContainText(
    'Low (classic look)',
  )
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('legacy')
  await expect(
    page.getByRole('checkbox', { name: 'Render Lights and Shadows' }),
  ).toBeChecked()
  await expect(pictureHigh).toBeChecked()
})

test('lights default on at every tier and a later opt-out persists', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const lights = page.getByRole('checkbox', {
    name: 'Render Lights and Shadows',
  })
  await expect(lights).toBeChecked()
  const bounds = await page
    .locator('canvas[data-engine]')
    .getAttribute('data-shadow-camera-bounds')
  expect(bounds).not.toBeNull()
  expect(JSON.parse(bounds ?? '{}')).toMatchObject({
    left: expect.any(Number),
    right: expect.any(Number),
    top: expect.any(Number),
    bottom: expect.any(Number),
    near: expect.any(Number),
    far: expect.any(Number),
  })

  const graphics = page.getByTestId('graphics-tier-select')
  for (const tier of [
    'Medium (diffuse textures)',
    'High (PBR textures)',
    'Low (classic look)',
  ]) {
    await graphics.click()
    await pickFromMenu(page, tier)
    if (tier !== 'Low (classic look)') {
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }
    await expect(lights).toBeChecked()
  }

  await lights.uncheck()
  await expect(lights).not.toBeChecked()
  await expect
    .poll(() =>
      page.evaluate(() => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        return settings.values?.isLightsAndShadowsRender
      }),
    )
    .toBe(false)
  await page.reload()
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  await expect(lights).not.toBeChecked()
})

test('tree placement previews render transparently in every graphics tier', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  const lights = page.getByRole('checkbox', {
    name: 'Render Lights and Shadows',
  })
  const tiers = [
    { label: 'Low (classic look)', hasMap: false },
    { label: 'Medium (diffuse textures)', hasMap: true },
    { label: 'High (PBR textures)', hasMap: true },
  ]
  const chooseTier = async (label: string) => {
    await graphics.click()
    await pickFromMenu(page, label)
  }

  await chooseTier(tiers[0].label)

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await chooseTier(tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    for (const size of [1, 4]) {
      await setPen(page, 'tr10', size)
      await hoverHex(page, { q: 0, r: 0, altitude: 0 })

      for (const lightsOn of [true, false]) {
        if ((await lights.isChecked()) !== lightsOn) {
          if (lightsOn) await lights.check()
          else await lights.uncheck()
          await waitForAppReady(page)
          await hoverHex(page, { q: 0, r: 0, altitude: 0 })
        }

        // Wait for the whole preview at once: after the size-1 pass, the size-1
        // tree is still there until the size-4 preview replaces it.
        await expect
          .poll(async () => {
            const previews = await page.evaluate(
              () =>
                window.__TEST__
                  ?.snapshot()
                  .previewMeshes.filter(
                    (mesh) => mesh.family === 'evergreenTree',
                  ) ?? [],
            )
            return {
              count: previews.length,
              hasTransparentTree: previews.some(
                (mesh) =>
                  mesh.part === 'tree' &&
                  mesh.hasMap === tier.hasMap &&
                  mesh.transparent,
              ),
              allSeeThrough: previews.every((mesh) => mesh.opacity < 1),
            }
          })
          .toEqual({
            count: size === 1 ? 1 : 3,
            hasTransparentTree: true,
            allSeeThrough: true,
          })
      }
    }

    await hoverHex(page, { q: 1, r: 0, altitude: 0 })
    await expect
      .poll(async () =>
        page.evaluate(() =>
          window.__TEST__
            ?.snapshot()
            .previewMeshes.filter((mesh) => mesh.family === 'evergreenTree'),
        ),
      )
      .not.toHaveLength(0)

    for (const preview of [
      {
        mode: 'h',
        size: 0,
        family: 'marroHive',
        hasMap: tier.hasMap,
      },
      {
        mode: 'str10',
        size: 1,
        family: 'snowEvergreenTree',
        hasMap: false,
      },
      {
        mode: 'rm',
        size: 0,
        family: 'marvelRuin',
        hasMap: tier.hasMap,
      },
    ] as const) {
      await setPen(page, preview.mode, preview.size)
      await expect
        .poll(async () =>
          page.evaluate(
            (family) =>
              window.__TEST__
                ?.snapshot()
                .previewMeshes.filter((mesh) => mesh.family === family),
            preview.family,
          ),
        )
        .toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              family: preview.family,
              hasMap: preview.hasMap,
              transparent: true,
            }),
          ]),
        )
    }
  }
})

test('superfrog jungle palms render in every graphics tier, stay selectable and preview transparently', async ({
  page,
}) => {
  await page.goto(PALM_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  const graphics = page.getByTestId('graphics-tier-select')
  const tiers = [
    { label: 'Low (classic look)', evidenceName: 'low' },
    { label: 'Medium (diffuse textures)', evidenceName: 'medium' },
    { label: 'High (PBR textures)', evidenceName: 'high' },
  ]
  const palmUIDs = await Promise.all(
    PALM_PIECES.map((piece) => findPieceUid(page, piece)),
  )
  // superfrog's models are one .glb node per piece, named by the piece.
  const palmNodes = ['palm14', 'laurPalm13']
  const defaultCameraPose = await page.evaluate(
    () => window.__TEST__?.cameraPose() ?? null,
  )

  await graphics.click()
  await pickFromMenu(page, tiers[0].label)
  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    if (process.env.E2E_EVIDENCE === '1' && defaultCameraPose) {
      await page.evaluate(
        async ({ position, target }) =>
          window.__TEST__?.setCamera(position, target),
        defaultCameraPose,
      )
      await waitForAppReady(page)
      await saveEvidence(
        page,
        `jungle-palms-${tier.evidenceName}-three-quarter`,
      )
      const { target } = defaultCameraPose
      await page.evaluate(
        async (lookAt) =>
          window.__TEST__?.setCamera(
            [lookAt[0] + 14, lookAt[1] + 4, lookAt[2]],
            lookAt,
          ),
        target,
      )
      await waitForAppReady(page)
      await saveEvidence(page, `jungle-palms-${tier.evidenceName}-side`)
      await page.evaluate(
        async ({ position, target }) =>
          window.__TEST__?.setCamera(position, target),
        defaultCameraPose,
      )
      await waitForAppReady(page)
    }

    // Each palm draws its own node of the superfrog model, opaque.
    await expect
      .poll(async () =>
        page.evaluate(
          () => window.__TEST__?.snapshot().superfrogJungleMaterials,
        ),
      )
      .toEqual(
        expect.arrayContaining(
          palmUIDs.map((uid, i) =>
            expect.objectContaining({
              uid,
              model: palmNodes[i],
              transparent: false,
              opacity: 1,
            }),
          ),
        ),
      )
    for (const uid of palmUIDs) {
      await page.mouse.move(0, 0)
      const alreadySelected = await page.evaluate(
        (id) =>
          window.__TEST__?.snapshot().selectedPieceIDs.includes(id) ?? false,
        uid,
      )
      if (alreadySelected) await clickPiece(page, uid)
      await clickPiece(page, uid)
      await expect
        .poll(async () =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toContain(uid)
    }

    await setPen(page, 'tp14', 0)
    await hoverHex(page, { q: 5, r: 0, altitude: 0 })
    await expect
      .poll(async () =>
        page.evaluate(() =>
          window.__TEST__
            ?.snapshot()
            .previewMeshes.filter((mesh) => mesh.family === 'superfrogJungle'),
        ),
      )
      .toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            family: 'superfrogJungle',
            part: 'palm14',
            transparent: true,
          }),
        ]),
      )
    const previews = await page.evaluate(() =>
      window.__TEST__
        ?.snapshot()
        .previewMeshes.filter((mesh) => mesh.family === 'superfrogJungle'),
    )
    expect(previews?.length).toBeGreaterThan(0)
    expect(previews?.every((mesh) => mesh.opacity < 1)).toBe(true)
  }
})
