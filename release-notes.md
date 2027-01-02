Jan-01-2027
TLDR: A new layout for desktop and phones. Drag pieces onto the map. A 2D builder. Maps without edges. 'My maps' keeps every map you make. A symmetry guide. A new way to take map pictures. Left-handed mode. QR code map share.

- **Build dock**: All the pieces are at the bottom of the screen, with pictures. Drag one onto the map, or press Paint to place many. Display pieces categorized or all laid out.
- **Made for phones**: Looks great on mobile portrait and landscape, and a left-handed option in Settings. Drag pieces with one finger, pan and zoom with two.
- **2D Builder**: Switch at the top. In 2D you see the map from above, one level at a time. (Like VirtualScape)
- **Maps without edges**: New maps have no border, so just start building. Exports are cropped to what you built. Infinity/rectangle/hexagon: Pick it in New Map, or convert your map later.
- **My maps**: Every map you make or change is kept on your device, so starting a new one doesn't lose the last. Safari deletes them after 7 days without a visit, so download the ones you care about.
- **Symmetry guide**: Mirrored and turned layouts. It shows which hexes the other side still needs. Turn it on in New Map or in Settings.
- **Take a picture flow**: The camera-with-flash button hides everything but your map. Line up the shot, then download, copy or share it.
- **QR Code share**: Easy to add a map to your phone from desktop, or share a map between phones.
- **3D camera**: 3D opens in perspective, with a lens that fits your screen. Change it in Settings on any graphics level. Used Hexoscape before? Press "Reset camera settings" in Settings to try it. The hand button turns off dragging pieces, so you can move the camera from anywhere.
- **Turn and shift the whole map**: Resize / Shift turns the whole map in 60 degree steps. The arrows follow the camera.
- **Select more, faster**: Shift-drag a box, or use Box select on a phone. Right-click: Select with everything on top. Ctrl-drag: Drag a box to deselect. On phones, use the Select / Deselect switch.
- **Rotate**: Scroll the mouse wheel over a selected piece to turn it. Pieces turn and move smoothly.
- **Easier to read**: Conflicts are red and unsupported pieces amber, with the reason before you place them. Selected pieces keep their own colors.
- **Glyphs**: 22 more glyphs, sticker art in 3D, and corrected texts. Thank you heroscapehelper.com and heroscape.org!
- **Fortress Banner**: New old piece. It hangs on a battlement. Thank you Didier/VirtualScape team!
- **Terrain sets**: A new picker for map limits and your own collection.
- **Real sizes**: Fortified Walls are 7 levels tall and hold up land. The Deflector Shield is 9 levels tall. Ship Walls can be supported by connecting their upper deck. Road Walls, battlements and Laur Wall add-ons are easier to aim.
- **Hotkeys**: Change them on a picture of a keyboard. "X" steps through the pieces in the open category (Grass/Rock/Sand etc, Palm14/Palm15/Brush etc). Undo goes back 100 steps.
- **Faster**: Building on big maps is quicker, and turning pieces uses less memory.
- **Fixes**: A 3D model that fails to download no longer crashes the app. Downloading a map works on older Safari. VirtualScape export works for maps without an author and keeps glyph names. Wood and Toxic show their names. Lava Fields of Valhalla has 20 1-hex lava tiles (6 have holes for outcrops).

Dec-20-2026
TLDR: Import VirtualScape PDFs. Pieces without support are shown. Glyphs, markers, start zones all float & sink. superfrog/LeafIt's jungle models. Slight style change. A Feedback button. Standard lighting + presets.

- **Superfrog/LeafIt Jungle**: superfrog/LeafIt's improved jungle models for every Laur and Ticalla palm and underbrush. Laur jungle pieces block land the way the real pieces do.
- **Standard lighting**: New standard lighting with presets, left the light on for ya
- **Feedback button**: Send anonymous feedback from the app (🙏)
- **Import VirtualScape PDFs**: File tab: Load map from PDF (or Drag'n'Drop onto Hexoscape). Turns VirtualScape build instructions (old and new versions -- not with capped pieces markings, though) back into a map: land, fluids, trees, glaciers, ruins, castles, ships, Laur wall, void, glyphs and start zones. Anything the PDF can't show is noted in the map notes for you to check. There are definitely mistakes, but if you share problem pdf's we can improve it!
- **Unsupported pieces**: Land, fluid, ladders, rope ladders, battlements and road walls with nothing holding them up show the amber "x", with the reason on the selected piece. Right-click: Select unsupported. The Pieces Grid has a column for it, and loading a map says how many there are.
- **Drop map files**: Drop any map file onto the app to open it.
- **Glyphs, markers and start zones follow the land**: Build over one and it moves up on top; delete the land under it and it drops down. A setting turns this off.
- **New look**: Menus, dialogs and controls are rebuilt on a new UI kit. (stripping an old one out)
- **Physical fit**: Ladders, rope ladders, battlements and road walls block exactly the space the real pieces do. Road walls can sit on water (half clinging to hexes). Identical pieces can't be stacked in one spot, and duplicates are dropped when loading.
- **VirtualScape import/export**: Laur long walls, wall arches, short walls, fitted pillars and rope ladders face and sit the right way.
- **Camera**: Moving the camera no longer selects, deselects or paints when you let go.
- **Shift all pieces in 1 direction**: Refuses to move anything off the map. Objective markers move along now.
- **Void Mats**: Stay on level 0 and can be selected when covered.
- **PDF and SVG export**: Start zones, markers and glyphs under/over overhangs get their own overlay level.
- **Fixes**: Castle arch wall-walk previews, stacking a big stack of fluid tiles only shows a warning once, pen mode gives focus back to the map, fluid caps show even when covered above by solid, height numbers on dungeon tiles are now black, 3D-height-ring lines from legacy development fixed (Thanks LeafIt for finding)
- **Desktop app**: Tauri 2.13.1 and security updates.

Dec-08-2026
TLDR: New font for the level logo. Optional font in SVG exports for print designers. Credits for every model, texture and font.

- **Level logo font**: The level plaque in SVG and PDF exports now uses Sofia Sans Condensed.
- **Proxima Nova text (for designers)**: View tab, 2D/SVG options: "Level logo as live Proxima Nova text". The SVG keeps the level logo as editable text for designers who have Proxima Nova installed. Hover the switch for Illustrator tips.
- **Credits**: ASSETS.md in the repo lists who made each model, texture and font, and what can be reused. Thank you Renegade Game Studios, VirtualScape, SkyWhaIe, aschlauch, superfrog, heroscape.org, and LeafIt!
- **Share links**: The share-link format is documented, for apps that want to read Hexoscape maps.
- **Desktop app**: Updated to Tauri 2.13.

Nov-27-2026
TLDR: Virtualscape fortress models. Ships and Laur add-ons fix false conflicts. Turn a Void Mat into Void Markers. Two new hotkeys.

- **Fortress models**: Castle walls, bases, arch, door, ladder and battlement now use the Virtualscape models. Some adjustment may still be needed.
- **Void Marker**: Void Marker is in the pen selector, next to Void Mat.
- **Void Mats**: Right-click: Convert to Void Markers (full hexes only), and back. Placement previews show over mats again. Mats show in the SVG view, and the PDF gets a level 0 page for them.
- **Ship Wall/Bow**: Addressed some false conflicts
- **Laur add-ons**: Fixed some false conflicts next to castle walls, fortified walls, ship bow/wall.
- **Terrain sets**: "Use terrain sets" has a new Community group, home of Void & Pylons.
- **Hotkeys**: K opens the map inventory, Shift+K opens Convert terrain.

Nov-26-2026
TLDR: Void & Pylons (VC) set. Export maps to Virtualscape. Import every Virtualscape tile. Outcrops, glaciers and the Marro Hive count their bases. Drag selected pieces in any pen mode.

- **Void & Pylons (VC)**: Void Mat, Void Marker (1 hex), 2- and 3-way Pylons with gluestick energy beam, and the Deflector Shield. Enable "Include VC unit/terrain data" in the View tab!
- **Void Mats**: Select and drag them on the table; everything above fades while you drag.
- **Virtualscape export**: File tab: download your map as a .hsc file that opens in the latest version of Virtualscape (v1.1.0.10).
- **Virtualscape import**: All tiles except AotP tiles should import correctly. Imported maps are auto-trimmed now.
- **Marvel Ruins**: Place the Concrete-6 base for you, and moves and deletes with it.
- **Outcrops, glaciers, Marro Hive**: Their bases count in the inventory, now. Some inventories were updated.
- **Marro Hive**: 3D model faces the same way as in Virtualscape.
- **Objective markers**: Middle-click one, or "Use as pen", to place more like it.
- **Dragging**: Drag a selected piece in any pen mode, not only Select.

Nov-24-2026
TLDR: Ships fit like the real pieces. Fortified Walls and Ruins 2/3 sit between hexes, so no more false conflicts. Trim map button. Convert map shape lands on the axes. More right-click actions. Arrow pad for moving pieces. Unit names from heroscape.org.

- **Ship Wall/Bow conflict rules**: Ship Wall/Bow block exactly the space the real pieces do, including the side blocking knub and the bow figurehead.
- **Fortified Walls and Ruins 2/3**: They sit on hex edges, we now have a system for this, so their conflicts are tracked much better.
- **Pen selector**: The piece size families were overriding the pen selector, but not now.
- **Trim map**: Edit tab: "Trim map" removes blank rows/columns from your map
- **Convert map shape bug**: The convert to hexagon shaped map was making off-center maps, now they get centered.
- **Right-click menu**: Select connected on same level, Convert terrain, Delete, and Use as pen.
- **Selection**: The selected piece card says how many selected pieces are hidden. Only Delete clears your selection.
- **Move buttons**: Move all pieces buttons have arrows, and do not say "Up/Down/Left/Right" anymore.
- **Objective marker names**: Suggestions now come from heroscape.org's unit API, with Renegade-style names for reprints, e.g. Syvarris (RotV) and Syvarris (GS). Can enable VC unit names, see below.
- **Include VC unit/terrain data**: View tab. Off by default: shows community custom (VC) units. Soon: will include Void & Pylons expansion.
- **Objective marker dialog**: Moved to the bottom-right, so the action log no longer covers it.
- **PDF legend**: The top-left "Notice centers" cell is now blank in PDFs. SVG legend keeps it.

Nov-11-2026 Hotfix
Windows desktop textures and map picture fixed. Map size in inches and cm. Convert map shape.

- **Windows desktop app**: Fixed textures.
- **Map size**: Map size in inches and cm. Create New Map and Edit Map Details show a small diagram.
- **Convert map shape**: turn a hexagon map into a rectangle map or back.

Nov-11-2026
TLDR: "Sets to build this map" dialog. Edit your hotkeys. Better 3D palms. Adapt handles obstacles. Cleaner PDF/SVG legend. Cannons can aim at hex corners. Windows desktop 3D fixed. Convert hexagon and rectangle maps.

- **Sets to build this map**: View tab: a new dialog lists the set combinations that build your map, as Contemporary, Classic, or Mixed. It also lists what's missing from your inventory. Jungle sets count as interchangeable.
- **Hotkey editor**: Change any hotkey, search by name or key, and import/export your setup. Reset all asks first and offers a download.
- **More pen hotkeys**: Most obstacles now have a key (J = Laur jungle, Shift+J = Ticalla, F = Evergreen, U = Laur Wall, and more). Number keys pick sizes in more families: jungle brush, castle walls/arches, castle bases, start zones, glyphs.
- **Adapt to my Collection**: Slight improvement on land conversion, still a WIP on obstacle conversion.
- **Palms**: Tried making some palms, less rollie polie ollie. Will make better ones soon.
- **Share links**: If a map is too big for a link, it drops start zones, then objective markers, then glyphs to fit.
- **Legend (PDF/SVG)**: Improved styles.
- **Cannons**: Can now face hex corners.
- **Windows desktop app**: 3D and PDF now load. A security setting was blocking them on every Windows install. If 3D ever can't start, you get a message and a "Switch to 2D" button instead of "Loading page...".
- **Edit tab**: No more multi-second freeze when opening it on big maps.
- **Fixes**: Rotating can't push a piece off the map. Marro Hive no longer scribbled in SVG downloads. Toxic outcrops get black numbers and a border. Toxic Land gets a gray border when color borders are off.
- **Toxic Rock Outcrops**: Gave them a proper border color.

Nov-07-2026
TLDR: Adapt a map to the pieces you own. A right-click selection menu (extensible). Textured trees, ruins, marvel warehouse, hive from Virtualscape. Hotkey for trees/outcrops+. Saved selections. Click empty hexes to deselect. PDF/SVG piece legend, and ladder summaries. Toggle Show Objective Markers. Fixes for wood, side textures and missing hex sides.

- **Saved selections**: Each action in the bottom-left action-log that moves pieces now has a link: click it to select those pieces again (Shift-click adds to your selection). You can also save the current selection with a name, and your saved selections sit above the action log. They are kept in your map file.
- **3D | 2D | PDF switch**: Slight change to how icons are shown.
- **Adapt to my Collection**: Edit controls tab: a button to adapt a map. Let's say you load a map with terrain you don't own. Now you can auto-switch the pieces to match your personal inventory. It will try to walk you through it. Only works on land right now, obstacles are next. This probably has some bugs, but you can just undo it if it gets it wrong.
- **Right-click selection menu**: Right-click a piece in the 3D view for Select same type, Select connected, Select same level and Invert selection. Dragging with the right button still moves the camera. "Esc" key closes the menu.
- **Piece sizes for obstacles**: Trees, outcrops, Laur walls, ruins and other obstacle families now list their pieces as numbered options in the order you'd expect, for example Evergreen Tree 1, 2, 3 and the Large Evergreen Tree as 4. The number keys pick the option. Families with more than five options, like the Laur walls, cycle forward with 1 and backward with Shift+1. Ship set: 1,2,3,4 => wall/bow/ropeladder/cannon
- **PDF piece legend**: Build instructions can now include a legend of just the pieces used in your map, with each symbol and a few words. It is optional.
- **Wood cap rotation**: Planks always parallel to piece.
- **Side textures**: Finally done right.
- **Action log**: The "seconds ago" labels are gone. Entries just fade away when you are idle, and hovering still shows the full history.
- **Rotate hotkeys bugfix**: Rotating a selected piece with Q or E no longer leaves a ghost piece behind.
- **Show Objective Markers**: Just like Start Zones, you can hide them. This will always start ON when you come back to Hexoscape.
- **Objective marker numbers face you**: Toggle on/off: the numbers follow the camera.
- **Textured Hive, Ruins, RoadWall, Marvel**: We got really lucky and the models from Virtualscape had texture info already in them. If you see Didier, you buy him une bière.
- **Click empty ground to deselect**: Clicking an empty hex clears your selection.
- **Ladder stack counts**: Toggle on/off a ladder summary level, shows all the ladders and how many ladder segments they use.
- **PDF colors for lower levels**: One last pass on sublevel pieces, now use flat colors that match the 2D map. The 2D map itself did not change.
- **Missing hex sides**: Some hex sides were showing white or transparent, our "neighbor" function should work better now.

Nov-02-2026
TLDR: Selection history, a quiet action log, q/e hotkey rotate, and a bunch of rendering fixes, including upside-down textures and a Windows 3D fix.

- **Action log**: Bottom-left of 3D view, the action log shows what you just did. Hover it to scroll back through the recent history. Toggle on/off in the View tab.
- **Undo and redo bring your selection back**: Undoing or redoing an action now selects the pieces it touched. Multi-select three pieces, move them, click somewhere else, then undo, and your three pieces are selected again.
- **Selection history**: Back and forward buttons and a list of recent selections in the selected-piece readout (and hotkeys) let you jump back to something you had selected a minute ago. It is not saved with your map.
- **Rotate hotkeys while you drag**: The rotate keys (Q and E by default) now rotate whatever you are dragging, or your selected pieces.
- **Use as Pen**: A new button in the selected-piece readout sets your pen to the selected piece.
- **Zoom to a selected Laur wall**: The zoom button for Laur addons was broken.
- **Side textures are the right way up**: The side textures were upside down...
- **Fluid caps under overhangs and ladders**: A fluid cap was not rendering when something was directly over it, eventhough it was visible.
- **Windows desktop app: 3D view recovery**: If the 3D view cannot start, the app now retries, and if that fails it shows a recovery panel with a "Copy diagnostics" button.
- **Old maps load all their pieces**: Some older or hand-edited maps stored numbers as text and lost pieces on load (59 pieces in one case). They load complete now.
- **Objective marker names in share links**: Names now travel in share links as long as the link stays a reasonable size.
- **PDF build instructions**: Glyphs are drawn at full size again.
- **Under the hood**: Edge pieces (battlements, road walls, rope ladders) now share a common edge system, which sets us up for better previews and placement, plus quieter developer warnings and more tests.

Oct-30-2026
TLDR: Textures! Tune your 3D graphics. Add named objective markers, better map pictures.

- **Graphics levels**: Low=low-poly & flat colors, fastest performance. Medium adds terrain texture images. High adds full PBR textures (real-looking relief, sheen and shadowed crevices), plus lights and shadows. Pick one in the View tab.
- **3D Look panel**: Tune the lighting, brightness, shine, background and table color, and watch the 3D view change live while it stays open. Hover any control an explanation of what it does. Reset puts everything back, and you can copy your settings to share them. Handy for map pictures.
- **Field of view**: A new slider in the 3D Look panel sets how wide the perspective camera sees: low is zoomed-in and flat, high is wide-angle and dramatic. It is saved with your other look settings, and map pictures use it too.
- **Transparent map pictures**: Saved as a PNG you can drop straight onto your own artwork. The crop dialog shows a checkerboard behind it so you can see the transparency.
- **Picture-only High**: Keep working on a lighter level, and have High used just for the moment you take a map picture.
- **Objective markers**: Place numbered or lettered markers (1 or 2 hexes, black or white) on the map, with an optional name (type a unit name and pick from suggestions). Click one to select it from any pen mode, then edit it in the selected-piece readout, drag it around. After you place a numbered marker the next one is numbered for you (the next free number for that color, and undo and redo keep it in step); tick "Pin number" to keep the same number. Two-hex markers are a sturdier shape with centered text in 3D. Markers show up in the 2D and PDF build instructions, filling their hexes like land tiles, with a legend. They are saved with your map file but don't ride along in share links, yet.
- **Laur ruins on pillars**: A Laur ruin (or wall) on a pillar no longer reports a false conflict with the land the pillar stands on.
- **Ancient Shroudshroom marker**: The 2D and PDF build instructions draw a thick gray line from the center of the origin hex toward its outer corner, stopping at the border, so you can tell which way this three-hex obstacle blocks movement. The line denotes the side that least obstructs adjacent hexes.
- **Crop right after you take a picture**: Taking a map picture now opens a cropping dialog right away, with a live preview of the result. It still opens from Edit Map.
- **Sharper map pictures**: Map pictures were coming out grainy. They now keep up to 1920 pixels at much higher quality. If your browser runs out of room to store the full-size one, a smaller copy is kept for the map and the full one still goes into your downloads and PDF.
- **Full terrain set names**: Required Terrain in the PDF build instructions, tooltips and set summaries now say "Swamps of Valhalla" instead of abbreviations. The sets list is gone from the app-header so your map name has room.
- **Treasure glyph color**: In 2D and PDF build instructions, treasure glyphs now have their own gold color. Power glyphs keep their orange. Virtualscape or Classic color scheme still pending, but still on the agenda.
- **Glyph options for OHS-style maps**: New switches in the SVG and PDF export options make glyph fills see-through, and hide the heights under glyphs, while keeping the glyph symbol and outline visible. We can refine this for best OHS maps.
- **Pieces Grid and Map Inventory**: Your search and filters survive zooming to a piece and reopening the grid. Click an available piece in the Map Inventory to start placing it. You can't shrink the map past pieces that are still on it, and a notification explains why.
- **Under the hood**: More tests, and a cleaner foundation for adding new terrain.

Oct-27-2026
TLDR: Generic pieces. Buried piece markers. Asphalt isn't black on black. New release terrain kits, some new terrain. Better stackable Laur pieces. Drag and drop all multi-selected piece types. Spin the scroll wheel while dragging, to spin piece. Choose your pivot for rotations.

The goal with the latest changes, before textures come in and maybe cause bugs, is to make map-building FASTER. More to come after we polish the looks a little bit.

- **Generic terrain pieces**: Add Generic solid and fluid hexes in the sizes you need, without requiring inventory counts or terrain-set records. Choose separate cap and side colors for solid and fluid Generic terrain in the View tab; these colors are saved with your settings and used in 3D, 2D, and PDF views.
- **Buried-tile marks in build instructions**: Optional marks identify land tiles whose tops or sides will be covered. Turn them on separately for PDF and 2D/SVG exports; PDF marks use superscripts and have improved spacing.
- **Laur add-on placement feedback**: Laur wall add-ons, when you are placing them, try hovering around the hex you want to place in. The algo should be smart about where the piece is going to go.
- **Laur add-on footprints and stacking**: More color feedback to advise you as you build.
- **What's New dialog**: See release notes for updates since your last visit.
- **Safari stale-file recovery**: Safari was breaking sometimes when Hexoscape updated, that should stop.
- **Drag more pieces**: Laur pillars and wall add-ons, battlements, road walls, rope ladders, start zones and ladders can now be dragged, alone or several selected together. Dragging a ladder moves it and every ladder stacked above it.
- **Rotate a selection around a pivot hex**: With one or more pieces selected, the rotate buttons turn them together, 60 degrees at a time, around a cyan hex marker. Click a different hex of the last selected piece to move the pivot. If it cannot fit, it won't rotate.
- **Rotate while you drag**: Scroll the mouse wheel while dragging to rotate the piece or group around the part you are holding. Ladders rotate to face the side of the hex your pointer is on.
- **Hide start zones in 3D**: A new switch in the View tab hides start zones in the 3D view, handy for photos. They come back on every visit, so nobody loses their zones by accident.
- **Maps grow to fit on load**: If a loaded map has pieces hanging past its edge, the map grows to fit and tells you. Pieces absurdly far away are left out with a warning instead of freezing the app.
- **Stackable Laur pen modes**: The stackable pillar, short wall and long wall each have their own pen mode. Placing a regular pillar or wall on a stack switches to the stackable version for you.
- **Laur symbols in exports**: Stackable walls, ruins 2 and 3 and the stackable pillar now show up in 2D and PDF build instructions. Ruins 2 and 3 (the Ruinds at Laur's Edge variants) still need 3D models, but we're getting closer to a full distinction. Note: The original Laur ruins variant from AoA can physically stack, the 2 new ones from RALE physically cannot.
- **Asphalt border in PDF**: With colored outlines turned off, Asphalt gets a readable gray border instead of black on black.
- **View tab tidy-up**: Long explanations moved into tooltips, and the camera options only show in the 3D view.
- **New map dialog**: Create New Map now asks for the author and notes, like Edit Map Details, with an optional "Remember my name for new maps"
- **New terrain: Toxic Wastelands of Valhalla, Tournament Organizer Terrain Kit 2, Organized Play Expeditions Kits Promo**: Pick them in your terrain constraints. New pieces: the 3-hex Toxic tile and Toxic Rock Outcrops (1 and 3).
- **Under the hood**: Tests, security, and tidiness.

Oct-18-2026
TLDR: Click and drag _most_ pieces, including multi-selected pieces. Better piece previews. Saved user settings.

- **Desktop App: fullscreen no longer crashes**: Clicking "Enter fullscreen" in the desktop app crashed it. Now it makes the app window fullscreen, and "Exit fullscreen" brings it back.
- **Auto zoom to the map, every time**: This was happening sometimes, now it should always work
- **Drag a piece to move it**: Drag and drop a piece once it is selected. (Works on most pieces: not laur wall stuff, ladders, battlements, roadwalls)
- **Drag several pieces together**: You can drag your multi-selected pieces. (Unless one is unsupported)
- **Preview before you place**: Hovering with the pen shows a green / orange / red footprint for where a piece would go
- **Placement rules match the real pieces**: Only a castle wall bottom or wall walk connects to the top of a castle wall; battlements, road walls and rope ladders can't go on a castle wall; a castle arch must be placed on land; triangle and square Laur pillars can't stack on each other; Laur wall add-ons need a pillar and can't go on a castle wall. Placing a piece so it hangs off the edge of the map is blocked with a message instead of half-working.
- **Ships**: Placing a ship bow near the map edge no longer crashes. The section on the bow/wall that wasn't highlighting correctly, does now.
- **Lingering preview pollution**: The ghost preview could tint the real pieces' colors. Fixed.
- **Map autosaves**: Our localStorage strategy looked like it was written by a Nagrub and threw errors like it was Jotun. It's way smarter now.
- **Remembers your settings**: Your settings, your pen mode and size, and light positions are remembered between visits (this replaces the earlier note that light positions weren't saved after reloading). New **Reset settings** and **Reset lights** buttons put them back.
- **Skipped pieces are reported when you load a map**: Maps with pieces this version doesn't know (for example from a newer version, or a Virtualscape file with unmapped codes) now load without them and show one warning listing what was skipped, instead of crashing or silently dropping them.
- **Crash reports**: The crash report dialog is now a simple anonymous feedback form. It used to ask for your name and email, which was a weird default.
- **Under the hood**: Dependency security fixes (build tools and the desktop updater's TLS library), a much larger automated test suite, and browser tests that run on every pull request.

Oct-17-2026

- **Altitude Smart Placement**: When you go to place a multi-hex piece, if it can't fit on that level, the app will check all the levels above it to see if it fits there.
- **Light controls and remembered positions**: With lights and shadows enabled, use the new **Show Light Controls** toggle in the View tab to hide the repositioning handles without changing the lighting. Moved lights keep their positions when lighting is turned off and back on during the current session; positions are not saved in map files or restored after reloading the app.
- **Stack fluid tiles on fluid tiles**: Water (and other fluid/half-height tiles) can now be placed on top of another fluid tile, and it rises half a level instead of a full level. Solid tiles can be placed on top of these half-level stacks. The level slider, hotkeys and SVG export include the half levels, and when every selected piece is a stacked fluid tile you get buttons to move it up or down half a level. Glyphs and start zones still go on a whole level above the map.
- **Convert start zone pieces**: Select start zone pieces, you can convert them to other start zone colors/players
- **Fluid tiles no longer see-through in 3D**: The transparency looked wrong with fluid stacked on fluid, so fluid tiles are now solid colors
- **Focus a piece: no more fade**: The focus button now just moves the camera to frame the piece, without fading out everything else

Sep-27-2026

- **Hotkeys 1-5 map to sizes 1,2,3,7,24, 6-7 map to other sizes**: Many terrains have 5 "standard" sizes: 1,2,3,7, & 24-hexes. Now, when you have a solid or fluid (AKA full-height or half-height) terrain selected as your pen mode, the hotkeys numbered 1-5 will map to those 5 standards sizes. So pressing "5" will always select the 24-hexer for a terrain, or do nothing if there is no 24-hexer for that terrain Some terrains have a special size, like the marvel concrete 6-hex piece, or the ice/glacier 4-hex and 6-hex, or the castle wall-walk 7-hex and 9-hex. These special sizes will map to hotkeys 6-7 for all terrains.
- **Desktop App now auto-updates**: When you start the app, it will check if there is a new version, and safely upgrade/restart if you confirm. I have only tested this on linux, not windows or mac.
- **New way to load map: paste in URL**: The desktop app did not have a way to load URL-shared maps, now you just paste the URL into a text box and you can load the map. This feature is also on the website.

Sep-23-2026

- **3D Asphalt color**: Now with less blue
- **3D Legacy StartZone**: They were displaying at a right angle, fixed
- **PDF format condensed cover sheet**: As requested, new format puts the inventory right on the cover sheet, allowing a 5 level map to be printed double-sided onto 1 sheet of paper.
- **PDF/SVG StartZone render on own level**: It wasn't displaying properly, now it is
- **PDF level logo alignment**: The StartZone/Glyph level was not aligning, should be better
- **Tile Letters on 2-hexers**: Now the letter will always display on the left-most hex

Sep-12-2026

- **3D StartZone previews**: See a preview now before you place a start zone
- **Desktop App**: The app, when published to the web, will also be published as 3 desktop app downloads for Mac/Windows/Linux, and install instructions
- **Hex Height Text: Toxic Water**: White text for hex height was not visible on toxic water, switched to black
- **Fix Memory Leaks/Instancing Subterrains**: Code changes were made to further minimize RAM usage, improve graphics performance, improve ray casting speed

Sep-08-2026

- **StartZone bugs: conflicting with ruins**: StartZones will no longer conflict with other pieces they are placed next to, like ruins and fortified wall. Also, clicking a hex with a StartZone will no longer place a duplicate.
- **PDF: Bugfix: small map level on last page**: If you had a page with less than 3 map levels on it, they would print too small
- Some changes to make the SVG export images more friendly with other software

- **PDF/SVG tile letters**: Many full-height and half-height tiles now have a letter on their tile as an abbreviation for their terrain, to help visually distinguish them in another way. This matches contemporary maps such as the 2026 GenCon map build instructions.
- **Bugfix for roadwall**: The roadwall has had a strange bug where it displays in the center of the hex and does not visually "fit" right

Sep-04-2026

- **PDF formats full text**: Both formats now display map notes, required sets
- **Bugfix for convert liquid=>solid**: Display was going wonky when you converted fluid terrain to solid terrain. (half-height to full-height)
- **PDF/SVG Level Logos**: Toggle on/off, now the level logo from official publications can be on your build instructions. Also, 2D/SVG exports of map levels will have the level logo in the export for you to use in your own editing software

- **PDF Tile Borders: Black & Blue**: When PDF Color Borders is disabled, which is the default, then full-height tiles will have black borders, and half-height tiles will have blue borders. This will differentiate Asphalt from Shadow easily, and hopefully not overload the colors present too much.
- **Marvel Ruin Bug**: Hex heights should now display properly underneath a marvel ruin (with wall, 2 hex heights were missing, with wall destroyed, 4 hex heights were missing)
- **Ancient terrain color**: updated in 3D render
- **PDF Laur Wall/Pillars**: updated to mirror the 2D view/contemporary styles
- **PDF Grid Lines toggle**: show grid lines under sublevel, or over sublevels

Sep-02-2026

- Feature: Middle-click a placed piece to select it as the current pen mode (with hotkey shift+z to do it with a left-click)
- Feature: Share URL for build instructions - regular URL and Markdown link buttons (you can link directly to your map's build instructions, but the map image & map notes you may have on your computer will NOT transfer)
- Improvement: More legible personal piece inventory editing - clearer layout
- Improvement: Hotkey text shown on relevant camera buttons, with tooltip on hover
- Bug: Fixed camera zoom issue on newly created maps

Aug-30-2026

- Bug:color: Share-URL button broke when trying to share a map with a picture
- Feature: PDF Layout Format option (1 page coversheet) available in View tab
- An option that applies to all views: Enable/Disable legacy start zones. This just means opting between circles and Virtualscape based colors, or hexagons and contemporary colors
- Color changes: 3D display color of wellspring water, 3D lights now all use white light, PDF Heroscape logo is now black, laur short wall was getting wrong sublevel color in SVG
- View tab: Only the options for current view are shown (3D, 2D, or PDF)
