import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useEffect } from 'react'
import {
  MdOutlineEast,
  MdOutlineNorth,
  MdOutlineNorthEast,
  MdOutlineNorthWest,
  MdOutlineSouth,
  MdOutlineSouthEast,
  MdOutlineSouthWest,
  MdOutlineWest,
} from 'react-icons/md'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import useBoundStore from '../store/store'
import {
  doPenModeRotation,
  getPossibleRotationsForPenMode,
} from './getPossibleRotationsForPenMode'
import { useHotkeyConfig } from './useHotkeyConfig'

export default function RotationSelect() {
  const penModeRotation = useBoundStore((s) => s.penModeRotation)
  const penMode = useBoundStore((s) => s.penMode)
  const togglePenModeRotation = useBoundStore((s) => s.togglePenModeRotation)
  const { hotkeyLookup } = useHotkeyConfig()
  const showHotkeyHints = useHotkeyHintVisibility()
  const previousRotationHotkey =
    hotkeyLookup.cyclePrevPieceRotation?.toUpperCase()
  const nextRotationHotkey = hotkeyLookup.cycleNextPieceRotation?.toUpperCase()
  const handleChange = (value: number | string | null) => {
    if (value === null || value === undefined || value === '') {
      return
    }
    togglePenModeRotation(Number(value))
  }
  const possibleRotations = getPossibleRotationsForPenMode(penMode)
  // biome-ignore lint/correctness/useExhaustiveDependencies: <only update when pen mode changes>
  useEffect(() => {
    if (!possibleRotations.includes(penModeRotation)) {
      doPenModeRotation(penMode, penModeRotation, togglePenModeRotation)
    }
  }, [penMode])

  return (
    <div className="flex flex-col items-start gap-1 rounded-md border p-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span
          title={
            showHotkeyHints
              ? `Use ${previousRotationHotkey} and ${nextRotationHotkey} hotkeys to rotate the selection, marker, or pen mode`
              : undefined
          }
        >
          {penMode === OBJECTIVE_MARKER_PEN_MODE
            ? 'Marker rotation:'
            : 'Piece rotation:'}
        </span>
        {showHotkeyHints && (
          <span
            style={{
              fontSize: '0.6em',
              color: 'var(--sub-white)',
            }}
          >
            Hotkeys: {`${hotkeyLookup.cyclePrevPieceRotation?.toUpperCase()}`},{' '}
            {`${hotkeyLookup.cycleNextPieceRotation?.toUpperCase()}`}
          </span>
        )}
      </div>
      <ToggleGroup
        value={`${penModeRotation}`}
        onValueChange={handleChange}
        size="sm"
        aria-label="piece rotation for current pen mode"
        className="flex-wrap"
      >
        {possibleRotations.map((r) => (
          <ToggleGroupItem
            key={r}
            value={`${r}`}
            aria-label={`${r}-times rotated 60 degrees`}
            className="flex-col gap-0 px-2"
          >
            {r === 0 ? (
              <>
                <MdOutlineEast />
                <span>0</span>
              </>
            ) : r === 0.5 ? (
              <>
                <MdOutlineEast style={{ transform: 'rotate(30deg)' }} />
                <span>0.5</span>
              </>
            ) : r === 1 ? (
              <>
                <MdOutlineSouthEast />
                <span>1</span>
              </>
            ) : r === 1.5 ? (
              <>
                <MdOutlineSouth />
                <span>1.5</span>
              </>
            ) : r === 2 ? (
              <>
                <MdOutlineSouthWest />
                <span>2</span>
              </>
            ) : r === 2.5 ? (
              <>
                <MdOutlineSouthWest style={{ transform: 'rotate(30deg)' }} />
                <span>2.5</span>
              </>
            ) : r === 3 ? (
              <>
                <MdOutlineWest />
                <span>3</span>
              </>
            ) : r === 3.5 ? (
              <>
                <MdOutlineWest style={{ transform: 'rotate(35deg)' }} />
                <span>3.5</span>
              </>
            ) : r === 4 ? (
              <>
                <MdOutlineNorthWest />
                <span>4</span>
              </>
            ) : r === 4.5 ? (
              <>
                <MdOutlineNorth />
                <span>4.5</span>
              </>
            ) : r === 5 ? (
              <>
                <MdOutlineNorthEast />
                <span>5</span>
              </>
            ) : (
              // r === 5.5
              <>
                <MdOutlineNorthEast style={{ transform: 'rotate(30deg)' }} />
                <span>5.5</span>
              </>
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}
