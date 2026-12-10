import * as React from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { CameraControls } from '@react-three/drei'
import type { Group, Object3DEventMap } from 'three'
import { FileControlsTab } from '../controls/FileControlsTab'
import ViewControlsTab from '../controls/ViewControlsTab'
import { EditControlsTab } from '../controls/EditControlsTab'
import { BuildControlsTab } from '../controls/BuildControlsTab'
import { useMuiMediaQuery } from './useMuiMediaQuery'
import { useControlsWidthContext } from '../controls/useControlWidth'
import useBoundStore from '../store/store'

const CONTROL_TABS = [
  {
    label: 'Build',
    description: 'Show controls for building the map',
  },
  {
    label: 'File',
    description:
      'Show controls for loading, downloading, sharing, or creating new map files',
  },
  {
    label: 'Edit',
    description: 'Show controls for editing details of the current map',
  },
  {
    label: 'View',
    description:
      'Show controls for taking a map picture, controlling the camera, and editing preferences',
  },
] as const

export const ControlTabs = ({
  cameraControlsRef,
  mapGroupRef,
  controlsContainerRef,
}: {
  cameraControlsRef: React.RefObject<CameraControls>
  mapGroupRef: React.RefObject<Group<Object3DEventMap>>
  controlsContainerRef: React.RefObject<null>
}) => {
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const [value, setValue] = React.useState(0)
  const { isSideControls } = useMuiMediaQuery()
  const { isMediumControls, isSmallControls } = useControlsWidthContext()
  const tabFontSize = isSmallControls
    ? '0.8em'
    : isMediumControls
      ? '0.8em'
      : '1rem'
  const tabMinHeight = isSmallControls
    ? '22px'
    : isMediumControls
      ? '25px'
      : '31px'
  const tabMinWidth = isSmallControls ? 40 : isMediumControls ? 50 : 90

  return (
    <div
      ref={controlsContainerRef as unknown as React.RefObject<HTMLDivElement>}
      className="w-full"
      id="control-tabs"
    >
      <Tabs
        value={value}
        onValueChange={(next) => setValue(next as number)}
        className="gap-0"
      >
        <div
          className="fixed z-[100] bg-[var(--black)]"
          style={{
            width: isSideControls ? 'var(--controls-width)' : '100%',
            minHeight: tabMinHeight,
          }}
        >
          <TabsList aria-label="control tabs" className="w-full justify-center">
            {CONTROL_TABS.map((tab, index) => (
              <TabsTrigger
                key={tab.label}
                value={index}
                // Browser tests and old links use these ids.
                id={`simple-tab-${index}`}
                // The description is the tab's accessible name (as before).
                aria-label={tab.description}
                className="m-0 p-0 uppercase"
                style={{
                  fontSize: tabFontSize,
                  minHeight: tabMinHeight,
                  minWidth: tabMinWidth,
                }}
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div style={{ marginTop: tabMinHeight }}>
          <TabsContent value={0} className="p-2">
            <BuildControlsTab />
          </TabsContent>
          <TabsContent value={1} className="p-2">
            <FileControlsTab is2DOpen={is2DOpen} />
          </TabsContent>
          <TabsContent value={2} className="p-2">
            <EditControlsTab />
          </TabsContent>
          <TabsContent value={3} className="p-2">
            <ViewControlsTab
              cameraControlsRef={cameraControlsRef}
              mapGroupRef={mapGroupRef}
            />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
