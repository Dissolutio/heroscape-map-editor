# 3D material and lighting audit

This records the current render-role contract for lighting and shadows. The
lighting comparison and the original rollout plan are in
[lighting-research.md](lighting-research.md). The material defaults below are
shared from `src/world/models/materials.tsx`.

## Shared lit defaults

Ordinary light-responsive surfaces use `MeshStandardMaterial` with
`metalness: 0` and `roughness: 1`. These matte, nonmetallic defaults give
flat-colored surfaces a predictable response to the key and fill lights.
Shared model materials and the land/table surfaces use the same defaults.

The textured-model GLBs used by the current model material helper were audited:
their materials declare zero metalness and none contains a metalness/roughness
map. Textured models therefore explicitly use metalness `0` in every tier,
including High, rather than inheriting GLTF's implicit metallic default. Low
and Medium use roughness `1`; High uses an authored source roughness (or the
piece-specific override) and may use an authored roughness map. High-tier land
keeps its separate terrain-array PBR maps.

The checked model assets include the textured Marro hive, forest and big trees,
road wall, Ruins 2/3, Marvel ruin, and the fortress base, wall, door, arch,
ladder, and battlement GLBs. Although some geometry represents iron or bolts,
the GLB materials currently encode them as nonmetallic and provide no
metalness map; no piece-wide metallic exception is justified by the assets.

## Render roles

| Render role / material class | Metalness / roughness by tier (lit path) | Cast shadows | Receive shadows |
| --- | --- | --- | --- |
| Colored physical models (`MeshStandardMaterial`; Matcap when lights are off) | Low/Medium/High: `0 / 1` from the shared matte defaults. Lights-off Matcap: N/A. | Most physical model meshes set `castShadow` from the lights-and-shadows toggle. Road Wall meshes set it `true` unconditionally; the renderer shadow map is still disabled with the toggle. | Most meshes set `receiveShadow` from the toggle. Road Wall meshes set it `true` unconditionally; fortress cap hit targets are receive-only. |
| Textured GLB models (`MeshStandardMaterial`; Basic on lights-off texture path) | Low/Medium: `0 / 1`. High: metalness `0`; roughness uses source scalar or a piece-specific override, and a source roughness map is accepted if present. The audited GLBs have no metallic factors/maps or roughness maps. Lights-off Basic: N/A. | Placed meshes generally cast only while the toggle is on; Road Wall is the unconditional exception above. Preview meshes retain their component's cast flag. | Placed meshes generally receive only while the toggle is on; Road Wall is the unconditional exception above. Preview meshes retain their component's receive flag. |
| Legacy solid land caps (`MeshStandardMaterial` / `MeshMatcapMaterial`) | Low legacy path when lit: `0 / 1`. Medium/High normally use the per-hex row below. Lights-off Matcap: N/A. | Yes while the toggle is on; false while off. | Yes while the toggle is on; false while off. |
| Per-hex land caps and sides (`MeshStandardMaterial` / `MeshMatcapMaterial`, custom shader) | Low/Medium lit: `0 / 1`; Medium adds diffuse arrays. High lit: ORM arrays supply roughness from G and metalness from B; if those arrays are unavailable, shared `0 / 1` applies. Lights-off Matcap: N/A. | Yes while the toggle is on; false while off. | Yes while the toggle is on; false while off. |
| Land-subterrain bodies (`MeshStandardMaterial` / `MeshMatcapMaterial`) | Low/Medium/High lit: `0 / 1`. Lights-off solid Matcap (fluid may use Basic/Matcap by renderer): N/A. | Yes while the toggle is on; false while off. Placement/drag ghosts inherit this mesh flag. | Yes while the toggle is on; false while off. Basic ghosts ignore received shading but retain the existing flag. |
| Fluid caps (`MeshStandardMaterial` / `MeshLambertMaterial`) | Low/Medium/High lit: `0 / 1`; lights-off Lambert: N/A. | No; caps are thin surface overlays. | Yes while the lights-and-shadows toggle is on; false while off. |
| Empty/table-void caps (`MeshBasicMaterial`, transparent) | Low/Medium/High: N/A. | No. | No. |
| Table surface (`MeshStandardMaterial`) | Low/Medium/High when rendered: `0 / 1`. | No (`castShadow` is not set). | Yes, explicitly. Not rendered with lights off, hidden tabletop, or transparent-background capture. |
| Obstacle bases (`MeshStandardMaterial` / `MeshBasicMaterial`) | Low/Medium/High lit: `0 / 1`; lights-off Basic: N/A. Highlighted bases use Basic: N/A. | Yes while the toggle is on; false while off. | Yes while the toggle is on; false while off. |
| Model selection/hover highlights | Discrete model highlights use Basic (or textured Basic with the base-color/alpha maps): N/A at Low/Medium/High. | Inherit the host mesh's cast flag. | Basic highlight materials do not receive light/shadow shading; host mesh flag is retained. |
| Instanced land selection/hover highlights | The land's Standard/Matcap tier values remain as listed above. Hover outputs unlit yellow; selection outputs the sampled albedo/texture tinted by the selection style after lighting. Unhighlighted pixels keep the underlying lit material. | Inherit the host instanced mesh flag, which follows the toggle. | Highlight output bypasses lighting; host receive flag follows the toggle. This is a shader-level unlit highlight, not a separate Basic overlay mesh. |
| Land placement/drag ghosts (`MeshBasicMaterial`) | Low/Medium/High: N/A; Basic regardless of the lights toggle. Color and `PIECE_PREVIEW_OPACITY` are preserved. | Subterrain mesh `castShadow` follows the toggle, unchanged. | Subterrain mesh `receiveShadow` follows the toggle, unchanged; Basic does not show received shading. |
| Other model preview ghosts (`MeshBasicMaterial`) | Low/Medium/High: N/A; Basic regardless of the toggle. Textured previews retain their base-color/alpha maps and opacity. | Component-specific mesh flags are retained. | Component-specific mesh flags are retained; Basic does not show received shading. |
| Glyph faces (`MeshBasicMaterial`) | Low/Medium/High: N/A. | Follows the toggle. | Follows the toggle; Basic ignores received shading. |
| Start-zone markers (`MeshBasicMaterial`) | Low/Medium/High: N/A. | No (no cast flag is set). | No (no receive flag is set). |
| Objective marker faces/borders and placement/status overlays (`MeshBasicMaterial`, `LineBasicMaterial`, `LineDashedMaterial`) | Low/Medium/High: N/A. | No; objective meshes explicitly set false, other overlays use the default false. | No; objective meshes explicitly set false, other overlays use the default false. |
| 3D labels and numbers (`@react-three/drei` `<Text>`, Troika `ShaderMaterial`) | Low/Medium/High: N/A; this is not a Basic material. | Objective labels explicitly set false; other Text instances use the default false. | No receive flag is set; default false. |
| Grid and axes (`Grid` ShaderMaterial when enabled; active `AxesHelper` uses `LineBasicMaterial`) | Low/Medium/High: N/A. | No. | No. The Drei `Grid` source is commented out and `GridHelper` is not mounted; the World axes helper is active outside picture capture. |
| Void Mat surface / invisible hit target (`MeshBasicMaterial`) | Low/Medium/High: N/A. | No (default false). | No (default false). The hit target is transparent and has `depthWrite={false}`. |

`unlitModelMaterial` is reserved for glyph faces and start-zone markers;
`MeshBasicMaterial` and `LineBasicMaterial` are also deliberate exceptions for
information that must remain legible regardless of the scene light direction.
They are not a substitute for lit materials on physical land or model surfaces.
Likewise, the Matcap and Lambert paths are retained for the lights-off visual
mode rather than being treated as accidental lit-material choices.

Translucent model materials created through `basicModelMaterial` are treated as
preview ghosts and use Basic independent of the light toggle. Textured-model
previews with a base-color map likewise use Basic while preserving the map,
alpha map, and preview opacity. Model selection highlights use Basic as well.
The custom instanced land renderers cannot swap one instance to a separate
material, so they output only the yellow highlight contribution after lighting
in their shared shader; this is an unlit shader path, not a separate Basic
overlay. Ordinary unhighlighted land remains Standard/PBR.

The active material classes found in `src/world` are Standard, Basic, Matcap,
Lambert, Troika `ShaderMaterial` for Drei `Text`, Drei `Grid`'s `ShaderMaterial`
(currently inactive), and Basic/Dashed line materials. No MeshPhong,
MeshPhysical, MeshDepth, or MeshNormal material is used by the audited world
render paths.

## Light and shadow toggle

With the toggle on, `World` enables percentage/PCF shadows and `Lights`
mounts one board-fitted directional key plus a hemisphere fill. The shadow
camera and map resolution are configured in `src/world/Lights.tsx` and
`src/data/lightingPresets.ts`. Board, model, and terrain meshes that participate
in shadows set their cast/receive flags from the same toggle.

With the toggle off, the directional key and renderer shadows are disabled.
The existing ambient and hemisphere fallback lights remain for Lambert
surfaces and any retained Standard source material without an unlit
replacement. Model and land selectors use their unlit/classic alternatives
where available. `ShadowMapInvalidator` keeps shadow refreshes event-driven;
camera movement alone does not intentionally regenerate the map.

## Coverage and limits

- `src/world/models/materials.test.ts` checks the shared Standard defaults,
  lights-off Matcap path, and unlit translucent previews/overlays.
- `src/world/models/texturedModelMaterial.test.ts` checks tier selection,
  zero model metalness and roughness policy, textured preview materials, and
  lights-off map/highlight behavior.
- `src/world/landPieceGhostMaterial.test.ts` checks the Basic land-ghost
  material role, color, and preview opacity.
- `e2e/lighting-materials.spec.ts` samples a mixed map at Low and High under
  Midday and Evening, with lights both on and off. It checks land/model
  non-black pixels, stable glyph/start-zone pixels, objective-marker
  black/white overlay contrast, and the presence of the fitted shadow-camera
  metadata only while the rig is enabled.
- The pixel sweep does not include Medium. No real mobile or low-end-device
  performance measurements or screenshots were collected. The current
  instrumentation reports general frame-time/render-resource signals but does
  not isolate shadow-map cost; there is no reliable mobile-emulation
  frame-time-plus-shadow-map measurement in this task. Software-WebGL pixels
  and timings are not representative of device performance.
