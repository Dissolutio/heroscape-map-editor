# superfrog jungle models: old vs new

One sheet per piece. Columns are piece rotations 0 to 5. Each pair of rows is
OLD (current Hexoscape model) above NEW (superfrog's, optimized), from the same
camera. Palms show a three-quarter view and a near-horizontal side view; the
underbrush pieces show a three-quarter view and a view from above.

- `*_low.webp`: Low graphics tier (flat land). `*_high.webp`: High tier (PBR
  land). Only the old palms differ by tier (they draw procedural fronds above
  Low); the new models are drawn the same at every tier, and the brushes are
  the same at every tier, so brushes are shown at Low (plus one High check:
  `laur-underbrush-10_high.webp`).
- Made with `/hs?e2e=1&perHexLand=1&graphicsTier=...`, six copies of one piece
  at rotations 0 to 5 on grass, and `&jungleModels=old` for the OLD rows.
- Stray gizmos in some High frames are the app's light helper, present in both
  old and new.
