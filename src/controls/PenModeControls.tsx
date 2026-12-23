import type React from 'react'
import { createContext, useContext, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TouchHelp } from '@/components/ui/touch-help'
import { BsHexagonHalf } from 'react-icons/bs'
import { FaMountainCity } from 'react-icons/fa6'
import {
  FcAddColumn,
  FcAddDatabase,
  FcEnteringHeavenAlive,
} from 'react-icons/fc'
import {
  GiAncientRuins,
  GiArrowCursor,
  GiCastle,
  GiCrenulatedShield,
  GiJungle,
  GiLadder,
  GiMushroom,
  GiPalmTree,
  GiPineTree,
  GiStoneWall,
  GiWhiteTower,
} from 'react-icons/gi'
import { LiaMountainSolid } from 'react-icons/lia'
import { PiCastleTurretLight } from 'react-icons/pi'
import {
  TbCircleNumber1Filled,
  TbCircleNumber2Filled,
  TbCircleNumber3Filled,
  TbCircleNumber4Filled,
  TbCircleNumber5Filled,
  TbCircleNumber6Filled,
  TbCircleNumber7Filled,
  TbCircleNumber8Filled,
  TbColorPicker,
  TbHexagon,
  TbHexagonLetterC,
  TbHexagonLetterE,
  TbHexagonLetterPFilled,
  TbHexagonLetterS,
  TbHexagonLetterTFilled,
  TbHexagonNumber1Filled,
  TbHexagonNumber2Filled,
  TbHexagonNumber3Filled,
  TbHexagonNumber4Filled,
  TbHexagonNumber5Filled,
  TbHexagonNumber6Filled,
  TbHexagonNumber7Filled,
  TbHexagonNumber8Filled,
  TbHexagonalPyramid,
  TbHexagons,
} from 'react-icons/tb'
import {
  c3vGlyphs,
  c3vPlaytestGlyphs,
  customGlyphs,
  marvelGlyphs,
  powerGlyphs,
  treasureGlyphs,
} from '../data/glyphs'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { piecesSoFar } from '../data/pieces'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import { isPieceOfferedForVC } from '../data/vcContent'
import { CommunityContentSwitch } from '../layout/CommunityContentSwitch'
import useBoundStore from '../store/store'
import {
  HexTerrain,
  type HexoscapeGlyph,
  PICK_PEN_MODE,
  PiecePrefixes,
  Pieces,
  SELECT_PEN_MODE,
} from '../types'
import {
  getAvailableLandPrefixesForInventory,
  getAvailableLandPrefixesForSets,
  getEffectiveTerrainConstraintInventory,
  hasActiveTerrainConstraints,
  isPenModePieceAvailable,
} from '../utils/terrain-constraints'
import { hexTerrainColor, svgColors } from '../world/maphex/hexColors'
import { HotkeyText } from './HotKeyText'
import { useHotkeyConfig } from './useHotkeyConfig'

type FilteredMenuItemProps = {
  /** Leave out for a group heading row (not selectable). */
  value?: string
  title?: string
  disabled?: boolean
  children: React.ReactNode
}

const MenuItemFilterContext = createContext<(value: unknown) => boolean>(
  () => true,
)

const MenuItem = ({
  value,
  title,
  disabled,
  children,
}: FilteredMenuItemProps) => {
  const shouldShowMenuValue = useContext(MenuItemFilterContext)
  if (!shouldShowMenuValue(value)) {
    return null
  }
  if (value === undefined) {
    return (
      <div
        title={title}
        className="flex min-h-9 select-none items-center px-4 py-1.5 text-sm opacity-40"
      >
        {children}
      </div>
    )
  }
  return (
    <SelectItem value={value} title={title} disabled={disabled}>
      <span className="flex items-center">{children}</span>
    </SelectItem>
  )
}

/** Icon slot at the start of a pen mode row (MUI ListItemIcon). */
const ListItemIcon = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex min-w-9 shrink-0 items-center">{children}</span>
)

const allGlyphs = [
  ...powerGlyphs,
  ...treasureGlyphs,
  ...customGlyphs,
  ...c3vGlyphs,
  ...marvelGlyphs,
  ...c3vPlaytestGlyphs,
]

/** The text shown in the closed Pen Mode field for a pen mode value. */
export function penModeLabel(mode: string): string {
  if (mode === SELECT_PEN_MODE) return 'Select'
  if (mode === PICK_PEN_MODE) return 'Select Piece as Pen Mode'
  if (mode === OBJECTIVE_MARKER_PEN_MODE) return 'Objective Marker'
  const piece = piecesSoFar[mode]
  if (piece) return piece.title
  if (mode.startsWith(PiecePrefixes.glyph)) {
    const id = mode.slice(PiecePrefixes.glyph.length)
    const glyph = allGlyphs.find((g) => g.id === id)
    if (glyph) return glyph.name
  }
  const text = penModeText[mode]
  return text ? text.replace(/\b\w/g, (c) => c.toUpperCase()) : mode
}

const StartZoneIcon = ({
  zone,
  pieceId,
}: {
  zone: number
  pieceId: string
}) => {
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const circleMap = {
    1: TbCircleNumber1Filled,
    2: TbCircleNumber2Filled,
    3: TbCircleNumber3Filled,
    4: TbCircleNumber4Filled,
    5: TbCircleNumber5Filled,
    6: TbCircleNumber6Filled,
    7: TbCircleNumber7Filled,
    8: TbCircleNumber8Filled,
  } as const
  const hexagonMap = {
    1: TbHexagonNumber1Filled,
    2: TbHexagonNumber2Filled,
    3: TbHexagonNumber3Filled,
    4: TbHexagonNumber4Filled,
    5: TbHexagonNumber5Filled,
    6: TbHexagonNumber6Filled,
    7: TbHexagonNumber7Filled,
    8: TbHexagonNumber8Filled,
  } as const
  const zoneKey = zone as keyof typeof circleMap
  const CircleIcon = circleMap[zoneKey]
  const HexagonIcon = hexagonMap[zoneKey]
  return useLegacyStartZones ? (
    <CircleIcon
      title="This is the color of the startzone circle in 3D & PDF view"
      color={hexTerrainColor[pieceId]}
    />
  ) : (
    <HexagonIcon
      title="This is the color of the startzone hexagon in 2D/SVG view"
      color={svgColors[pieceId]}
    />
  )
}

export default function PenModeControls() {
  const penMode = useBoundStore((state) => state.penMode)
  const showHotkeyHints = useHotkeyHintVisibility()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const lastPenMode = useBoundStore((state) => state.lastPenMode)
  const lastPenSize = useBoundStore((state) => state.lastPenSize)
  const setsUsed = useBoundStore((state) => state.hexMap.setsUsed)
  const terrainConstraintSource = useBoundStore(
    (state) => state.terrainConstraintSource,
  )
  const customConstraintInventory = useBoundStore(
    (state) => state.customConstraintInventory,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (state) => state.customConstraintInventoryFileName,
  )
  const userPieceInventory = useBoundStore((state) => state.userPieceInventory)
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )
  const togglePenMode = useBoundStore((state) => state.togglePenMode)
  const toggleIsEditMapDialogOpen = useBoundStore(
    (state) => state.toggleIsEditMapDialogOpen,
  )
  const genericSolidCapColor = useBoundStore((s) => s.genericSolidCapColor)
  const genericFluidCapColor = useBoundStore((s) => s.genericFluidCapColor)
  const handleChange = (mode: string) => {
    togglePenMode(
      mode,
      mode === lastPenMode ? { preferredSize: lastPenSize } : undefined,
    )
  }
  const penModeHotkey = (action: string) => {
    const hotkey = hotkeyLookup[action]
    return hotkey ? <HotkeyText text={hotkey} /> : null
  }
  const currentGlyph = penMode.startsWith(PiecePrefixes.glyph)
    ? allGlyphs.find(
        (glyph) => glyph.id === penMode.slice(PiecePrefixes.glyph.length),
      )
    : undefined
  const penModeTrigger = (
    <SelectTrigger
      ref={triggerRef}
      id="pen-terrain-select"
      aria-labelledby="pen-terrain-select-label"
      className="rounded-b-none border-0 border-muted-foreground border-b bg-white/[0.09] hover:bg-white/[0.13]"
    >
      <SelectValue>{(value: string) => penModeLabel(value ?? '')}</SelectValue>
    </SelectTrigger>
  )
  const pickTooltip = showHotkeyHints
    ? 'Click a piece to make it the pen mode (middle-click does this in any pen mode)'
    : 'Tap a piece to make it the pen mode'
  const getGlyphColor = (g: HexoscapeGlyph) => {
    return g.type === 'power'
      ? hexTerrainColor.glyphPower
      : g.type === 'treasure'
        ? hexTerrainColor.glyphTreasure
        : 'white'
  }
  const constrainedInventory = useMemo(() => {
    return getEffectiveTerrainConstraintInventory({
      setsUsed,
      terrainConstraintSource,
      customConstraintInventory,
      userPieceInventory,
    })
  }, [
    customConstraintInventory,
    setsUsed,
    terrainConstraintSource,
    userPieceInventory,
  ])
  const hasSetConstraints = hasActiveTerrainConstraints({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventoryFileName,
  })
  const availableLandPrefixes = useMemo(() => {
    return terrainConstraintSource === 'setsUsed'
      ? getAvailableLandPrefixesForSets(setsUsed)
      : getAvailableLandPrefixesForInventory(constrainedInventory)
  }, [constrainedInventory, setsUsed, terrainConstraintSource])
  const alwaysVisiblePenValues = useMemo(
    () =>
      new Set<string>([
        SELECT_PEN_MODE,
        PICK_PEN_MODE,
        OBJECTIVE_MARKER_PEN_MODE,
        lastPenMode,
        Pieces.glyphPower,
        Pieces.glyphTreasure,
        Pieces.startZone1,
        Pieces.startZone2,
        Pieces.startZone3,
        Pieces.startZone4,
        Pieces.startZone5,
        Pieces.startZone6,
        Pieces.startZone7,
        Pieces.startZone8,
      ]),
    [lastPenMode],
  )
  const filteredPrefixModes = new Set<string>([
    PiecePrefixes.grass,
    PiecePrefixes.rock,
    PiecePrefixes.sand,
    PiecePrefixes.road,
    PiecePrefixes.wallWalk,
    PiecePrefixes.lavaField,
    PiecePrefixes.snow,
    PiecePrefixes.concrete,
    PiecePrefixes.asphalt,
    PiecePrefixes.swamp,
    PiecePrefixes.dungeon,
    PiecePrefixes.toxic,
    PiecePrefixes.ancientTerrain,
    PiecePrefixes.wood,
    PiecePrefixes.water,
    PiecePrefixes.wellspringWater,
    PiecePrefixes.toxicWater,
    PiecePrefixes.ice,
    PiecePrefixes.lava,
    PiecePrefixes.swampWater,
    PiecePrefixes.shadow,
    PiecePrefixes.generic,
    PiecePrefixes.genericFluid,
  ])
  const isPieceAvailable = (pieceID: string) => {
    return isPenModePieceAvailable(
      pieceID,
      constrainedInventory,
      hasSetConstraints,
    )
  }
  const isPrefixAvailable = (prefix: string) => {
    if (!hasSetConstraints) {
      return true
    }
    return availableLandPrefixes.has(prefix)
  }
  const shouldShowMenuValue = (value: unknown) => {
    // Community custom (VC) pieces only with Include VC unit/terrain data on
    if (
      typeof value === 'string' &&
      value !== penMode &&
      !isPieceOfferedForVC(value, includeVCContent)
    ) {
      return false
    }
    if (!hasSetConstraints) {
      return true
    }
    if (typeof value !== 'string') {
      return true
    }
    if (
      value === penMode ||
      alwaysVisiblePenValues.has(value) ||
      value.startsWith(PiecePrefixes.startZone) ||
      value.startsWith(PiecePrefixes.glyph)
    ) {
      return true
    }
    if (filteredPrefixModes.has(value)) {
      return isPrefixAvailable(value)
    }
    return isPieceAvailable(value)
  }
  const { hotkeyLookup } = useHotkeyConfig()
  const closedByChoiceRef = useRef(false)
  // After a choice, keep focus off the trigger: a closed Select reads letters
  // as type-to-search and arrows as "open", so it would act on the app's
  // hotkeys. Focus passes through the trigger so Tab continues from there.
  // Any other close (Escape, outside click) returns focus to the trigger.
  const getFinalFocus = () => {
    if (!closedByChoiceRef.current) return true
    triggerRef.current?.focus({ preventScroll: true })
    triggerRef.current?.blur()
    return false
  }
  return (
    <MenuItemFilterContext.Provider value={shouldShowMenuValue}>
      <div className="flex w-full flex-col">
        <Select
          value={penMode}
          onValueChange={(value) => {
            if (typeof value === 'string') handleChange(value)
          }}
          onOpenChange={(_, { reason }) => {
            closedByChoiceRef.current = reason === 'item-press'
          }}
        >
          <span
            id="pen-terrain-select-label"
            className="px-3 pt-1 text-muted-foreground text-xs"
          >
            Pen Mode
          </span>
          {/* Always wrapped, so choosing a glyph doesn't rebuild the trigger */}
          <TouchHelp
            label={currentGlyph ? `Glyph of ${currentGlyph.name}` : 'Pen Mode'}
            text={
              currentGlyph &&
              `Glyph of ${currentGlyph.name}: ${currentGlyph.description}`
            }
          >
            {penModeTrigger}
          </TouchHelp>
          <SelectContent
            alignItemWithTrigger={false}
            finalFocus={getFinalFocus}
          >
            <MenuItem value={SELECT_PEN_MODE}>
              <ListItemIcon>
                <GiArrowCursor />
              </ListItemIcon>
              <span>Select</span>
              <HotkeyText text={hotkeyLookup.togglePenModeSelect} />
            </MenuItem>

            <MenuItem value={PICK_PEN_MODE} title={pickTooltip}>
              <ListItemIcon>
                <TbColorPicker />
              </ListItemIcon>
              <span>Select Piece as Pen Mode</span>
              <HotkeyText text={hotkeyLookup.togglePenModePick} />
            </MenuItem>

            <MenuItem value={lastPenMode}>
              <ListItemIcon>
                <GiArrowCursor />
              </ListItemIcon>
              <span>{`Last used: ${penModeText?.[lastPenMode] ?? piecesSoFar?.[lastPenMode]?.title ?? ''}`}</span>
              <HotkeyText text={hotkeyLookup.togglePenModeLast} />
            </MenuItem>

            <SelectSeparator />
            <MenuItem value={OBJECTIVE_MARKER_PEN_MODE}>
              <ListItemIcon>
                <TbHexagonNumber1Filled />
              </ListItemIcon>
              <span
                title={
                  showHotkeyHints
                    ? 'M selects black markers; Shift+M selects white markers.'
                    : undefined
                }
              >
                Objective Marker
              </span>
              <HotkeyText text="m / shift+m" />
            </MenuItem>
            <SelectSeparator />
            {/* TERRAIN TYPES BEGIN */}

            <MenuItem value={PiecePrefixes.grass}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.grass} />
              </ListItemIcon>
              <span>Grass</span>
              <HotkeyText text={hotkeyLookup.togglePenModeGrass} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.rock}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.rock} />
              </ListItemIcon>
              <span>Rock</span>
              <HotkeyText text={hotkeyLookup.togglePenModeRock} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.sand}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.sand} />
              </ListItemIcon>
              <span>Sand</span>
              <HotkeyText text={hotkeyLookup.togglePenModeSand} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.road}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.road} />
              </ListItemIcon>
              <span>Road</span>
              <HotkeyText text={hotkeyLookup.togglePenModeRoad} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.wallWalk}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.road} />
              </ListItemIcon>
              <span>Wall Walk</span>
              <HotkeyText text={hotkeyLookup.togglePenModeWallWalk} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.lavaField}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.lavaField} />
              </ListItemIcon>
              <span>Lava Field</span>
              <HotkeyText text={hotkeyLookup.togglePenModeLavaField} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.snow}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.snow} />
              </ListItemIcon>
              <span>Snow</span>
              <HotkeyText text={hotkeyLookup.togglePenModeSnow} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.concrete}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.concrete} />
              </ListItemIcon>
              <span>Concrete</span>
              <HotkeyText text={hotkeyLookup.togglePenModeConcrete} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.asphalt}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.rock} />
              </ListItemIcon>
              <span>Asphalt</span>
              <HotkeyText text={hotkeyLookup.togglePenModeAsphalt} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.swamp}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.swampCap} />
              </ListItemIcon>
              <span>Swamp</span>
              <HotkeyText text={hotkeyLookup.togglePenModeSwamp} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.dungeon}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.dungeon} />
              </ListItemIcon>
              <span>Dungeon</span>
              <HotkeyText text={hotkeyLookup.togglePenModeDungeon} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.toxic}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.toxicWater} />
              </ListItemIcon>
              <span>Toxic</span>
              <HotkeyText text={hotkeyLookup.togglePenModeToxic} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.ancientTerrain}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.ancientTerrain} />
              </ListItemIcon>
              <span>Ancient Terrain</span>
              <HotkeyText text={hotkeyLookup.togglePenModeAncientTerrain} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.wood}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor.wood} />
              </ListItemIcon>
              <span>Wood</span>
              <HotkeyText text={hotkeyLookup.togglePenModeWood} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.generic}>
              <ListItemIcon>
                <TbHexagons color={genericSolidCapColor} />
              </ListItemIcon>
              <span>Generic</span>
              {penModeHotkey('togglePenModeGeneric')}
            </MenuItem>
            <SelectSeparator />

            {/* FLUID LAND BEGIN */}
            <MenuItem value={PiecePrefixes.water}>
              <ListItemIcon>
                <BsHexagonHalf color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>Water</span>
              <HotkeyText text={hotkeyLookup.togglePenModeWater} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.wellspringWater}>
              <ListItemIcon>
                <BsHexagonHalf color={hexTerrainColor.wellspringWater} />
              </ListItemIcon>
              <span>Wellspring Water</span>
              <HotkeyText text={hotkeyLookup.togglePenModeWellspringWater} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.toxicWater}>
              <ListItemIcon>
                <BsHexagonHalf color={hexTerrainColor.toxicWater} />
              </ListItemIcon>
              <span>Toxic Water</span>
              <HotkeyText text={hotkeyLookup.togglePenModeToxicWater} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.ice}>
              <ListItemIcon>
                <BsHexagonHalf color={hexTerrainColor.ice} />
              </ListItemIcon>
              <span>Ice</span>
              <HotkeyText text={hotkeyLookup.togglePenModeIce} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.lava}>
              <ListItemIcon>
                <BsHexagonHalf color={hexTerrainColor.lava} />
              </ListItemIcon>
              <span>Molten Lava</span>
              <HotkeyText text={hotkeyLookup.togglePenModeLava} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.swampWater}>
              <ListItemIcon>
                <BsHexagonHalf color={hexTerrainColor.swampWater} />
              </ListItemIcon>
              <span>Swamp Water</span>
              <HotkeyText text={hotkeyLookup.togglePenModeSwampWater} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.shadow}>
              <ListItemIcon>
                <BsHexagonHalf color={hexTerrainColor.castle} />
              </ListItemIcon>
              <span>Shadow</span>
              <HotkeyText text={hotkeyLookup.togglePenModeShadow} />
            </MenuItem>
            <MenuItem value={PiecePrefixes.genericFluid}>
              <ListItemIcon>
                <BsHexagonHalf color={genericFluidCapColor} />
              </ListItemIcon>
              <span>Generic (fluid)</span>
              {penModeHotkey('togglePenModeGenericFluid')}
            </MenuItem>

            <SelectSeparator />

            {/* LAUR WALL */}
            <MenuItem value={Pieces.laurWallSquarePillar}>
              <ListItemIcon>
                <GiWhiteTower color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallSquarePillar].title}</span>
              {penModeHotkey('togglePenModeLaurWall')}
            </MenuItem>
            <MenuItem value={Pieces.laurWallPillarStackable}>
              <ListItemIcon>
                <GiWhiteTower color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallPillarStackable].title}</span>
            </MenuItem>
            <MenuItem value={Pieces.laurWallTrianglePillar}>
              <ListItemIcon>
                <GiWhiteTower color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallTrianglePillar].title}</span>
            </MenuItem>
            <MenuItem value={Pieces.laurWallRuin1}>
              <ListItemIcon>
                <FcAddColumn color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>Laur Wall Ruins</span>
            </MenuItem>
            {/* <MenuItem value={Pieces.laurWallRuin2}>
          <ListItemIcon>
            <FcAddColumn color={hexTerrainColor.water} />
          </ListItemIcon>
          <span>Laur Wall Ruins</span>
        </MenuItem> */}
            {/* <MenuItem value={Pieces.laurWallRuin3}>
          <ListItemIcon>
            <FcAddColumn color={hexTerrainColor.water} />
          </ListItemIcon>
          <span>Laur Wall Ruins</span>
        </MenuItem> */}
            <MenuItem value={Pieces.laurWallShort}>
              <ListItemIcon>
                <FcAddDatabase color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallShort].title}</span>
            </MenuItem>
            <MenuItem value={Pieces.laurWallShortStackable}>
              <ListItemIcon>
                <FcAddDatabase color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallShortStackable].title}</span>
            </MenuItem>
            <MenuItem value={Pieces.laurWallLong}>
              <ListItemIcon>
                <FcAddDatabase color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallLong].title}</span>
            </MenuItem>
            <MenuItem value={Pieces.laurWallLongStackable}>
              <ListItemIcon>
                <FcAddDatabase color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallLongStackable].title}</span>
            </MenuItem>
            <MenuItem value={Pieces.laurWallArch}>
              <ListItemIcon>
                <FcEnteringHeavenAlive color={hexTerrainColor.water} />
              </ListItemIcon>
              <span>{piecesSoFar[Pieces.laurWallArch].title}</span>
            </MenuItem>
            <SelectSeparator />

            {/* VOID AND PYLONS (community custom, VC) */}
            {includeVCContent && [
              <MenuItem key={Pieces.voidMarker} value={Pieces.voidMarker}>
                <ListItemIcon>
                  <TbHexagon color={hexTerrainColor.voidMat} />
                </ListItemIcon>
                <span>{piecesSoFar[Pieces.voidMarker].title}</span>
              </MenuItem>,
              <MenuItem key={Pieces.voidMat} value={Pieces.voidMat}>
                <ListItemIcon>
                  <TbHexagons color={hexTerrainColor.voidMat} />
                </ListItemIcon>
                <span>{piecesSoFar[Pieces.voidMat].title}</span>
              </MenuItem>,
              <MenuItem key={Pieces.twoWayPylon} value={Pieces.twoWayPylon}>
                <ListItemIcon>
                  <GiWhiteTower color={hexTerrainColor.voidPylon} />
                </ListItemIcon>
                <span>{piecesSoFar[Pieces.twoWayPylon].title}</span>
              </MenuItem>,
              <MenuItem key={Pieces.threeWayPylon} value={Pieces.threeWayPylon}>
                <ListItemIcon>
                  <GiWhiteTower color={hexTerrainColor.voidPylon} />
                </ListItemIcon>
                <span>{piecesSoFar[Pieces.threeWayPylon].title}</span>
              </MenuItem>,
              <MenuItem
                key={Pieces.deflectorShield}
                value={Pieces.deflectorShield}
              >
                <ListItemIcon>
                  <GiCrenulatedShield color={hexTerrainColor.deflectorShield} />
                </ListItemIcon>
                <span>{piecesSoFar[Pieces.deflectorShield].title}</span>
              </MenuItem>,
              <SelectSeparator key="void-and-pylons-divider" />,
            ]}

            {/* RUINS */}
            <MenuItem value={Pieces.ruins2}>
              <ListItemIcon>
                <GiAncientRuins color={hexTerrainColor.ruin} />
              </ListItemIcon>
              <span>Ruins 2</span>
              {penModeHotkey('togglePenModeRuins')}
            </MenuItem>
            <MenuItem value={Pieces.ruins3}>
              <ListItemIcon>
                <GiAncientRuins color={hexTerrainColor.ruin} />
              </ListItemIcon>
              <span>Ruins 3</span>
            </MenuItem>
            <MenuItem value={Pieces.fortifiedWall}>
              <ListItemIcon>
                <GiAncientRuins color={hexTerrainColor.ruin} />
              </ListItemIcon>
              <span>Fortified Wall</span>
              {penModeHotkey('togglePenModeFortifiedWall')}
            </MenuItem>
            <SelectSeparator />

            {/* Trees */}
            <MenuItem value={Pieces.snowTree10}>
              <ListItemIcon>
                <GiPineTree color={hexTerrainColor.snow} />
              </ListItemIcon>
              <span>Snow Tree 10</span>
              {penModeHotkey('togglePenModeSnowTree')}
            </MenuItem>
            <MenuItem value={Pieces.snowTree12}>
              <ListItemIcon>
                <GiPineTree color={hexTerrainColor.snow} />
              </ListItemIcon>
              <span>Snow Tree 12</span>
            </MenuItem>
            <MenuItem value={Pieces.tree10}>
              <ListItemIcon>
                <GiPineTree color={hexTerrainColor.grass} />
              </ListItemIcon>
              <span>Tree 10</span>
              {penModeHotkey('togglePenModeEvergreenTree')}
            </MenuItem>
            <MenuItem value={Pieces.tree11}>
              <ListItemIcon>
                <GiPineTree color={hexTerrainColor.grass} />
              </ListItemIcon>
              <span>Tree 11</span>
            </MenuItem>
            <MenuItem value={Pieces.tree12}>
              <ListItemIcon>
                <GiPineTree color={hexTerrainColor.grass} />
              </ListItemIcon>
              <span>Tree 12</span>
            </MenuItem>
            <MenuItem value={Pieces.tree415}>
              <ListItemIcon>
                <GiPineTree color={hexTerrainColor.grass} />
              </ListItemIcon>
              <span>Big Tree 15</span>
            </MenuItem>

            {/* Jungle Palm / Brush begin */}
            <SelectSeparator />

            <MenuItem value={Pieces.brush9}>
              <ListItemIcon>
                <GiJungle color={hexTerrainColor.ticallaBrush1} />
              </ListItemIcon>
              <span>Ticalla Brush 9</span>
              {penModeHotkey('togglePenModeTicallaUnderbrush')}
            </MenuItem>
            <MenuItem value={Pieces.palm14}>
              <ListItemIcon>
                <GiPalmTree color={hexTerrainColor.ticallaPalmModel2} />
              </ListItemIcon>
              <span>Ticalla Palm 14</span>
              {penModeHotkey('togglePenModeTicallaPalm')}
            </MenuItem>
            <MenuItem value={Pieces.palm15}>
              <ListItemIcon>
                <GiPalmTree
                  scale={'110%'}
                  color={hexTerrainColor.ticallaPalmModel2}
                />
              </ListItemIcon>
              <span>Ticalla Palm 15</span>
            </MenuItem>
            <MenuItem value={Pieces.palm16}>
              <ListItemIcon>
                <GiPalmTree
                  scale={'120%'}
                  color={hexTerrainColor.ticallaPalmModel2}
                />
              </ListItemIcon>
              <span>Ticalla Palm 16</span>
            </MenuItem>
            <MenuItem value={Pieces.swampBrush10}>
              <ListItemIcon>
                <GiJungle color={hexTerrainColor.swampUnderbrush1} />
              </ListItemIcon>
              <span>Swamp Underbrush 10</span>
              {penModeHotkey('togglePenModeSwampUnderbrush')}
            </MenuItem>
            <MenuItem value={Pieces.laurBrush10}>
              <ListItemIcon>
                <GiJungle color={hexTerrainColor.laurBrush1} />
              </ListItemIcon>
              <span>Laur Brush 10</span>
              {penModeHotkey('togglePenModeLaurUnderbrush')}
            </MenuItem>
            <MenuItem value={Pieces.laurPalm13}>
              <ListItemIcon>
                <GiPalmTree scale={'120%'} color={hexTerrainColor.laurPalm2} />
              </ListItemIcon>
              <span>Laur Palm 13</span>
              {penModeHotkey('togglePenModeLaurJungleTree')}
            </MenuItem>
            <MenuItem value={Pieces.laurPalm14}>
              <ListItemIcon>
                <GiPalmTree scale={'120%'} color={hexTerrainColor.laurPalm2} />
              </ListItemIcon>
              <span>Laur Palm 14</span>
            </MenuItem>
            <MenuItem value={Pieces.laurPalm15}>
              <ListItemIcon>
                <GiPalmTree scale={'120%'} color={hexTerrainColor.laurPalm2} />
              </ListItemIcon>
              <span>Laur Palm 15</span>
            </MenuItem>

            {/* Shroudshrooms */}
            <SelectSeparator />
            <MenuItem value={Pieces.shroudshroom7}>
              <ListItemIcon>
                <GiMushroom
                  scale={'120%'}
                  color={hexTerrainColor.shroudshroomLightPurple}
                />
              </ListItemIcon>
              <span>Shroudshroom 7</span>
              {penModeHotkey('togglePenModeShroudshroom')}
            </MenuItem>
            <MenuItem value={Pieces.shroudshroom10}>
              <ListItemIcon>
                <GiMushroom
                  scale={'120%'}
                  color={hexTerrainColor.shroudshroomLightPurple}
                />
              </ListItemIcon>
              <span>Shroudshroom 10</span>
            </MenuItem>
            <MenuItem value={Pieces.shroudshroom13}>
              <ListItemIcon>
                <GiMushroom
                  color={hexTerrainColor.shroudshroomLightPurple}
                  style={{ fontSize: '0.8rem' }}
                />
                <GiMushroom
                  color={hexTerrainColor.shroudshroomLightPurple}
                  style={{
                    fontSize: '0.8rem',
                    marginLeft: '-0.3rem',
                    marginTop: '0.2rem',
                  }}
                />
                <GiMushroom
                  color={hexTerrainColor.shroudshroomLightPurple}
                  style={{ fontSize: '0.8rem', marginLeft: '-0.3rem' }}
                />
              </ListItemIcon>
              <span>Shroudshroom 13</span>
            </MenuItem>

            {/* Shores of Valhalla */}
            <SelectSeparator />
            <MenuItem value={Pieces.cannon}>
              <ListItemIcon>
                <TbHexagonLetterC color={hexTerrainColor.cannonCarriage} />
              </ListItemIcon>
              <span>Cannon</span>
            </MenuItem>
            <MenuItem value={Pieces.ropeLadder}>
              <ListItemIcon>
                <GiLadder color={hexTerrainColor.ladder} />
              </ListItemIcon>
              <span>Rope Ladder</span>
            </MenuItem>
            <MenuItem value={Pieces.shipWall}>
              <ListItemIcon>
                <TbHexagonLetterS
                  color={hexTerrainColor[HexTerrain.wood]}
                  style={{ fontSize: '0.8rem' }}
                />
                <TbHexagonLetterS
                  color={hexTerrainColor[HexTerrain.wood]}
                  style={{ fontSize: '0.8rem', marginLeft: '-0.4rem' }}
                />
                <TbHexagonLetterS
                  color={hexTerrainColor[HexTerrain.wood]}
                  style={{ fontSize: '0.8rem', marginLeft: '-0.4rem' }}
                />
              </ListItemIcon>
              <span>Ship Wall</span>
              {penModeHotkey('togglePenModeShip')}
            </MenuItem>
            <MenuItem value={Pieces.shipBow}>
              <ListItemIcon>
                <TbHexagons color={hexTerrainColor[HexTerrain.wood]} />
              </ListItemIcon>
              <span>Ship Bow</span>
            </MenuItem>

            {/* Outcrops / Hive Begin */}
            <SelectSeparator />

            <MenuItem value={Pieces.outcrop1}>
              <ListItemIcon>
                <TbHexagonalPyramid color={hexTerrainColor.dungeon} />
              </ListItemIcon>
              <span>Outcrop 1</span>
              {penModeHotkey('togglePenModeRockOutcrop')}
            </MenuItem>
            <MenuItem value={Pieces.outcrop3}>
              <ListItemIcon>
                <TbHexagonalPyramid
                  color={hexTerrainColor.dungeon}
                  style={{ fontSize: '0.8rem' }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.dungeon}
                  style={{
                    fontSize: '0.8rem',
                    marginLeft: '-0.5rem',
                    marginTop: '0.2rem',
                  }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.dungeon}
                  style={{ fontSize: '0.8rem', marginLeft: '-0.5rem' }}
                />
              </ListItemIcon>
              <span>Outcrop 3</span>
            </MenuItem>
            <MenuItem value={Pieces.lavaRockOutcrop1}>
              <ListItemIcon>
                <TbHexagonalPyramid color={hexTerrainColor.lava} />
              </ListItemIcon>
              <span>Lava Rock Outcrop 1</span>
              {penModeHotkey('togglePenModeLavaRockOutcrop')}
            </MenuItem>
            <MenuItem value={Pieces.lavaRockOutcrop3}>
              <ListItemIcon>
                <TbHexagonalPyramid
                  color={hexTerrainColor.lava}
                  style={{ fontSize: '0.8rem' }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.lava}
                  style={{
                    fontSize: '0.8rem',
                    marginLeft: '-0.5rem',
                    marginTop: '0.2rem',
                  }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.lava}
                  style={{ fontSize: '0.8rem', marginLeft: '-0.5rem' }}
                />
              </ListItemIcon>
              <span>Lava Rock Outcrop 3</span>
            </MenuItem>
            <MenuItem value={Pieces.toxicOutcrop1}>
              <ListItemIcon>
                <TbHexagonalPyramid color={hexTerrainColor[HexTerrain.toxic]} />
              </ListItemIcon>
              <span>Toxic Rock Outcrop 1</span>
              {penModeHotkey('togglePenModeToxicOutcrop')}
            </MenuItem>
            <MenuItem value={Pieces.toxicOutcrop3}>
              <ListItemIcon>
                <TbHexagonalPyramid
                  color={hexTerrainColor[HexTerrain.toxic]}
                  style={{ fontSize: '0.8rem' }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor[HexTerrain.toxic]}
                  style={{
                    fontSize: '0.8rem',
                    marginLeft: '-0.5rem',
                    marginTop: '0.2rem',
                  }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor[HexTerrain.toxic]}
                  style={{ fontSize: '0.8rem', marginLeft: '-0.5rem' }}
                />
              </ListItemIcon>
              <span>Toxic Rock Outcrop 3</span>
            </MenuItem>
            <MenuItem value={Pieces.glacier1}>
              <ListItemIcon>
                <TbHexagonalPyramid color={hexTerrainColor.ice} />
              </ListItemIcon>
              <span>Glacier 1</span>
              {penModeHotkey('togglePenModeGlacier')}
            </MenuItem>
            <MenuItem value={Pieces.glacier3}>
              <ListItemIcon>
                <TbHexagonalPyramid
                  color={hexTerrainColor.ice}
                  style={{ fontSize: '0.8rem' }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.ice}
                  style={{
                    fontSize: '0.8rem',
                    marginLeft: '-0.5rem',
                    marginTop: '0.2rem',
                  }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.ice}
                  style={{ fontSize: '0.8rem', marginLeft: '-0.5rem' }}
                />
              </ListItemIcon>
              <span>Glacier 3</span>
            </MenuItem>
            <MenuItem value={Pieces.glacier4}>
              <ListItemIcon>
                <TbHexagonalPyramid
                  color={hexTerrainColor.ice}
                  style={{
                    fontSize: '0.7rem',
                    marginRight: '-1rem',
                    marginTop: '-0.2rem',
                  }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.ice}
                  style={{ fontSize: '0.8rem' }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.ice}
                  style={{
                    fontSize: '0.8rem',
                    marginLeft: '-0.5rem',
                    marginTop: '0.2rem',
                  }}
                />
                <TbHexagonalPyramid
                  color={hexTerrainColor.ice}
                  style={{
                    fontSize: '0.8rem',
                    marginLeft: '-0.5rem',
                  }}
                />
              </ListItemIcon>
              <span>Glacier 4</span>
            </MenuItem>
            <MenuItem value={Pieces.glacier6}>
              <ListItemIcon>
                <LiaMountainSolid color={hexTerrainColor.ice} />
              </ListItemIcon>
              <span>Glacier 6</span>
            </MenuItem>
            <MenuItem value={Pieces.hive}>
              <ListItemIcon>
                <FaMountainCity color={hexTerrainColor.swampCap} />
              </ListItemIcon>
              <span>Marro Hive 6</span>
              {penModeHotkey('togglePenModeMarroHive')}
            </MenuItem>

            {/* Castle Bases, Walls */}
            <SelectSeparator />
            <MenuItem value={Pieces.castleBaseEnd}>
              <ListItemIcon>
                <TbHexagonLetterE />
              </ListItemIcon>
              <span>Base End</span>
              {penModeHotkey('togglePenModeCastleBaseEnd')}
            </MenuItem>
            <MenuItem value={Pieces.castleBaseStraight}>
              <ListItemIcon>
                <TbHexagonLetterS />
              </ListItemIcon>
              <span>Base Straight</span>
              {penModeHotkey('togglePenModeCastleBaseStraight')}
            </MenuItem>
            <MenuItem value={Pieces.castleBaseCorner}>
              <ListItemIcon>
                <TbHexagonLetterC />
              </ListItemIcon>
              <span>Base Corner</span>
              {penModeHotkey('togglePenModeCastleBaseCorner')}
            </MenuItem>
            <MenuItem
              title="Add castle wall end (base is added automatically if needed)"
              value={Pieces.castleWallEnd}
            >
              <ListItemIcon>
                <PiCastleTurretLight />
                <TbHexagonLetterE />
              </ListItemIcon>
              <span>Wall End</span>
            </MenuItem>
            <MenuItem
              title="Add castle straight wall (base is added automatically if needed)"
              value={Pieces.castleWallStraight}
            >
              <ListItemIcon>
                <PiCastleTurretLight />
                <TbHexagonLetterS />
              </ListItemIcon>
              <span>Wall Straight</span>
              {penModeHotkey('togglePenModeCastleWall')}
              {penModeHotkey('togglePenModeCastleWallStraight')}
            </MenuItem>
            <MenuItem
              title="Add castle wall corner (base is added automatically if needed)"
              value={Pieces.castleWallCorner}
            >
              <ListItemIcon>
                <PiCastleTurretLight />
                <TbHexagonLetterC />
              </ListItemIcon>
              <span>Wall Corner</span>
              {penModeHotkey('togglePenModeCastleWallCorner')}
            </MenuItem>
            <MenuItem value={Pieces.castleArch}>
              <ListItemIcon>
                <GiCastle />
              </ListItemIcon>
              <span>Arch</span>
              {penModeHotkey('togglePenModeCastleArch')}
            </MenuItem>
            <MenuItem value={Pieces.castleArchNoDoor}>
              <ListItemIcon>
                <GiCastle />
              </ListItemIcon>
              <span>Arch (No Door)</span>
              {penModeHotkey('togglePenModeCastleArchNoDoor')}
            </MenuItem>

            {/* RoadWall, Battlements, Ladders */}
            <SelectSeparator />
            <MenuItem value={Pieces.roadWall}>
              <ListItemIcon>
                <GiStoneWall color={hexTerrainColor.concrete} />
              </ListItemIcon>
              <span>Road Wall</span>
              {penModeHotkey('togglePenModeStoneWall')}
            </MenuItem>
            <MenuItem value={Pieces.battlement}>
              <ListItemIcon>
                <GiCrenulatedShield color={hexTerrainColor.concrete} />
              </ListItemIcon>
              <span>Battlement</span>
              {penModeHotkey('togglePenModeBattlement')}
            </MenuItem>
            <MenuItem value={Pieces.ladder}>
              <ListItemIcon>
                <GiLadder color={hexTerrainColor.ladder} />
              </ListItemIcon>
              <span>Ladder</span>
              {penModeHotkey('togglePenModeLadder')}
            </MenuItem>

            {/* Marvel RUINS */}
            <SelectSeparator />
            <MenuItem value={Pieces.marvel}>
              <ListItemIcon>
                <GiAncientRuins color={hexTerrainColor.marvelRuin} />
              </ListItemIcon>
              <span>Marvel Ruins</span>
              {penModeHotkey('togglePenModeMarvelRuin')}
            </MenuItem>
            <MenuItem value={Pieces.marvelBroken}>
              <ListItemIcon>
                <GiAncientRuins color={hexTerrainColor.marvelRuin} />
              </ListItemIcon>
              <span>Marvel Ruins - Wall Destroyed</span>
            </MenuItem>
            <MenuItem value={Pieces.marvelNoUpper}>
              <ListItemIcon>
                <GiAncientRuins color={hexTerrainColor.marvelRuin} />
              </ListItemIcon>
              <span>Marvel Ruins - No Upper Floor</span>
            </MenuItem>
            <MenuItem value={Pieces.marvelNoUpperBroken}>
              <ListItemIcon>
                <GiAncientRuins color={hexTerrainColor.marvelRuin} />
              </ListItemIcon>
              <span>Marvel Ruins - No Upper Floor, Wall Destroyed</span>
            </MenuItem>

            {hasSetConstraints && (
              <>
                <SelectSeparator />
                <div className="px-4 py-2">
                  <span
                    style={{
                      display: 'block',
                      fontSize: '0.8em',
                      marginBottom: '0.35rem',
                      whiteSpace: 'normal',
                    }}
                  >
                    Additional terrain and obstacle options are hidden because
                    this map has active terrain constraints.
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(event) => {
                      event.stopPropagation()
                      toggleIsEditMapDialogOpen(true)
                    }}
                  >
                    Edit Constraints
                  </Button>
                </div>
              </>
            )}

            {/* START ZONES */}
            <SelectSeparator />
            <MenuItem value={Pieces.startZone1}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone1} zone={1} />
              </ListItemIcon>
              <span>Start Zone: P1</span>
            </MenuItem>
            <MenuItem value={Pieces.startZone2}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone2} zone={2} />
              </ListItemIcon>
              <span>Start Zone: P2</span>
            </MenuItem>
            <MenuItem value={Pieces.startZone3}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone3} zone={3} />
              </ListItemIcon>
              <span>Start Zone: P3</span>
            </MenuItem>
            <MenuItem value={Pieces.startZone4}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone4} zone={4} />
              </ListItemIcon>
              <span>Start Zone: P4</span>
            </MenuItem>
            <MenuItem value={Pieces.startZone5}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone5} zone={5} />
              </ListItemIcon>
              <span>Start Zone: P5</span>
            </MenuItem>
            <MenuItem value={Pieces.startZone6}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone6} zone={6} />
              </ListItemIcon>
              <span>Start Zone: P6</span>
            </MenuItem>
            <MenuItem value={Pieces.startZone7}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone7} zone={7} />
              </ListItemIcon>
              <span>Start Zone: P7</span>
            </MenuItem>
            <MenuItem value={Pieces.startZone8}>
              <ListItemIcon>
                <StartZoneIcon pieceId={Pieces.startZone8} zone={8} />
              </ListItemIcon>
              <span>Start Zone: P8</span>
            </MenuItem>

            {/* GENERIC GLYPHS */}
            <SelectSeparator />
            <MenuItem value={Pieces.glyphPower}>
              <ListItemIcon>
                <TbHexagonLetterPFilled color={hexTerrainColor.glyphPower} />
              </ListItemIcon>
              <span>Power Glyph</span>
              <HotkeyText text={hotkeyLookup.togglePenModePowerGlyph} />
            </MenuItem>
            <MenuItem value={Pieces.glyphTreasure}>
              <ListItemIcon>
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphTreasure} />
              </ListItemIcon>
              <span>Treasure Glyph</span>
              <HotkeyText text={hotkeyLookup.togglePenModeTreasureGlyph} />
            </MenuItem>

            {/* POWER GLYPHS */}
            <SelectSeparator />
            <MenuItem disabled>
              <ListItemIcon>
                <TbHexagonLetterPFilled color={hexTerrainColor.glyphPower} />
              </ListItemIcon>
              <span>Power Glyphs</span>
            </MenuItem>
            {powerGlyphs.map((g) => (
              <MenuItem
                key={g.id}
                value={`${PiecePrefixes.glyph}${g.id}`}
                title={`Glyph of ${g.name}: ${g.description}`}
              >
                <ListItemIcon>
                  <span style={{ fontWeight: 'bold', color: getGlyphColor(g) }}>
                    {g.glyphLetter}
                  </span>
                </ListItemIcon>
                <span>{g.name}</span>
                <div
                  style={{
                    fontSize: '0.6em',
                    marginLeft: '0.5em',
                  }}
                >
                  ({g.shortName})
                </div>
              </MenuItem>
            ))}
            {/* MARVEL GLYPHS */}
            <SelectSeparator />
            <MenuItem disabled>
              <ListItemIcon>
                <TbHexagonLetterPFilled color={hexTerrainColor.glyphPower} />
              </ListItemIcon>
              <span>Marvel / Objective Glyphs</span>
            </MenuItem>
            {marvelGlyphs.map((g) => (
              <MenuItem
                key={g.id}
                value={`${PiecePrefixes.glyph}${g.id}`}
                title={`Glyph of ${g.name}: ${g.description}`}
              >
                <ListItemIcon>
                  <span style={{ fontWeight: 'bold', color: getGlyphColor(g) }}>
                    {g.glyphLetter}
                  </span>
                </ListItemIcon>
                <span>{g.name}</span>
                <div
                  style={{
                    fontSize: '0.6em',
                    marginLeft: '0.5em',
                  }}
                >
                  ({g.shortName})
                </div>
              </MenuItem>
            ))}
            {/* TREASURE GLYPHS */}
            <SelectSeparator />
            <MenuItem disabled>
              <ListItemIcon>
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphTreasure} />
              </ListItemIcon>
              <span>Treasure Glyphs</span>
            </MenuItem>
            {treasureGlyphs.map((g) => (
              <MenuItem
                key={g.id}
                value={`${PiecePrefixes.glyph}${g.id}`}
                title={`Glyph of ${g.name}: ${g.description}`}
              >
                <ListItemIcon>
                  <span
                    style={{
                      fontWeight: 'bold',
                      color: getGlyphColor(g),
                    }}
                  >
                    {g.glyphLetter}
                  </span>
                </ListItemIcon>
                <span>{g.name}</span>
                <div
                  style={{
                    fontSize: '0.6em',
                    marginLeft: '0.5em',
                  }}
                >
                  ({g.shortName})
                </div>
              </MenuItem>
            ))}
            {/* C3V GLYPHS */}
            <SelectSeparator />
            <MenuItem disabled>
              <ListItemIcon>
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphPower} />
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphTreasure} />
              </ListItemIcon>
              <span>C3V Glyphs</span>
            </MenuItem>
            {c3vGlyphs.map((g) => (
              <MenuItem
                key={g.id}
                value={`${PiecePrefixes.glyph}${g.id}`}
                title={`Glyph of ${g.name}: ${g.description}`}
              >
                <ListItemIcon>
                  <span style={{ fontWeight: 'bold', color: getGlyphColor(g) }}>
                    {g.glyphLetter}
                  </span>
                </ListItemIcon>
                <span>{g.name}</span>
                <div
                  style={{
                    fontSize: '0.6em',
                    marginLeft: '0.5em',
                  }}
                >
                  ({g.shortName})
                </div>
              </MenuItem>
            ))}
            <SelectSeparator />
            <MenuItem disabled>
              <ListItemIcon>
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphPower} />
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphTreasure} />
              </ListItemIcon>
              <span>C3V Playtest Glyphs</span>
            </MenuItem>
            {c3vPlaytestGlyphs.map((g) => (
              <MenuItem
                key={g.id}
                value={`${PiecePrefixes.glyph}${g.id}`}
                title={`Glyph of ${g.name}: ${g.description}`}
              >
                <ListItemIcon>
                  <span style={{ fontWeight: 'bold', color: getGlyphColor(g) }}>
                    {g.glyphLetter}
                  </span>
                </ListItemIcon>
                <span>{g.name}</span>
                <div
                  style={{
                    fontSize: '0.6em',
                    marginLeft: '0.5em',
                  }}
                >
                  ({g.shortName})
                </div>
              </MenuItem>
            ))}
            <SelectSeparator />
            <MenuItem disabled>
              <ListItemIcon>
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphPower} />
                <TbHexagonLetterTFilled color={hexTerrainColor.glyphTreasure} />
              </ListItemIcon>
              <span>Custom Glyphs</span>
            </MenuItem>
            {customGlyphs.map((g) => (
              <MenuItem
                key={g.id}
                value={`${PiecePrefixes.glyph}${g.id}`}
                title={`Glyph of ${g.name}: ${g.description}`}
              >
                <ListItemIcon>
                  <span style={{ fontWeight: 'bold', color: getGlyphColor(g) }}>
                    {g.glyphLetter}
                  </span>
                </ListItemIcon>
                <span>{g.name}</span>
                <div
                  style={{
                    fontSize: '0.6em',
                    marginLeft: '0.5em',
                  }}
                >
                  ({g.shortName})
                </div>
              </MenuItem>
            ))}
          </SelectContent>
        </Select>
        {penMode !== OBJECTIVE_MARKER_PEN_MODE && (
          <CommunityContentSwitch
            compact
            checked={includeVCContent}
            onCheckedChange={toggleIncludeVCContent}
          />
        )}
      </div>
    </MenuItemFilterContext.Provider>
  )
}

const penModeText: { [key: string]: string } = {
  g: 'grass',
  r: 'rock',
  s: 'sand',
  d: 'dungeon',
  sw: 'swamp',
  lf: 'lava field',
  a: 'asphalt',
  c: 'concrete',
  rd: 'road',
  sn: 'snow',
  w: 'water',
  ww: 'wellspring water',
  i: 'ice',
  l: 'molten lava',
  ws: 'swamp water',
  sh: 'shadow',
  cg: 'wall walk',
  at: 'ancient terrain',
}
