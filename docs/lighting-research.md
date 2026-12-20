# 3D lighting research

## Summary

Recommend **Option A: one directional key light and a hemisphere fill**, with
**Midday** as the default. It gives the board one readable shadow direction,
lights Standard/PBR materials directly, and avoids the multiple shadow passes
of the current point lights. Keep image-based lighting (Option B) as a later,
optional enhancement if a suitable offline environment improves the actual
models without washing out land and colored pieces. Do not add a bundled HDRI
for this first implementation.

The comparison contact sheet is attached to the PR description, not committed
to the repository. It shows the same compact mixed map at Low, Medium, and High
for each option. The map uses the E2E fixture map with extra palms, brush,
textured land, water, rock, and an obstacle. It is an illustrative test scene,
not a performance benchmark or a replacement for a curated test fixture. The
browser used software WebGL (SwiftShader); its low and variable frame rate is
not representative of mobile or desktop hardware.

## Today's setup

`src/world/Lights.tsx` renders these lights:

- **Ambient:** `lookSettings.ambientIntensity` (default `0.5`) while lights and
  shadows are enabled; multiplied by four (`2.0`) while they are disabled.
- **Hemisphere:** Always present; sky `#ffffbb`, ground `#080820`, default
  intensity `0.5`.
- **Point lights:** Four white, draggable point lights when the render toggle
  is on. Default positions are at the one-third/two-thirds board positions
  and Y=15; default intensity is `200`. Saved per-light positions override
  those defaults.

Each point light casts a 512×512 shadow map. Point-light shadows use a
cube-map view, so four lights mean multiple shadow views per update. The
positions are stored in the UI state and the Look settings dialog exposes the
shared point-light intensity and color. The shadow map is invalidated on
relevant scene changes and light movement; it is not intentionally regenerated
continuously while the scene is idle (`ShadowMapInvalidator.tsx`,
`shadowInvalidation.ts`).

`src/data/lookSettings.ts` defaults to ACES tone mapping, exposure `1`,
ambient and hemisphere intensity `0.5`, point-light intensity `200`, white
point-light color, and shine `1`. `LookSettingsApplier.tsx` applies the tone
mapping and exposure to the renderer. Shine scales the roughness of
`MeshStandardMaterial` instances; it does not add a light source.

`src/world/World.tsx` requests R3F's `percentage` shadow mode when shadows are
enabled, which selects Three.js's PCF shadow-map type. The current light
components do not set a shadow camera frustum or per-light shadow bias.
`createWebGLRenderer` creates a Three.js renderer without overriding its
defaults: output is sRGB and its initial tone mapping is `NoToneMapping`.
The Look settings applier then sets ACES and exposure `1` from the saved
defaults. Three.js is currently `0.186.1`.

### Graphics tiers

The graphics tier affects terrain rendering and texture maps, not a separate
light rig (`src/world/landRendererTier.ts`,
`src/world/textures/terrainTextureArrays.ts`):

- **Low:** Legacy land renderer; no terrain texture arrays. Selecting Low does
  not itself turn the light toggle off.
- **Medium:** Per-hex land; diffuse texture arrays. Uses the same scene lights
  as other tiers when the independent light toggle is on.
- **High:** Per-hex land; diffuse, normal, and ORM/PBR texture arrays when
  available. Selecting High turns lights and shadows on; the user can still
  toggle them off.

If High texture loading fails, the store can fall back to Medium or Low without
changing the user's preferred tier (`src/store/graphics-tier.test.ts`). The
explicit E2E `perHexLand=1` query overrides Low's legacy renderer; it was not
used for the Low comparison screenshot.

### Material differences

The scene is not uniformly light-responsive:

- `MeshStandardMaterial` responds to direct and hemisphere/ambient light. High
  tier textured models can also use AO, normal, metalness, and roughness maps
  (`src/world/models/texturedModelMaterial.ts`).
- The general model-material factory selects `MeshStandardMaterial` for its
  high-quality/lighted path, but uses `MeshMatcapMaterial` otherwise
  (`src/world/models/materials.tsx`). Matcap appearance comes from its baked
  capture and does not respond to the scene lights or cast the same direct
  illumination cues.
- Some functional/overlay materials use `MeshBasicMaterial`, which ignores
  scene lights. Such markers and previews can therefore remain bright or flat
  beside shaded Standard materials.
- Terrain tier changes texture detail and material setup; they do not
  independently normalize brightness between textured land, colored land, and
  models.

Consequently, a brighter key or environment does not make every piece look
more coherent: materials that ignore lights will keep their own baked or
unlit appearance. The implementation should audit materials by visual role
and preserve deliberately unlit overlays.

## Options

The three screenshot rows use the same camera pose and map. Option A is one
directional key and hemisphere fill. Option B adds an offline
`RoomEnvironment` converted to a PMREM environment. Option C adds Drei
`ContactShadows` to Option A. The trial used a VSM shadow map for A/B/C so the
comparison could show softer shadows; production currently uses PCF. These
are qualitative browser observations, not GPU benchmarks.

### A. Directional key + hemisphere

- **Visual:** Strong, consistent direction and legible shadows; the High view
  preserves textured model and terrain detail. One light is easier to
  art-direct than four competing point lights.
- **Per-frame cost/bundle:** One key-light shadow view and one set of light
  calculations; no new dependency or asset. A tightly fitted 1024² directional
  map has about one sixth the depth texels of four 512² point-light cube maps
  (nominal texel counts only, not a frame-time prediction).
- **Board/mobile:** Fit the orthographic shadow camera to board bounds plus
  margin. A fixed oversized frustum wastes resolution, while a tight fit can
  clip pieces during edits. One light and one view are the best option here for
  mobile/low-end GPUs, though a large map may still need lower shadow
  resolution or shadows disabled.

### B. A + image-based environment

- **Visual:** Adds broad fill/reflections to Standard/PBR objects, but this
  RoomEnvironment trial looked washed out, especially at Low/Medium. The added
  environment did not improve unlit/Matcap pieces.
- **Per-frame cost/bundle:** PMREM generation is setup work, not per-frame
  work. Environment sampling adds shader work and a generated texture;
  `RoomEnvironment` adds a small Three.js example module but no HDR download.
  A bundled HDRI would add asset size and licensing/credit work.
- **Board/mobile:** Environment texture memory and extra shader sampling matter
  on mobile. It does not fix a shadow frustum that is too large; retain A's
  board-fitted directional shadow. Any HDRI must be bundled (never fetched
  from a CDN) for offline desktop use and be CC0 with an `ASSETS.md` credit.

### C. A + contact shadows

- **Visual:** The contact layer adds localized grounding under nearby surfaces,
  but was not a clear improvement over A in this scene. The result still
  depends on the main directional shadow for long cast shadows.
- **Per-frame cost/bundle:** Adds a contact-shadow capture and blur work, plus
  Drei code already present in the app. It is an extra render path, not a
  replacement for the key's shadow map. The experiment did not measure a
  stable frame-time delta.
- **Board/mobile:** A local contact-shadow extent is a poor fit for large maps:
  keep it small around the board or omit it rather than scaling a costly
  capture to the entire map. The extra pass and blur are least attractive on
  mobile/low-end GPUs.

**Recommendation from the comparison:** adopt A first. B is a possible
follow-up only if a real-material review finds its PBR reflections worth the
washing-out risk. C's subtle benefit does not justify its extra render pass as
the default. Do not call any of these results mobile performance measurements:
the trial ran under SwiftShader and reported only a few FPS.

## Proposed presets and UI

Use one directional key, hemisphere fill, and the same shadow setup for every
preset. Define azimuth in map coordinates (`+X` east, `+Z` north); the
direction listed is the position of the light relative to the board center.
Values are starting points for visual tuning, not calibrated physical
measurements.

- **Midday (default):** High overhead from `(+0.4, +1, +0.3)`, warm-neutral
  `#fff4df`, intensity `3.0`; sky `#dcecff`, ground `#4a3b2b`, fill `0.8`.
- **Morning (east):** Lower from `(+1, +0.65, 0)`, warm `#ffd2a1`, intensity
  `2.4`; sky `#dce8ff`, ground `#514436`, fill `0.9`.
- **Evening (west):** Lower from `(-1, +0.55, 0)`, amber `#ffb078`, intensity
  `2.4`; sky `#d7e3f5`, ground `#493b34`, fill `0.8`.
- **Overcast:** Broad, near-overhead from `(-0.2, +1, +0.2)`, cool `#e6efff`,
  intensity `1.2`; sky `#eaf1f8`, ground `#77736c`, fill `1.2`. Reduce
  direct-shadow contrast but keep the shadow toggle available.
- **Studio:** High key from `(-0.6, +1, +0.4)`, neutral `#fff8ed`, intensity
  `2.0`; sky `#dce8ff`, ground `#383b43`, fill `0.7` for a darker tabletop
  edge.

Present a named preset picker at the top of the existing 3D Look dialog. The
preset sets key direction, color/intensity, and sky/ground fill together;
exposure, tone mapping, and shine remain separate controls. A small direction
dial can be a later enhancement, not a prerequisite. Once a user changes a
preset-controlled field manually, show **Custom** rather than falsely leaving
the preset name selected.

The current four draggable point lights do not map cleanly to one directional
light. Replace their handles with one direction control; do not reinterpret
the saved point positions as a sun direction. On migration, default to
Midday, preserve independent settings such as tone mapping, exposure, shine,
background/table colors, and camera FOV, and ignore the old point intensity,
light color, ambient/hemisphere intensities, and point positions for the new
rig. Keep the old fields available to a one-time migration/rollback path
rather than deleting saved data immediately. Do not silently map the old
point-light intensity of `200` onto directional intensity.

## Implementation plan

1. **Introduce the standard rig and board-fitted shadows** (`src/world/Lights.tsx`,
   `src/world/World.tsx`; likely a pure `src/data/lightingPresets.ts` helper).
   Start with the one-key/hemisphere Midday configuration, one directional
   shadow camera fitted to map bounds with margin, and an explicit mobile-safe
   shadow resolution policy. Add unit tests for preset constants, direction
   calculation, and shadow-camera bounds. Add an E2E check that High enables
   the rig, Low still renders legacy terrain without `perHexLand=1`, and the
   board is not clipped by the shadow camera.
2. **Add presets and migrate saved settings** (`src/layout/LookSettingsDialog.tsx`,
   `src/data/lookSettings.ts`, settings persistence/store files). Add unit
   tests for legacy settings migration, preservation of independent settings,
   invalid preset handling, and round-trip persistence. Add E2E coverage for
   selecting each preset, the Custom state after manual edits, and reload
   persistence.
3. **Tune and lock down material/shadow behavior**
   (`src/world/models/materials.tsx`,
   `src/world/models/texturedModelMaterial.ts`,
   `src/world/ShadowMapInvalidator.tsx`). Keep intentionally unlit markers
   explicit and verify Standard/PBR, textured land, and flat-colored pieces
   remain readable under the same rig. Add focused unit tests for any new
   material/preset-selection helpers and E2E screenshots for the mixed map at
   Low, Medium, and High. Compare on an actual low-end/mobile device before
   deciding whether to add Option B or C.

This sequence keeps the first change centered on a lower-cost coherent default,
then adds user choice, and only then considers material exceptions or more
expensive effects.
