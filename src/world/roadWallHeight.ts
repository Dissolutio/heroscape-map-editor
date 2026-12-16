import { HEXGRID_HEXCAP_FLUID_HEIGHT } from '../utils/constants'

export const getRoadWallHeightOffset = (seatedOnFluid: boolean) =>
  seatedOnFluid ? -HEXGRID_HEXCAP_FLUID_HEIGHT : 0
