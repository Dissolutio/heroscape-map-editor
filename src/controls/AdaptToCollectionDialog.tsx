import { Button } from '@/components/ui/button'
import { ChoiceGroup, ControlLabel, Radio } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Alert } from '@/components/ui/misc'
import { SelectField } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useSnackbar } from 'notistack'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MdInfoOutline } from 'react-icons/md'
import { piecesSoFar } from '../data/pieces'
import { isPieceOfferedForVC } from '../data/vcContent'
import { CommunityContentSwitch } from '../layout/CommunityContentSwitch'
import { MapAuthorNotesFields } from '../layout/MapAuthorNotesFields'
import { MapNameField } from '../layout/MapNameField'
import useBoundStore from '../store/store'
import { HexTerrain } from '../types'
import { clearMapShareUrlParams } from '../utils/mapShareUrl'
import {
  analyzeMapTerrain,
  buildCollectionAdaptationPlan,
  getAdaptedMapName,
  getCollectionLandSupply,
  getMissingObstacles,
  getMissingLandTerrains,
  getObstacleSubstituteCandidates,
  getRemainingLandShortfalls,
  suggestBuriedFillTerrain,
  suggestTerrainTarget,
  type AdaptScope,
  type ObstacleAdaptChoice,
  type TerrainAdaptChoice,
  type UnconvertedObstaclePieceCount,
  type UnconvertedLandPieceCount,
  isGameplayAffectingObstacle,
} from '../utils/adaptToCollection'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'

const formatTerrainLabel = (terrain: string) =>
  terrain
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (letter) => letter.toUpperCase())

type AdaptSummary = {
  changed: number
  changedByTerrain: Record<string, number>
  missingTerrains: string[]
  quantityShortfalls: { inventoryID: string; shortfall: number }[]
  unconvertedPieces: UnconvertedLandPieceCount[]
  unconvertedObstacles: UnconvertedObstaclePieceCount[]
  obstacles: number
  markers: number
  startZones: number
}

const substituteRanks = ['1st', '2nd', '3rd']

export function AdaptToCollectionDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const userPieceInventory = useBoundStore((state) => state.userPieceInventory)
  const hexMap = useBoundStore((state) => state.hexMap)
  const convertTerrainForPieces = useBoundStore(
    (state) => state.convertTerrainForPieces,
  )
  const { enqueueSnackbar } = useSnackbar()
  const [choices, setChoices] = useState<Record<string, TerrainAdaptChoice>>({})
  const [obstacleChoices, setObstacleChoices] = useState<
    Record<string, ObstacleAdaptChoice>
  >({})
  const [buriedFillByKind, setBuriedFillByKind] = useState<{
    solid: string
    fluid: string
  }>({ solid: '', fluid: '' })
  const [summary, setSummary] = useState<AdaptSummary | null>(null)
  const [step, setStep] = useState<'choices' | 'naming' | 'summary'>('choices')
  const [adaptedName, setAdaptedName] = useState('')
  const [adaptedAuthor, setAdaptedAuthor] = useState('')
  const [adaptedNotes, setAdaptedNotes] = useState('')

  const supply = useMemo(
    () => getCollectionLandSupply(userPieceInventory),
    [userPieceInventory],
  )
  const analysis = useMemo(
    () => analyzeMapTerrain(boardHexes, boardPieces),
    [boardHexes, boardPieces],
  )
  const terrains = useMemo(
    () => getMissingLandTerrains(analysis, supply),
    [analysis, supply],
  )
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )
  // Community custom (VC) pylons are offered only with Include VC on
  const obstacleRows = useMemo(
    () =>
      getMissingObstacles(
        boardPieces,
        userPieceInventory,
        hexMap.setsUsed ?? [],
      ).filter((row) => isPieceOfferedForVC(row.inventoryID, includeVCContent)),
    [boardPieces, hexMap.setsUsed, includeVCContent, userPieceInventory],
  )
  const obstacleOptionsByID = useMemo(
    () =>
      new Map(
        obstacleRows.map(({ inventoryID }) => [
          inventoryID,
          getObstacleSubstituteCandidates(
            inventoryID,
            userPieceInventory,
            boardPieces,
          ),
        ]),
      ),
    [boardPieces, obstacleRows, userPieceInventory],
  )
  const hasInitializedChoices = useRef(false)

  useEffect(() => {
    if (!open) {
      hasInitializedChoices.current = false
      return
    }
    if (hasInitializedChoices.current) return
    hasInitializedChoices.current = true
    setChoices(
      Object.fromEntries(
        terrains.map((terrain) => [
          terrain,
          {
            targetTerrains: [suggestTerrainTarget(terrain, supply)],
            scope: 'wholeColumn' as const,
          },
        ]),
      ),
    )
    setObstacleChoices(
      Object.fromEntries(
        obstacleRows.map(({ inventoryID }) => [
          inventoryID,
          {
            targetInventoryIDs: [
              obstacleOptionsByID.get(inventoryID)?.[0] ?? '',
            ],
          },
        ]),
      ),
    )
    setBuriedFillByKind({
      solid: suggestBuriedFillTerrain(supply, false),
      fluid: suggestBuriedFillTerrain(supply, true),
    })
    setSummary(null)
    setStep('choices')
  }, [open, obstacleOptionsByID, obstacleRows, supply, terrains])

  const plan = useMemo(
    () =>
      buildCollectionAdaptationPlan({
        boardHexes,
        boardPieces,
        setsUsed: hexMap.setsUsed ?? [],
        supply,
        choices,
        buriedFillByKind,
        obstacleChoices,
      }),
    [
      boardHexes,
      boardPieces,
      hexMap.setsUsed,
      supply,
      choices,
      buriedFillByKind,
      obstacleChoices,
    ],
  )

  const optionsForTerrain = (terrain: string) => {
    const fluid = isFluidTerrainHex(terrain)
    return supply.ownedTerrains.filter((owned) =>
      fluid ? isFluidTerrainHex(owned) : isSolidTerrainHex(owned),
    )
  }

  const sharedRowsByTarget = useMemo(() => {
    const rowsByTarget = new Map<string, string[]>()
    for (const [source, choice] of Object.entries(choices)) {
      for (const target of choice.targetTerrains) {
        if (!target) continue
        const rows = rowsByTarget.get(target) ?? []
        rows.push(source)
        rowsByTarget.set(target, rows)
      }
    }
    return rowsByTarget
  }, [choices])

  const sharedObstacleRowsByTarget = useMemo(() => {
    const rowsByTarget = new Map<string, string[]>()
    for (const [source, choice] of Object.entries(obstacleChoices)) {
      for (const target of choice.targetInventoryIDs) {
        if (!target) continue
        const rows = rowsByTarget.get(target) ?? []
        rows.push(source)
        rowsByTarget.set(target, rows)
      }
    }
    return rowsByTarget
  }, [obstacleChoices])

  const clearSummary = () => setSummary(null)

  const handleClose = () => {
    setStep('choices')
    setSummary(null)
    onClose()
  }

  const continueToNaming = () => {
    setAdaptedName(getAdaptedMapName(hexMap.name))
    setAdaptedAuthor(hexMap.author)
    setAdaptedNotes(hexMap.mapNotes ?? '')
    setStep('naming')
  }

  const handleApply = () => {
    const previous = useBoundStore.getState()
    const beforeByUID = new Map(
      boardPieces.map((piece) => [piece.uid, piece.inventoryID]),
    )
    const changed = convertTerrainForPieces({
      selectedUIDs: Object.keys(plan.mapping),
      targetInventoryBySourceInventory: {},
      targetInventoryByUID: plan.mapping,
      adaptToCollection: true,
      mapMetadata: {
        name: adaptedName,
        author: adaptedAuthor,
        ...(hexMap.mapNotes !== undefined || adaptedNotes
          ? { mapNotes: adaptedNotes }
          : {}),
      },
    })
    const current = useBoundStore.getState()
    if (
      current.hexMap !== previous.hexMap ||
      current.boardPieces !== previous.boardPieces
    ) {
      clearMapShareUrlParams()
    }
    const changedByTerrain: Record<string, number> = {}
    for (const [uid, targetID] of Object.entries(plan.mapping)) {
      if (beforeByUID.get(uid) === targetID) continue
      const sourceID = beforeByUID.get(uid)
      const terrain = sourceID ? piecesSoFar[sourceID]?.terrain : undefined
      if (terrain)
        changedByTerrain[terrain] = (changedByTerrain[terrain] ?? 0) + 1
    }

    const nextAnalysis = analyzeMapTerrain(
      current.boardHexes,
      current.boardPieces,
    )
    const nextSupply = getCollectionLandSupply(current.userPieceInventory)
    const untouchedPieces = current.boardPieces
      .filter((piece) => !plan.mapping[piece.uid])
      .map((piece) => piecesSoFar[piece.inventoryID])
    const nextSummary: AdaptSummary = {
      changed,
      changedByTerrain,
      missingTerrains: getMissingLandTerrains(nextAnalysis, nextSupply),
      quantityShortfalls: getRemainingLandShortfalls(
        current.boardPieces,
        current.userPieceInventory,
        current.hexMap.setsUsed ?? [],
      ),
      unconvertedPieces: plan.unconvertedPieces,
      unconvertedObstacles: plan.unconvertedObstacles,
      obstacles: untouchedPieces.filter(
        (piece) =>
          piece?.isObstaclePiece &&
          !isSolidTerrainHex(piece.terrain) &&
          !isFluidTerrainHex(piece.terrain) &&
          piece.terrain !== HexTerrain.startZone,
      ).length,
      markers: current.hexMap.objectiveMarkers?.length ?? 0,
      startZones: untouchedPieces.filter(
        (piece) => piece?.terrain === HexTerrain.startZone,
      ).length,
    }
    setSummary(nextSummary)
    setStep('summary')

    const remainingCount =
      nextSummary.missingTerrains.length +
      nextSummary.quantityShortfalls.length +
      nextSummary.unconvertedPieces.length +
      nextSummary.unconvertedObstacles.length
    enqueueSnackbar({
      message: `Adapted ${changed} ${changed === 1 ? 'piece' : 'pieces'} to your collection.${
        remainingCount
          ? ` ${remainingCount} remaining adaptation issue${remainingCount === 1 ? '' : 's'} are listed in the dialog.`
          : ''
      }`,
      variant: changed ? 'success' : 'info',
    })
  }

  const dialogID = 'adapt-to-collection'
  const dialogTitle =
    step === 'naming'
      ? 'Name adapted map'
      : step === 'summary'
        ? 'Adapted map to collection'
        : 'Adapt to my Collection'

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose()
      }}
    >
      <DialogContent size="md" fullWidth>
        <DialogHeader>
          <DialogTitle id={`${dialogID}-title`}>{dialogTitle}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          {step === 'choices' && (
            <>
              <p className="mt-0 mb-4">
                Adaptation creates a new map. Your original map stays unchanged
                until you name and confirm the adapted map. Undo restores the
                original map as one action.
              </p>
              <div className="mb-4">
                <CommunityContentSwitch
                  checked={includeVCContent}
                  onCheckedChange={toggleIncludeVCContent}
                />
              </div>
              <p className="mt-0 mb-4 text-sm">
                Surface pieces are allocated first, in terrain-name order, then
                buried pieces. Pieces within each terrain are allocated by
                position; each swap keeps the same piece size.
              </p>

              <h3 className="m-0 mb-1 font-normal text-base">
                Missing land terrain
              </h3>
              <div className="mb-4 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Terrain</TableHead>
                      <TableHead className="text-right">
                        Surface hexes
                      </TableHead>
                      <TableHead className="text-right">Buried hexes</TableHead>
                      <TableHead>Substitutes and coverage</TableHead>
                      <TableHead>
                        <span className="inline-flex items-center gap-1">
                          Covered pieces
                          <SimpleTooltip
                            title="Pieces under other pieces can't be seen, so any spare land of the same kind works."
                            describeChild
                          >
                            <button
                              type="button"
                              data-slot="button"
                              aria-label="About covered pieces"
                              className="inline-flex cursor-help text-muted-foreground"
                            >
                              <MdInfoOutline size={16} aria-hidden="true" />
                            </button>
                          </SimpleTooltip>
                        </span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {terrains.map((terrain) => {
                      const counts = analysis.find(
                        (row) => row.terrain === terrain,
                      )
                      const surfaceHexes = counts?.surfaceHexes ?? 0
                      const buriedHexes = counts?.buriedHexes ?? 0
                      const totalHexes = surfaceHexes + buriedHexes
                      const choice = choices[terrain] ?? {
                        targetTerrains: [''],
                        scope: 'wholeColumn' as const,
                      }
                      const coverage = plan.surfaceCoverageByTerrain[
                        terrain
                      ] ?? [0, 0, 0]
                      const buriedCoverage = plan.buriedCoverageByTerrain[
                        terrain
                      ] ?? [0, 0, 0]
                      const convertedBuriedHexes = buriedCoverage.reduce(
                        (total, count) => total + count,
                        0,
                      )
                      const unconvertedBuriedHexes = Math.max(
                        0,
                        buriedHexes - convertedBuriedHexes,
                      )
                      const buriedFill = isFluidTerrainHex(terrain)
                        ? buriedFillByKind.fluid
                        : buriedFillByKind.solid
                      const buriedTarget =
                        choice.scope === 'surfaceOnly'
                          ? buriedFill
                            ? `spare ${formatTerrainLabel(buriedFill)}`
                            : 'spare land'
                          : 'your picks'
                      const coveredHexNoun =
                        convertedBuriedHexes === 1
                          ? 'covered hex'
                          : 'covered hexes'
                      const buriedCoverageText = `${
                        convertedBuriedHexes
                      } ${coveredHexNoun} ${
                        convertedBuriedHexes === 1 ? 'uses' : 'use'
                      } ${buriedTarget}${
                        unconvertedBuriedHexes > 0
                          ? `; ${unconvertedBuriedHexes} left unconverted`
                          : ''
                      }`
                      const first = choice.targetTerrains[0] ?? ''
                      const second = choice.targetTerrains[1] ?? ''
                      const afterFirst = surfaceHexes - (coverage[0] ?? 0)
                      const afterSecond = afterFirst - (coverage[1] ?? 0)
                      const otherSharedRows = [
                        ...new Set(
                          choice.targetTerrains.flatMap((target) =>
                            target
                              ? (sharedRowsByTarget.get(target) ?? []).filter(
                                  (source) => source !== terrain,
                                )
                              : [],
                          ),
                        ),
                      ]
                      const renderSubstitute = (
                        rank: number,
                        value: string,
                        excluded: string[],
                      ) => {
                        const rankName = substituteRanks[rank]
                        const selectID = `${dialogID}-${terrain}-${rankName}`
                        const options = optionsForTerrain(terrain).filter(
                          (candidate) => !excluded.includes(candidate),
                        )
                        const covered = coverage[rank] ?? 0
                        const coveredUnits = covered === 1 ? 'hex' : 'hexes'
                        const totalUnits = surfaceHexes === 1 ? 'hex' : 'hexes'
                        return (
                          <div
                            key={rankName}
                            className="mb-2 flex items-center gap-2"
                          >
                            <SelectField
                              id={selectID}
                              className="min-w-[150px]"
                              size="sm"
                              disabled={!options.length}
                              label={`${rankName} substitute`}
                              aria-label={`${formatTerrainLabel(terrain)} ${rankName} substitute`}
                              value={value}
                              options={options.map((target) => ({
                                value: target,
                                label: formatTerrainLabel(target),
                              }))}
                              onValueChange={(nextValue) => {
                                clearSummary()
                                setChoices((current) => {
                                  const currentTargets = current[terrain]
                                    ?.targetTerrains ?? ['']
                                  const targetTerrains = [...currentTargets]
                                  targetTerrains[rank] = nextValue
                                  targetTerrains.splice(rank + 1)
                                  return {
                                    ...current,
                                    [terrain]: {
                                      ...choice,
                                      targetTerrains,
                                    },
                                  }
                                })
                              }}
                            />
                            <p className="m-0 text-sm">
                              {rank === 0
                                ? `${covered} of ${surfaceHexes} surface ${totalUnits} covered`
                                : `${covered} more surface ${coveredUnits} covered`}
                            </p>
                          </div>
                        )
                      }

                      return (
                        <TableRow key={terrain}>
                          <TableCell>{formatTerrainLabel(terrain)}</TableCell>
                          <TableCell className="text-right">
                            {surfaceHexes}
                          </TableCell>
                          <TableCell className="text-right">
                            {buriedHexes}
                          </TableCell>
                          <TableCell>
                            {renderSubstitute(0, first, [])}
                            {first &&
                              afterFirst > 0 &&
                              renderSubstitute(1, second, [first])}
                            {first &&
                              second &&
                              afterSecond > 0 &&
                              renderSubstitute(
                                2,
                                choice.targetTerrains[2] ?? '',
                                [first, second],
                              )}
                            {!optionsForTerrain(terrain).length && (
                              <p className="m-0 text-sm">
                                No owned same-kind terrain is available.
                              </p>
                            )}
                            {buriedHexes > 0 && (
                              <p className="m-0 mt-2 text-sm">
                                {buriedCoverageText}
                              </p>
                            )}
                            {otherSharedRows.length > 0 && (
                              <span className="block text-muted-foreground text-xs">
                                Shared supply with{' '}
                                {otherSharedRows
                                  .map(formatTerrainLabel)
                                  .join(', ')}
                                ; rows allocate in terrain-name order.
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            {buriedHexes > 0 ? (
                              <>
                                <p className="m-0 mb-1 text-sm">
                                  {buriedHexes} of {totalHexes} hexes
                                </p>
                                <div
                                  role="radiogroup"
                                  aria-label={`${formatTerrainLabel(terrain)} covered pieces`}
                                  className="flex flex-col"
                                >
                                  {(
                                    [
                                      ['wholeColumn', 'Use my picks'],
                                      ['surfaceOnly', 'Any spare land'],
                                    ] as const
                                  ).map(([scope, scopeLabel]) => (
                                    <ControlLabel
                                      key={scope}
                                      control={
                                        <Radio
                                          size="sm"
                                          name={`${dialogID}-${terrain}-scope`}
                                          value={scope}
                                          checked={choice.scope === scope}
                                          onChange={() => {
                                            clearSummary()
                                            setChoices((current) => ({
                                              ...current,
                                              [terrain]: {
                                                ...choice,
                                                scope: scope as AdaptScope,
                                              },
                                            }))
                                          }}
                                        />
                                      }
                                      label={scopeLabel}
                                    />
                                  ))}
                                </div>
                              </>
                            ) : (
                              <p className="m-0 text-muted-foreground text-sm">
                                No covered pieces
                              </p>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                    {!terrains.length && (
                      <TableRow>
                        <TableCell colSpan={5}>
                          Your collection can already supply every land terrain
                          in this map. There is nothing to adapt.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="mb-4 flex flex-wrap gap-4">
                {(['solid', 'fluid'] as const).map((kind) => {
                  const options = supply.ownedTerrains.filter((terrain) =>
                    kind === 'fluid'
                      ? isFluidTerrainHex(terrain)
                      : isSolidTerrainHex(terrain),
                  )
                  const selectID = `${dialogID}-buried-fill-${kind}`
                  return (
                    <SelectField
                      key={kind}
                      id={selectID}
                      className="min-w-[200px]"
                      size="sm"
                      disabled={!options.length}
                      label={`Buried fill (${kind})`}
                      value={buriedFillByKind[kind]}
                      options={options.map((terrain) => ({
                        value: terrain,
                        label: formatTerrainLabel(terrain),
                      }))}
                      onValueChange={(nextValue) => {
                        clearSummary()
                        setBuriedFillByKind((current) => ({
                          ...current,
                          [kind]: nextValue,
                        }))
                      }}
                    />
                  )
                })}
              </div>

              <p className="m-0 text-sm">
                Buried fill is chosen separately for solid and fluid terrain. It
                uses only owned pieces and shares their remaining quantities
                with surface and whole-column substitutions.
              </p>

              <h3 className="mt-4 mb-1 font-normal text-base">Obstacles</h3>
              <div className="mb-4 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Obstacle</TableHead>
                      <TableHead className="text-right">
                        Missing pieces
                      </TableHead>
                      <TableHead>Substitutes and coverage</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {obstacleRows.map(({ inventoryID, count }) => {
                      const source = piecesSoFar[inventoryID]
                      const choice = obstacleChoices[inventoryID] ?? {
                        targetInventoryIDs: [''],
                      }
                      const options = obstacleOptionsByID.get(inventoryID) ?? []
                      const coverage = plan.obstacleCoverageByInventoryID[
                        inventoryID
                      ] ?? [0, 0, 0]
                      const first = choice.targetInventoryIDs[0] ?? ''
                      const second = choice.targetInventoryIDs[1] ?? ''
                      const afterFirst = count - (coverage[0] ?? 0)
                      const afterSecond = afterFirst - (coverage[1] ?? 0)
                      const otherSharedRows = [
                        ...new Set(
                          choice.targetInventoryIDs.flatMap((target) =>
                            target
                              ? (
                                  sharedObstacleRowsByTarget.get(target) ?? []
                                ).filter((other) => other !== inventoryID)
                              : [],
                          ),
                        ),
                      ]
                      const hasGameplayWarning =
                        choice.targetInventoryIDs.some(
                          (target) =>
                            target && isGameplayAffectingObstacle(target),
                        ) ||
                        (choice.targetInventoryIDs.some(Boolean) &&
                          isGameplayAffectingObstacle(inventoryID))
                      const renderSubstitute = (
                        rank: number,
                        value: string,
                        excluded: string[],
                      ) => {
                        const rankName = substituteRanks[rank]
                        const selectID = `${dialogID}-${inventoryID}-${rankName}`
                        const available = options.filter(
                          (candidate) => !excluded.includes(candidate),
                        )
                        const covered = coverage[rank] ?? 0
                        return (
                          <div
                            key={rankName}
                            className="mb-2 flex items-center gap-2"
                          >
                            <SelectField
                              id={selectID}
                              className="min-w-[220px]"
                              size="sm"
                              disabled={!available.length}
                              label={`${rankName} substitute`}
                              aria-label={`${source?.title ?? inventoryID} ${rankName} substitute`}
                              value={value}
                              options={available.map((target) => ({
                                value: target,
                                label: `${piecesSoFar[target]?.title ?? target}${
                                  isGameplayAffectingObstacle(target)
                                    ? ' — changes gameplay'
                                    : ''
                                }`,
                              }))}
                              onValueChange={(nextValue) => {
                                clearSummary()
                                setObstacleChoices((current) => {
                                  const currentTargets = current[inventoryID]
                                    ?.targetInventoryIDs ?? ['']
                                  const targetInventoryIDs = [...currentTargets]
                                  targetInventoryIDs[rank] = nextValue
                                  targetInventoryIDs.splice(rank + 1)
                                  return {
                                    ...current,
                                    [inventoryID]: { targetInventoryIDs },
                                  }
                                })
                              }}
                            />
                            <p className="m-0 text-sm">
                              {rank === 0
                                ? `${covered} of ${count} missing pieces covered`
                                : `${covered} more pieces covered`}
                            </p>
                          </div>
                        )
                      }

                      return (
                        <TableRow key={inventoryID}>
                          <TableCell>{source?.title ?? inventoryID}</TableCell>
                          <TableCell className="text-right">{count}</TableCell>
                          <TableCell>
                            {renderSubstitute(0, first, [])}
                            {first &&
                              afterFirst > 0 &&
                              renderSubstitute(1, second, [first])}
                            {first &&
                              second &&
                              afterSecond > 0 &&
                              renderSubstitute(
                                2,
                                choice.targetInventoryIDs[2] ?? '',
                                [first, second],
                              )}
                            {!options.length && (
                              <p className="m-0 text-sm">
                                No owned same-footprint substitute is available.
                              </p>
                            )}
                            {hasGameplayWarning && (
                              <Alert severity="warning" className="mt-2">
                                Changes gameplay: this obstacle affects
                                gameplay.
                              </Alert>
                            )}
                            {otherSharedRows.length > 0 && (
                              <span className="block text-muted-foreground text-xs">
                                Shared supply with{' '}
                                {otherSharedRows
                                  .map(
                                    (other) =>
                                      piecesSoFar[other]?.title ?? other,
                                  )
                                  .join(', ')}
                                ; obstacle rows allocate in name order, with
                                gameplay-affecting pieces last.
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                    {!obstacleRows.length && (
                      <TableRow>
                        <TableCell colSpan={3}>
                          Your collection can already supply every eligible
                          obstacle in this map.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          {step === 'naming' && (
            <>
              <p className="mt-0 mb-4">
                Confirm the name and author for the new adapted map.
              </p>
              <MapNameField value={adaptedName} onChange={setAdaptedName} />
              <MapAuthorNotesFields
                authorName={adaptedAuthor}
                onAuthorNameChange={setAdaptedAuthor}
                mapNotes={adaptedNotes}
                onMapNotesChange={setAdaptedNotes}
              />
            </>
          )}

          {step === 'summary' && summary && (
            <output aria-live="polite" className="block">
              <h3 className="m-0 mb-1 font-normal text-base">
                Adapted {summary.changed}{' '}
                {summary.changed === 1 ? 'piece' : 'pieces'}
              </h3>
              {Object.entries(summary.changedByTerrain).map(
                ([terrain, count]) => (
                  <p key={terrain} className="m-0 text-sm">
                    {formatTerrainLabel(terrain)}: {count} changed
                  </p>
                ),
              )}
              <p className="m-0 text-sm">
                Remaining missing terrains:{' '}
                {summary.missingTerrains.length
                  ? summary.missingTerrains.map(formatTerrainLabel).join(', ')
                  : 'none'}
              </p>
              <p className="m-0 text-sm">
                Unconverted pieces:{' '}
                {summary.unconvertedPieces.length
                  ? summary.unconvertedPieces
                      .map(
                        ({ terrain, size, count }) =>
                          `${formatTerrainLabel(terrain)}: ${count} × ${size}-hex pieces`,
                      )
                      .join('; ')
                  : 'none'}
              </p>
              <p className="m-0 text-sm">
                Unconverted obstacles:{' '}
                {summary.unconvertedObstacles.length
                  ? summary.unconvertedObstacles
                      .map(
                        ({ inventoryID, count }) =>
                          `${count} × ${piecesSoFar[inventoryID]?.title ?? inventoryID}`,
                      )
                      .join('; ')
                  : 'none'}
              </p>
              <p className="m-0 text-sm">
                Collection quantity shortfalls:{' '}
                {summary.quantityShortfalls.length
                  ? summary.quantityShortfalls
                      .map(
                        ({ inventoryID, shortfall }) =>
                          `${shortfall} × ${piecesSoFar[inventoryID]?.title ?? inventoryID}`,
                      )
                      .join(', ')
                  : 'none'}
              </p>
              <p className="m-0 text-sm">
                Left unchanged: {summary.obstacles} obstacles, {summary.markers}{' '}
                markers, {summary.startZones} start zones.
              </p>
            </output>
          )}
        </DialogBody>
        <DialogFooter>
          {step === 'choices' && (
            <>
              <Button onClick={handleClose}>Cancel</Button>
              <Button
                variant="default"
                onClick={continueToNaming}
                disabled={!terrains.length && !obstacleRows.length}
              >
                Continue to name adapted map
              </Button>
            </>
          )}
          {step === 'naming' && (
            <>
              <Button onClick={handleClose}>Cancel</Button>
              <Button
                variant="default"
                onClick={handleApply}
                disabled={!adaptedName.trim()}
              >
                Create adapted map
              </Button>
            </>
          )}
          {step === 'summary' && <Button onClick={handleClose}>Close</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
