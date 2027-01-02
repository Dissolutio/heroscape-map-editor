# Movement rules audit

Reviewed January 2027 against the current single-space Analyze model.
This audit precedes double-space movement. Project Hexagon and Hexopolis
were consulted read-only as references. The rulebook and card sources below
were checked separately. The Project Hexagon links require repository access.

## Findings and decisions

| Topic | Evidence | Analyze behavior and follow-up |
| --- | --- | --- |
| Climbing | [Rise of the Valkyrie Master Game Guide, moving up and height limit](https://www.hasbro.com/common/instruct/HeroScape_2nd_Edition_Rules.pdf#page=10) | One point per space plus levels climbed. A rise must be less than figure Height. A single climb must fit within one activation. |
| Descent and water | [Master Game Guide, moving down and water](https://www.hasbro.com/common/instruct/HeroScape_2nd_Edition_Rules.pdf#page=11) | Descents cost one. Entering water or Wellspring water ends a single-space walking move. Falling damage is not modeled. |
| Road | [Road to the Forgotten Forest rulebook](https://heroscape.glasq.com/rules/mastr_01.html) | An activation entirely on road, starting space included, receives three additional movement points. Wall walk is treated as road. |
| Power and treasure glyphs | [Battle for the Underdark Master Game Guide, glyphs](https://glasq.com/gary/heroscape/rulebooks/Heroscape%20Rulebook%201%20%28Battle%20for%20the%20Underdark%29.pdf#page=14) | Power glyphs force a walking stop. Treasure glyphs do not. The map does not record glyph state or figure powers, so power-glyph exceptions are not modeled. |
| Molten lava | [Volcarren Wasteland terrain rules](https://fliphtml5.com/hdbg/pfgi/Heroscape_-_Terrain_Rules_-_Heroscapers_-_truth/5/) and [movement onto water](https://www.hasbro.com/common/instruct/HeroScape_2nd_Edition_Rules.pdf#page=11) | Molten lava follows water movement rules and requires a damage roll. Single-space walking stops on entry. Subsequent turns assume survival. Flying over lava does not cause a roll, though landing does. Damage and immunity are not modeled. |
| Flying | [Zelrig card](https://heroscape.org/data/figures/zelrig/) | The preview uses horizontal distance, ignores terrain in transit and assumes open landing access. It does not model switching between walking and flying within a turn. |
| Zelrig | [Zelrig card](https://heroscape.org/data/figures/zelrig/) | Move 6, Huge 11, normal Range 1, special attack Range 7. Clearance now uses Height 11. The terrain-aware threat preview checks a two-space deployment and landing. Edge obstacles, overhang flight access, other figures and line of sight remain approximate. |
| Overhangs | [Master Game Guide, overhangs](https://www.hasbro.com/common/instruct/HeroScape_2nd_Edition_Rules.pdf#page=11) | Height is checked against vertical clearance. Flying assumes access to the landing from above, including under overhangs, so its results can include impossible landings. |
| Gaps and range | Project Hexagon [decision U4](https://github.com/Project-Hexagon-App/project-hexagon/blob/main/DECISIONS.md#L169) and its [board index](https://github.com/Project-Hexagon-App/project-hexagon/blob/main/packages/core/src/game/board-index.ts) document a project ruling requiring connected battlefield hexes when counting flying and attack range. | The present geometric estimate crosses gaps. The cited project ruling is an interpretation, and no independent authoritative ruling resolving the question was found in this audit. Keep this explicit and investigate before changing the calculation. |
| Obstacles and figures | [Master Game Guide, movement](https://www.hasbro.com/common/instruct/HeroScape_2nd_Edition_Rules.pdf#page=10) | The simplified surface model does not model edge barriers, ladders, other figures, engagement or their special powers. Treat outputs as estimates. |
| Double-space movement | [Master Game Guide, double-space figures](https://www.hasbro.com/common/instruct/HeroScape_2nd_Edition_Rules.pdf#page=11) | Slice 5 tracks tail position, orientation, water crossing, clearance and level landings. Open-air flight, edge barriers, other figures and other powers remain approximations. |

## References for future work

Project Hexagon's [movement](https://github.com/Project-Hexagon-App/project-hexagon/blob/main/packages/core/src/game/movement.ts),
[terrain rules](https://github.com/Project-Hexagon-App/project-hexagon/blob/main/packages/core/src/game/terrain-rules.ts),
and [movement tests](https://github.com/Project-Hexagon-App/project-hexagon/blob/main/packages/core/src/game/movement.test.ts)
provide scenarios and cite rules. Its decisions include project-specific
adjudications, so check their source and applicability independently.
The repository is private and has no declared license in its metadata.
No source or assets were copied into Hexoscape.

The owner's earlier [Hexopolis movement calculator](https://github.com/Dissolutio/hexopolis/blob/main/src/game/computeUnitMoveRange.ts)
and [movement tests](https://github.com/Dissolutio/hexopolis/tree/main/src/test)
cover head and tail positions, engagement, flying and figure powers. Compare
their scenarios when designing slice 5. These implementations use their own
board and game-state models and are not drop-in replacements for Analyze.
