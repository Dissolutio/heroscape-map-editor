import type { Point } from '../types'
import { svgHiveBlobD } from '../svg-map/svg-hive'
import { cosDegrees, sinDegrees } from '../utils/hex-utils'
import { SVG_HEX_RADIUS } from '../utils/constants'

// Identical in both the SVG (2D) and PDF render branches.
export function getRoadWallSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner

  const corners: Point[] = [
    /* 
     ______
    |      |
    \/\/\/\/

     */
    { x: leftXInner, y: bottomSideYInner - radius / 4 }, // top-left rectangle in hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: topX, y: bottomYInner }, // bottom hex1
    { x: rightXInner, y: bottomSideYInner }, // bottom-right hex1

    { x: hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex2
    { x: hexWidth, y: bottomYInner }, // bottom hex2
    { x: hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex2

    { x: 2 * hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex3
    { x: 2 * hexWidth, y: bottomYInner }, // bottom hex3
    { x: 2 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex3

    { x: 3 * hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex4
    { x: 3 * hexWidth, y: bottomYInner }, // bottom hex4
    { x: 3 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex4
    { x: 3 * hexWidth + apothemInner, y: bottomSideYInner - radius / 4 }, // top-right rectangle in hex4
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function getShipWallSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
     /\/\/\
    |______|
    
     */
    { x: leftXInner, y: topSideYInner + radius / 4 }, // bottom-left rectangle in hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
    { x: topX, y: topYInner }, // top hex1
    { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, // bottom hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // bottom-right hex2

    { x: 2 * hexWidth - apothemInner, y: topSideYInner }, // bottom-left hex3
    { x: 2 * hexWidth, y: topYInner }, // bottom hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner }, // bottom-right hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner + radius / 4 }, // bottom-right rectangle in hex3

    // { x: 3 * hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex4
    // { x: 3 * hexWidth, y: bottomYInner }, // bottom hex4
    // { x: 3 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex4
    // { x: 3 * hexWidth + apothemInner, y: bottomSideYInner - radius / 4 }, // top-right rectangle in hex4
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function generateArrowPath(width: number, heightRatio?: number) {
  const height = width * (heightRatio ?? 7 / 12)
  // width
  // height
  // the points
  //       *\
  //       | \
  // 1--*--*  \
  // |  0,0    *
  // *--*--*  /
  //       | /
  //       */
  const widthD = width * 0.71975
  const widthC = width / 2
  const widthB = widthD - widthC
  const widthA = widthC - widthB
  // the widths
  // d = b + c
  // c = a + b
  // c = w / 2
  // *-----w-----*
  // *---d---*
  //         *\
  //         | \
  // *-c-*-b-*  \
  //         *-a-*
  //         | /
  //         */
  const heightH = height / 3
  // the heights
  //       *\
  //       h \
  // *--*--*  \
  // h        *
  // *--*--*  /
  //       h /
  //       */
  return `M -${widthC} -${heightH / 2}
    h ${widthC}
    h ${widthB}
    v ${-heightH}
    l ${widthA} ${1.5 * heightH}
    l ${-widthA} ${1.5 * heightH}
    v ${-heightH}
    h ${-widthB}
    h ${-widthC}
    Z`
}
// SVG (2D) only.
export function getShipBowSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const topYOuter = -radius
  const topSideYInner = -0.5 * radiusInner

  const bootBaseY = topYOuter - radius
  const bootBaseX = 0
  const slope = 0.5774
  const boot2X = -0.3 * radius // 0 > x > -86.6
  const boot2Y = slope * boot2X + bootBaseY
  const corners: Point[] = [
    /*   
    |\
    ||/\/\/\
    |______|
     */
    { x: leftXInner, y: topSideYInner + radius / 4 }, // bottom-left rectangle in hex1

    { x: boot2X, y: boot2Y }, // top-left of boot
    { x: bootBaseX, y: bootBaseY }, // top-right of boot

    { x: topX, y: topYInner }, // top hex1
    { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, // bottom hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // bottom-right hex2

    { x: 2 * hexWidth - apothemInner, y: topSideYInner }, // bottom-left hex3
    { x: 2 * hexWidth, y: topYInner }, // bottom hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner }, // bottom-right hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner + radius / 4 }, // bottom-right rectangle in hex3
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export const genWoodPlankPath1 = (radius: number, borderWidth: number) => {
  const radiusInner = radius - borderWidth
  const apothem = (Math.sqrt(3) * radius) / 2
  const apothemInner = (Math.sqrt(3) * (radius - borderWidth)) / 2
  const gutterThickness = radiusInner / 25
  const xOffsetOfJunction = -radiusInner / 20
  const m = radiusInner / 2 / apothemInner
  const b1 = radiusInner
  const getXB1 = (y: number, m: number) => {
    const x = (y + b1) / m
    return x
  }

  const y1 = radiusInner * -0.75 - gutterThickness
  const y3 = radiusInner * -0.75 + gutterThickness
  const y5 = radiusInner * -0.25 - gutterThickness
  const y7 = radiusInner * -0.25 + gutterThickness
  const x3 = getXB1(y3, m)
  const x12 = getXB1(y3, -m)
  const x4 = (x3 + x12) / 2 + gutterThickness
  const x11 = (x3 + x12) / 2 - gutterThickness
  const corners: Point[] = [
    /* 
    y=mx + b  
    
     1 ________ 2
    12____  ____ 3
        11||4
          ||
    9___10||5_____6
    8_____________7
     */
    { x: getXB1(y1, -m), y: y1 }, // 1
    { x: getXB1(y1, m), y: y1 }, // 2
    { x: getXB1(y3, m), y: y3 }, // 3
    { x: x4 + xOffsetOfJunction, y: y3 }, // 4

    { x: x4 + xOffsetOfJunction, y: y5 }, // 5
    { x: apothem, y: y5 }, // 6
    { x: apothem, y: y7 }, // 7
    { x: -apothemInner, y: y7 }, // 8
    { x: -apothemInner, y: y5 }, // 9
    { x: x11 + xOffsetOfJunction, y: y5 }, // 10
    { x: x11 + xOffsetOfJunction, y: y3 }, // 11
    { x: getXB1(y3, -m), y: y3 }, // 12
  ]
  const path = `M ${corners[0].x},${corners[0].y} 
    L ${corners[1].x},${corners[1].y}
    L ${corners[2].x},${corners[2].y}
    L ${corners[3].x},${corners[3].y}
    L ${corners[4].x},${corners[4].y}
    L ${corners[5].x},${corners[5].y}
    L ${corners[6].x},${corners[6].y}
    L ${corners[7].x},${corners[7].y}
    L ${corners[8].x},${corners[8].y}
    L ${corners[9].x},${corners[9].y}
    L ${corners[10].x},${corners[10].y}
    L ${corners[11].x},${corners[11].y}
  Z
  `
  return { path }
}
// SVG (2D) only.
export const genWoodPlankPath2 = (radius: number, borderWidth: number) => {
  const radiusInner = radius - borderWidth
  const apothem = (Math.sqrt(3) * radius) / 2
  const apothemInner = (Math.sqrt(3) * (radius - borderWidth)) / 2
  const gutterThickness = radiusInner / 25
  const y1 = radiusInner * 0.25 - gutterThickness
  const y2 = radiusInner * 0.25 + gutterThickness
  const corners: Point[] = [
    /* 
    1_____________2
    4_____________3
     */
    { x: -apothemInner, y: y1 }, // 1
    { x: apothem, y: y1 }, // 2
    { x: apothem, y: y2 }, // 3
    { x: -apothemInner, y: y2 }, // 4
  ]
  const path = `M ${corners[0].x},${corners[0].y} 
  L ${corners[1].x},${corners[1].y}
  L ${corners[2].x},${corners[2].y}
  L ${corners[3].x},${corners[3].y}
  Z
  `
  return { path }
}
// SVG (2D) only.
export const genWoodPlankPath3 = (radius: number, borderWidth: number) => {
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * (radius - borderWidth)) / 2
  const gutterThickness = radiusInner / 25
  const m = radiusInner / 2 / apothemInner
  const b = -radiusInner
  const getXForY = (y: number, m: number) => {
    return (y + b) / m
  }

  const y1 = radiusInner * 0.75 - gutterThickness
  const y3 = radiusInner * 0.75 + gutterThickness
  const corners: Point[] = [
    /* 
    y=mx + b  

    1_____________2
     4___________3
    */
    { x: getXForY(y1, -m), y: y1 }, // 1
    { x: getXForY(y1, m), y: y1 }, // 2
    { x: getXForY(y3, m), y: y3 }, // 3
    { x: getXForY(y3, -m), y: y3 }, // 4
  ]
  const path = `M ${corners[0].x},${corners[0].y} 
  L ${corners[1].x},${corners[1].y}
  L ${corners[2].x},${corners[2].y}
  L ${corners[3].x},${corners[3].y}
  Z
  `
  return { path }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getBattlementSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const halfBorder = borderWidth / 2
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    { x: rightXInner, y: topSideYInner }, // top-right inner trapezoid
    { x: rightXInner - radiusInner / 4, y: topSideYInner + radiusInner / 8 }, // top-left inner trapezoid
    { x: rightXInner - radiusInner / 4, y: bottomSideYInner - radiusInner / 8 }, // bottom-left inner trapezoid
    { x: rightXInner, y: bottomSideYInner }, // bottom-right inner trapezoid
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}

/**
 * Three white stripes across the battlement's length. The gaps between them
 * keep the battlement's own color, so the banner reads as striped.
 */
export function getFortressBannerStripePolygons(radius: number) {
  const { corners } = getBattlementSvgPolygonPoints(radius, 0)
  const [topRight, topLeft, bottomLeft, bottomRight] = corners
  const bands = 7
  const at = (from: Point, to: Point, t: number): Point => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  })
  return [1, 3, 5].map((band) => [
    at(topLeft, bottomLeft, band / bands),
    at(topRight, bottomRight, band / bands),
    at(topRight, bottomRight, (band + 1) / bands),
    at(topLeft, bottomLeft, (band + 1) / bands),
  ])
}
// Identical in both the SVG (2D) and PDF render branches.
export function getLadderSvgPolygonPoints(
  radius: number,
  borderWidth: number,
  offsetX = 0,
) {
  const halfBorder = borderWidth / 2
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner + offsetX
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    { x: rightXInner, y: topSideYInner }, // top-right outer rectangle
    { x: rightXInner, y: bottomSideYInner }, // bottom-right outer rectangle
    { x: rightXInner - radiusInner / 2, y: bottomSideYInner }, // bottom-left outer rectangle
    { x: rightXInner - radiusInner / 2, y: topSideYInner }, // top-left outer rectangle
    { x: rightXInner, y: topSideYInner }, // top-right outer rectangle

    // Counter clockwise inner cutout
    { x: rightXInner, y: topSideYInner + 0.15 * radius }, // top-right outer handle
    { x: rightXInner - 0.4 * radius, y: topSideYInner + 0.15 * radius }, // top-left outer handle
    { x: rightXInner - 0.4 * radius, y: bottomSideYInner - 0.15 * radius }, // bottom-left outer handle
    { x: rightXInner, y: bottomSideYInner - 0.15 * radius }, // bottom-right outer handle

    { x: rightXInner, y: bottomSideYInner - 0.3 * radius }, // bottom-right inner handle
    { x: rightXInner - 0.3 * radius, y: bottomSideYInner - 0.3 * radius }, // bottom-left inner handle
    { x: rightXInner - 0.3 * radius, y: topSideYInner + 0.3 * radius }, // top-left inner handle
    { x: rightXInner, y: topSideYInner + 0.3 * radius }, // top-right inner handle
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}

const polygonArea = (corners: Point[]) =>
  corners.reduce((area, point, index) => {
    const next = corners[(index + 1) % corners.length]
    return area + point.x * next.y - next.x * point.y
  }, 0)

const counterClockwise = (corners: Point[]) =>
  polygonArea(corners) < 0 ? [...corners].reverse() : corners

const getPolylineStrokePolygons = (
  sourcePoints: Point[],
  strokeWidth: number,
  closed: boolean,
) => {
  const points = sourcePoints.filter(
    (point, index) =>
      index === 0 ||
      Math.hypot(
        point.x - sourcePoints[index - 1].x,
        point.y - sourcePoints[index - 1].y,
      ) > 1e-8,
  )
  if (
    closed &&
    points.length > 1 &&
    Math.hypot(
      points[0].x - points[points.length - 1].x,
      points[0].y - points[points.length - 1].y,
    ) < 1e-8
  ) {
    points.pop()
  }
  if (points.length < 2) return []

  const halfWidth = strokeWidth / 2
  const segmentCount = closed ? points.length : points.length - 1
  const segments = Array.from({ length: segmentCount }, (_, index) => {
    const start = points[index]
    const end = points[(index + 1) % points.length]
    const dx = end.x - start.x
    const dy = end.y - start.y
    const length = Math.hypot(dx, dy)
    return {
      start,
      end,
      length,
      normal: { x: -dy / length, y: dx / length },
    }
  })
  const offsetBoundary = (distance: number) => {
    const first = closed ? 0 : 1
    const last = closed ? points.length - 1 : points.length - 2
    const boundary: Point[] = []
    if (!closed) {
      const normal = segments[0].normal
      boundary.push({
        x: points[0].x + normal.x * distance,
        y: points[0].y + normal.y * distance,
      })
    }
    for (let index = first; index <= last; index += 1) {
      const previous = segments[(index + segmentCount - 1) % segmentCount]
      const next = segments[index % segmentCount]
      const normalDot =
        previous.normal.x * next.normal.x + previous.normal.y * next.normal.y
      const denominator = 1 + normalDot
      const vertex = points[index]
      if (denominator < 1e-8) {
        boundary.push(
          {
            x: vertex.x + previous.normal.x * distance,
            y: vertex.y + previous.normal.y * distance,
          },
          {
            x: vertex.x + next.normal.x * distance,
            y: vertex.y + next.normal.y * distance,
          },
        )
        continue
      }

      const miterLength =
        (Math.abs(distance) * Math.SQRT2) / Math.sqrt(denominator)
      if (miterLength > strokeWidth * 2) {
        boundary.push(
          {
            x: vertex.x + previous.normal.x * distance,
            y: vertex.y + previous.normal.y * distance,
          },
          {
            x: vertex.x + next.normal.x * distance,
            y: vertex.y + next.normal.y * distance,
          },
        )
        continue
      }
      boundary.push({
        x:
          vertex.x +
          (previous.normal.x + next.normal.x) * (distance / denominator),
        y:
          vertex.y +
          (previous.normal.y + next.normal.y) * (distance / denominator),
      })
    }
    if (!closed) {
      const normal = segments[segmentCount - 1].normal
      boundary.push({
        x: points[points.length - 1].x + normal.x * distance,
        y: points[points.length - 1].y + normal.y * distance,
      })
    }
    return boundary
  }

  if (!closed) {
    return [
      counterClockwise([
        ...offsetBoundary(halfWidth),
        ...offsetBoundary(-halfWidth).reverse(),
      ]),
    ]
  }

  const outerDistance = polygonArea(points) > 0 ? -halfWidth : halfWidth
  return [offsetBoundary(outerDistance), offsetBoundary(-outerDistance)]
}

const flattenHiveBlob = (radius: number): Point[] => {
  const tokens =
    svgHiveBlobD.match(
      /[a-zA-Z]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi,
    ) ?? []
  const scale = radius / SVG_HEX_RADIUS
  const points: Point[] = []
  let index = 0
  let command = ''
  let x = 0
  let y = 0
  while (index < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[index])) {
      command = tokens[index]
      index += 1
      if (command.toLowerCase() === 'z') break
    }
    const relative = command === command.toLowerCase()
    const upperCommand = command.toUpperCase()
    if (upperCommand === 'M') {
      const nextX = Number(tokens[index])
      const nextY = Number(tokens[index + 1])
      x = relative ? x + nextX : nextX
      y = relative ? y + nextY : nextY
      points.push({ x: x * scale, y: y * scale })
      index += 2
      command = relative ? 'l' : 'L'
      continue
    }
    if (upperCommand !== 'C') break

    while (index < tokens.length && !/^[a-zA-Z]$/.test(tokens[index])) {
      const values = tokens.slice(index, index + 6).map(Number)
      const baseX = x
      const baseY = y
      const [x1, y1, x2, y2, endX, endY] = values
      const control1X = relative ? baseX + x1 : x1
      const control1Y = relative ? baseY + y1 : y1
      const control2X = relative ? baseX + x2 : x2
      const control2Y = relative ? baseY + y2 : y2
      const targetX = relative ? baseX + endX : endX
      const targetY = relative ? baseY + endY : endY
      for (let step = 1; step <= 32; step += 1) {
        const t = step / 32
        const inverse = 1 - t
        points.push({
          x:
            (inverse ** 3 * baseX +
              3 * inverse ** 2 * t * control1X +
              3 * inverse * t ** 2 * control2X +
              t ** 3 * targetX) *
            scale,
          y:
            (inverse ** 3 * baseY +
              3 * inverse ** 2 * t * control1Y +
              3 * inverse * t ** 2 * control2Y +
              t ** 3 * targetY) *
            scale,
        })
      }
      x = targetX
      y = targetY
      index += 6
    }
  }
  return points
}

export function getHiveBlobSvgStrokePolygons(
  radius: number,
  strokeWidth: number,
) {
  return getPolylineStrokePolygons(flattenHiveBlob(radius), strokeWidth, true)
}

/**
 * Filled segments used by the SVG ruin renderer. Each wall segment is authored
 * explicitly so the PDF path/stroke implementation below remains unchanged.
 */
export function getRuins2SvgFilledPolygons(
  radius: number,
  strokeWidth: number,
) {
  const { corners } = getRuins2SvgPolygonPoints(radius, 0)
  return getPolylineStrokePolygons(corners, strokeWidth, false)
}

/**
 * Filled segments used by the SVG three-hex ruin renderer; the matching PDF
 * renderer intentionally continues to use its original stroked path.
 */
export function getRuins3SvgFilledPolygons(
  radius: number,
  strokeWidth: number,
) {
  const { corners } = getRuins3SvgPolygonPoints(radius, 0)
  return getPolylineStrokePolygons(corners, strokeWidth, false)
}

/** Filled two-segment warehouse-ruin walls for the SVG map and flat preview. */
export function getMarvelRuinsSvgFilledPolygons(
  radius: number,
  strokeWidth: number,
) {
  const { corners } = getMarvelRuinsShapeSvgPath(radius)
  return getPolylineStrokePolygons(corners, strokeWidth, false)
}

export function getBattlementSvgStrokePolygons(
  radius: number,
  strokeWidth: number,
) {
  const { corners } = getBattlementSvgPolygonPoints(radius, 0)
  return getPolylineStrokePolygons(corners, strokeWidth, true)
}

export function getLadderSvgStrokePolygons(
  radius: number,
  strokeWidth: number,
  offsetX = 0,
) {
  const { corners } = getLadderSvgPolygonPoints(radius, 0, offsetX)
  return [
    ...getPolylineStrokePolygons(corners.slice(0, 4), strokeWidth, true),
    ...getPolylineStrokePolygons(corners.slice(5, 9), strokeWidth, false),
    ...getPolylineStrokePolygons(corners.slice(9), strokeWidth, false),
  ]
}

/** Filled silhouette including the SVG castle-arch's same-color outline. */
export function getCastleArchSvgFilledSilhouettePoints(
  radius: number,
  borderWidth: number,
  strokeWidth: number,
) {
  const { corners } = getCastleArchShapeSvgPolygonPoints(radius, borderWidth)
  const [points] = getPolylineStrokePolygons(corners, strokeWidth, true)
  const silhouette = points ?? corners
  return {
    points: silhouette.map((point) => `${point.x},${point.y}`).join(' '),
    corners: silhouette,
  }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getCastleArchShapeSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const halfBorder = borderWidth / 2
  const apothem = (Math.sqrt(3) * radius) / 2
  const hexWidth = 2 * apothem
  const bottomSideYOuter = 0.5 * radius
  const bottomYOuter = radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const wallInset = 0.2 * radiusInner
  const wallLength = 0.3 * radiusInner
  const sin30 = sinDegrees(30)
  const cos30 = cosDegrees(30)
  const sin60 = sinDegrees(60)
  const cos60 = cosDegrees(60)
  const insetAtMidpoints = borderWidth
  const x1_1 = 0 - wallInset * cos30
  const y1_1 = bottomYOuter - wallInset * sin30
  const x1_2 = -apothem + wallInset * cos30
  const y1_2 = bottomSideYOuter + wallInset * sin30
  const x2_1 = 2 * hexWidth + wallInset * cos30
  const y2_1 = y1_1
  const x2_2 = 2 * hexWidth + apothem - wallInset * cos30
  const y2_2 = y1_2

  /*   
  2 shapes, the left side is smaller, concave, the little spoon, and the right side, the convex shape, the big spoon.
  d= distance inset of wall from hex boundary extremes

  /^\____/^\
 |   ____   |
  \ /    \ /
  //      \\

   */
  const corners: Point[] = [
    {
      x: apothem / 2 - insetAtMidpoints * cos60,
      y: (3 / 4) * radius - insetAtMidpoints * sin60,
    }, // midpoint bottom-right side

    { x: x1_1 + wallLength * cos60, y: y1_1 - wallLength * sin60 }, // inset perimeter1-CCW intrudes into hexagon
    { x: x1_1, y: y1_1 }, // inset perimeter1-CCW

    { x: x1_2, y: y1_2 }, // bottom-left inset perimeter1-CW
    { x: x1_2 + wallLength * cos60, y: y1_2 - wallLength * sin60 }, // inset perimeter1-CW intrudes into hexagon

    { x: -apothem + insetAtMidpoints, y: 0 }, // midpoint left side
    {
      x: -(apothem / 2) + borderWidth * cos60,
      y: (-3 / 4) * radius + 1.15 * borderWidth,
    }, // midpoint top-left side

    {
      x: 2 * hexWidth + apothem / 2 - insetAtMidpoints * cos60,
      y: (-3 / 4) * radius + 1.15 * borderWidth,
    }, // midpoint top-right side far-hex
    { x: 2 * hexWidth + apothem - insetAtMidpoints, y: 0 }, // midpoint right side far-hex

    { x: x2_2 - wallLength * cos60, y: y2_2 - wallLength * sin60 }, // inset perimeter2-CW intrudes into hexagon
    { x: x2_2, y: y2_2 }, // bottom-left inset perimeter2-CW

    { x: x2_1, y: y2_1 }, // inset perimeter2-CCW
    { x: x2_1 - wallLength * cos60, y: y2_1 - wallLength * sin60 }, // inset perimeter2-CW intrudes into hexagon

    {
      x: 2 * hexWidth - apothem / 2 + borderWidth * cos60,
      y: (3 / 4) * radius - borderWidth * sin60,
    }, // midpoint bottom-left side far-hex
  ]

  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getCastleCornerShapeSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const halfBorder = borderWidth / 2
  const apothem = (Math.sqrt(3) * radius) / 2
  const topSideYOuter = -0.5 * radius
  const topYOuter = -radius
  const bottomSideYOuter = 0.5 * radius
  const bottomYOuter = radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const wallInset = 0.2 * radiusInner
  const wallLength = 0.3 * radiusInner
  const sin30 = sinDegrees(30)
  const cos30 = cosDegrees(30)
  const sin60 = sinDegrees(60)
  const cos60 = cosDegrees(60)
  const insetAtMidpoints = borderWidth
  // The inset points for little spoon top to bottom and then big spoon top to bottom
  const x1_1 = -apothem + wallInset * cos30
  const y1_1 = topSideYOuter - wallInset * sin30
  const x1_2 = -apothem + wallInset * cos30
  const y1_2 = bottomSideYOuter + wallInset * sin30
  const x2_1 = 0 - wallInset * cos30
  const y2_1 = topYOuter + wallInset * sin30
  const x2_2 = 0 - wallInset * cos30
  const y2_2 = bottomYOuter - wallInset * sin30

  /*   
  2 shapes, the left side is smaller, concave, the little spoon, and the right side, the convex shape, the big spoon.
  d= distance inset of wall from hex boundary extremes

  _\\d\_
  \     \
  /     /
  \   _/
  /d//

   */
  const corners: Point[] = [
    { x: -apothem + insetAtMidpoints, y: 0 }, // midpoint left side
    { x: x1_1 + wallLength * cos60, y: y1_1 + wallLength * sin60 }, // inset perimeter1-CCW intrudes into hexagon
    { x: x1_1, y: y1_1 }, // top-left inset perimeter1-CCW
    { x: x2_1, y: y2_1 }, // inset perimeter1-CW
    { x: x2_1 + wallLength * cos60, y: y2_1 + wallLength * sin60 }, // inset perimeter1-CW intrudes into hexagon

    {
      x: apothem / 2 - insetAtMidpoints * cos60,
      y: (-3 / 4) * radius + insetAtMidpoints * sin60,
    }, // midpoint top-right side
    { x: apothem - insetAtMidpoints, y: 0 }, // midpoint right side
    {
      x: apothem / 2 - insetAtMidpoints * cos60,
      y: (3 / 4) * radius - insetAtMidpoints * sin60,
    }, // midpoint bottom-right side

    { x: x2_2 + wallLength * cos60, y: y2_2 - wallLength * sin60 }, // inset perimeter2-CCW intrudes into hexagon
    { x: x2_2, y: y2_2 }, // inset perimeter2-CCW
    { x: x1_2, y: y1_2 }, // bottom-left inset perimeter2-CW
    { x: x1_2 + wallLength * cos60, y: y1_2 - wallLength * sin60 }, // inset perimeter2-CW intrudes into hexagon
  ]

  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getCastleEndShapeSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const halfBorder = borderWidth / 2
  const apothem = (Math.sqrt(3) * radius) / 2
  const topSideYOuter = -0.5 * radius
  const bottomSideYOuter = 0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const insetAtMidpoints = borderWidth
  const wallInset = 0.2 * radiusInner
  const wallLength = 0.3 * radiusInner
  const sin60 = sinDegrees(60)
  const cos60 = cosDegrees(60)
  const x1 = -apothem
  const y1 = topSideYOuter + wallInset
  const x2 = -apothem
  const y2 = bottomSideYOuter - wallInset
  /* 
  2 shapes, top and bottom:
  d= distance inset of wall from hex boundary extremes
        _
      _/ \
  d|  _   |
   |   \_/  
  
  */
  const corners: Point[] = [
    { x: x1, y: y1 }, // left side inset perimeter1-CW
    { x: x1 + wallLength, y: y1 }, // left side inset perimeter1-CW intrudes into hexagon

    {
      x: -(apothem / 2) + borderWidth * cos60,
      y: (-3 / 4) * radius + borderWidth * sin60,
    }, // midpoint top-left side
    {
      x: apothem / 2 - borderWidth * cos60,
      y: (-3 / 4) * radius + borderWidth * sin60,
    }, // midpoint top-right side
    { x: apothem - insetAtMidpoints, y: 0 }, // midpoint right side
    {
      x: apothem / 2 - borderWidth * cos60,
      y: (3 / 4) * radius - borderWidth * sin60,
    }, // midpoint bottom-right side
    {
      x: -(apothem / 2) + borderWidth * cos60,
      y: (3 / 4) * radius - borderWidth * sin60,
    }, // midpoint bottom-left side

    { x: x2 + wallLength, y: y2 }, // right side inset perimeter2-CW intrudes into hexagon
    { x: x2, y: y2 }, // left side inset perimeter1-CW intrudes into hexagon
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getCastleStraightShapeSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const halfBorder = borderWidth / 2
  const apothem = (Math.sqrt(3) * radius) / 2
  const topSideYOuter = -0.5 * radius
  const bottomSideYOuter = 0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const insetAtMidpoints = borderWidth
  const wallInset = 0.2 * radiusInner
  const wallLength = 0.3 * radiusInner
  const sin60 = sinDegrees(60)
  const cos60 = cosDegrees(60)
  const x1_1 = -apothem
  const y1_1 = topSideYOuter + wallInset
  const x1_2 = apothem
  const y1_2 = topSideYOuter + wallInset
  const x2_1 = -apothem
  const y2_1 = bottomSideYOuter - wallInset
  const x2_2 = apothem
  const y2_2 = bottomSideYOuter - wallInset
  /* 
  2 shapes, top and bottom:
  d= distance inset of wall from hex boundary extremes
  _
      _/ \_
    
  d|  _   _
   |   \_/  
  
  */
  const corners: Point[] = [
    { x: x1_1, y: y1_1 }, // left side inset perimeter1-CW
    { x: x1_1 + wallLength, y: y1_1 }, // left side inset perimeter1-CW intrudes into hexagon

    {
      x: -(apothem / 2) + insetAtMidpoints * cos60,
      y: (-3 / 4) * radius + insetAtMidpoints * sin60,
    }, // midpoint top-left side
    {
      x: apothem / 2 - insetAtMidpoints * cos60,
      y: (-3 / 4) * radius + insetAtMidpoints * sin60,
    }, // midpoint top-right side

    { x: x1_2 - wallLength, y: y1_2 }, // right side inset perimeter2-CCW intrudes into hexagon
    { x: x1_2, y: y1_2 }, // right side inset perimeter2-CCW

    { x: x2_2, y: y2_2 }, // right side inset perimeter2-CW
    { x: x2_2 - wallLength, y: y2_2 }, // right side inset perimeter2-CW intrudes into hexagon

    {
      x: apothem / 2 - insetAtMidpoints * cos60,
      y: (3 / 4) * radius - insetAtMidpoints * sin60,
    }, // midpoint bottom-right side
    {
      x: -(apothem / 2) + insetAtMidpoints * cos60,
      y: (3 / 4) * radius - insetAtMidpoints * sin60,
    }, // midpoint bottom-left side

    { x: x2_1 + wallLength, y: y2_1 }, // right side inset perimeter2-CW intrudes into hexagon
    { x: x2_1, y: y2_1 }, // left side inset perimeter1-CW intrudes into hexagon
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): a simple rectangle sized by radius and a dialable height factor 0-1
// PDF: rectangle sized to look good on pdf render
export function getLaurShortWallPolygonPoints(
  radius: number,
  heightFactor: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const height = heightFactor * radius

  const corners: Point[] = [
    { x: 0.25 * apothem, y: height / 2 }, // top-left of rectangle
    { x: 1.75 * apothem, y: height / 2 }, // top-right of rectangle
    { x: 1.75 * apothem, y: -height / 2 }, //  bottom-right of rectangle
    { x: 0.25 * apothem, y: -height / 2 }, // bottom-left of rectangle
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): a simple rectangle sized by radius alone.
export function getLaurLongWallSvgPolygonPoints(radius: number) {
  const height = 0.5 * radius
  const corners: Point[] = [
    { x: radius / 4, y: height / 2 }, // top-left of rectangle
    { x: 3 * radius, y: height / 2 }, // top-right of rectangle
    { x: 3 * radius, y: -height / 2 }, //  bottom-right of rectangle
    { x: radius / 4, y: -height / 2 }, // bottom-left of rectangle
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: rectangle whose width/inset are derived from borderWidth.
export function getLaurLongWallPdfPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const leftX = 0
  const rightX = radius * 2.8
  const corners: Point[] = [
    { x: leftX, y: borderWidth || radius / 10 }, // top-left of rectangle
    { x: rightX, y: borderWidth || radius / 10 }, // top-right of rectangle
    { x: rightX, y: -(borderWidth || radius / 10) }, //  bottom-right of rectangle
    { x: leftX, y: -(borderWidth || radius / 10) }, // bottom-left of rectangle
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): a simple rectangle sized by radius alone.
export function getLaurWallRuinSvgPolygonPoints(radius: number) {
  const height = 0.5 * radius
  const corners: Point[] = [
    { x: radius / 4, y: -height / 2 }, // top-left of rectangle
    { x: 1.1 * radius, y: -height / 2 }, // top-right of rectangle
    { x: 1.1 * radius, y: height / 2 }, // bottom-right of rectangle
    { x: radius / 4, y: height / 2 }, // bottom-left of rectangle
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: rectangle positioned relative to the hex geometry instead.
export function getLaurWallRuinPdfPolygonPoints(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2
  // Outer
  const leftX = apothem / 5
  const rightX = 1.25 * apothem
  const bottomY = 0.1 * radius
  const topY = -bottomY
  // Inner hexagon
  const corners: Point[] = [
    { x: leftX, y: topY }, // top-left of rectangle
    { x: rightX, y: topY }, // top-right of rectangle
    { x: rightX, y: bottomY }, // bottom-right of rectangle
    { x: leftX, y: bottomY }, // bottom-left of rectangle
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getRuins2SvgPolygonPoints(radius: number, borderWidth: number) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  // Outer hexagon
  const leftXOuter = -apothem
  const rightXOuter = apothem
  const bottomSideYOuter = 0.5 * radius

  // Inner hexagon
  const radiusInner = radius - halfBorder
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    |    
     \/\/
    */
    { x: leftXOuter, y: topSideYInner }, // top-left hex1
    { x: leftXOuter, y: bottomSideYOuter }, // bottom-left hex1
    { x: 0, y: radius }, //  bottom hex1
    { x: rightXOuter, y: bottomSideYOuter }, //  bottom-right hex1

    { x: hexWidth, y: radius }, //  bottom hex2
    { x: hexWidth + apothem, y: bottomSideYOuter }, //  bottom-right hex2
  ]
  const path = `M ${corners[0].x},${corners[0].y} 
  L ${corners[1].x},${corners[1].y}
  L ${corners[2].x},${corners[2].y}
  L ${corners[3].x},${corners[3].y}
  L ${corners[4].x},${corners[4].y}
  L ${corners[5].x},${corners[5].y}
  `
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners, path }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getRuins3SvgPolygonPoints(radius: number, borderWidth: number) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  // Outer hexagon
  const leftXOuter = -apothem
  const rightXOuter = apothem
  const bottomSideYOuter = 0.5 * radius

  // Inner hexagon
  const radiusInner = radius - halfBorder
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    |    
     \/\/
    */
    { x: leftXOuter, y: topSideYInner }, // top-left hex1
    { x: leftXOuter, y: bottomSideYOuter }, // bottom-left hex1
    { x: 0, y: radius }, //  bottom hex1
    { x: rightXOuter, y: bottomSideYOuter }, //  bottom-right hex1

    { x: hexWidth, y: radius }, //  bottom hex2
    { x: hexWidth + apothem, y: bottomSideYOuter }, //  bottom-right hex2
    { x: 2 * hexWidth, y: radius }, //  bottom hex3
    { x: 2 * hexWidth + apothem, y: bottomSideYOuter }, //  bottom-right hex3
  ]
  const path = `M ${corners[0].x},${corners[0].y} 
  L ${corners[1].x},${corners[1].y}
  L ${corners[2].x},${corners[2].y}
  L ${corners[3].x},${corners[3].y}
  L ${corners[4].x},${corners[4].y}
  L ${corners[5].x},${corners[5].y}
  L ${corners[6].x},${corners[6].y}
  L ${corners[7].x},${corners[7].y}
  `
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners, path }
}
// SVG (2D) only.
export function getFortifiedWallSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const corners: Point[] = [
    /* 
       /    
    __V
    */
    { x: 0, y: radius - borderWidth }, // bottom-inside hex1
    { x: -2 * apothem, y: radius - borderWidth }, // top-left hex2
    { x: -3 * apothem, y: radius / 2 - borderWidth }, // inside left wing
    { x: -3 * apothem, y: radius / 2 }, // end of left wing
    { x: -2 * apothem, y: radius }, // bottom hex2
    { x: 0, y: radius }, // bottom-outside hex1
    { x: apothem, y: radius / 2 }, //  bottom-right-outside hex1
    { x: 2 * apothem, y: -radius }, // bottom-right-outside hex3
    { x: 2 * apothem, y: -2 * radius }, // end of right wing
    { x: 2 * apothem - borderWidth, y: -2 * radius }, // inside right wing

    // { x: 2 * apothem - borderWidth / 2, y: -radius - (borderWidth * ratio) }, //  bottom-right-inside hex3
    { x: apothem + apothemInner, y: -1.5 * radius + 0.5 * radiusInner }, //  bottom-right // FROM MultiHex1

    // { x: apothem - borderWidth / 2, y: (radius / 2) - (borderWidth * ratio) }, //  bottom-right-inside hex1
    { x: apothemInner, y: 0.5 * radiusInner }, //  bottom-right // FROM MultiHex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getMarvelRuinsShapeSvgPath(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const hexWidth = 2 * apothem
  // Outer hexagon
  const rightXOuter = apothem
  const topSideYOuter = -0.5 * radius

  const corners: Point[] = [
    /* 
    
    |____

    */
    { x: -hexWidth + rightXOuter, y: topSideYOuter }, // top-right hex1

    { x: -hexWidth + apothem, y: 1.5 * radius }, // center hex3

    { x: 6 * apothem, y: 1.5 * radius }, // right side hex6
  ]
  const path = `M ${corners[0].x},${corners[0].y} 
  L ${corners[1].x},${corners[1].y}
  L ${corners[2].x},${corners[2].y}
  `
  return { path, corners }
}
// SVG (2D): square/triangle sized by fixed ratios of radiusInner.
export function getLaurPillarShape(radius: number, borderWidth: number) {
  const halfBorder = borderWidth / 2
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const squareSideLength = 0.58 * radiusInner

  const cos30 = cosDegrees(30)
  const corners: Point[] = [
    { x: -squareSideLength * cos30, y: -squareSideLength }, // top-left
    { x: squareSideLength * cos30, y: -squareSideLength }, // top-right
    { x: squareSideLength * cos30, y: squareSideLength }, // bottom-right
    { x: -squareSideLength * cos30, y: squareSideLength }, // bottom-left
  ]
  const cos60 = cosDegrees(60)
  const sin60 = sinDegrees(60)
  const triangeSideLength = 0.77 * radiusInner
  const triangle: Point[] = [
    { x: triangeSideLength * cos60, y: -triangeSideLength * sin60 }, // top-right
    { x: triangeSideLength * cos60, y: triangeSideLength * sin60 }, // bottom-right
    { x: -triangeSideLength, y: 0 }, // mid-left
  ]
  const squarePoints = corners.map((point) => `${point.x},${point.y}`).join(' ')
  const trianglePoints = triangle
    .map((point) => `${point.x},${point.y}`)
    .join(' ')
  return {
    squarePoints,
    trianglePoints: trianglePoints,
  }
}
// PDF: square/triangle sized relative to inset (half of radiusInner).
export function getLaurPillarPdfShape(radius: number, borderWidth: number) {
  const halfBorder = borderWidth / 2
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const squareSideLength = 0.45 * radiusInner // the current laur pillar is definitely about 1/2 radius square
  const topSideYInner = -squareSideLength
  const cos30 = cosDegrees(30)
  const corners: Point[] = [
    { x: -squareSideLength * cos30, y: topSideYInner }, // top-left
    { x: squareSideLength * cos30, y: topSideYInner }, // top-right
    { x: squareSideLength * cos30, y: squareSideLength }, // bottom-right
    { x: -squareSideLength * cos30, y: squareSideLength }, // bottom-left
  ]
  const cos60 = cosDegrees(60)
  const sin60 = sinDegrees(60)
  const triangeSideLength = 0.6 * radiusInner
  const triangle: Point[] = [
    { x: triangeSideLength * cos60, y: -triangeSideLength * sin60 }, // top-right
    { x: triangeSideLength * cos60, y: triangeSideLength * sin60 }, // bottom-right
    { x: -triangeSideLength, y: 0 }, // mid-left
  ]
  const squarePoints = corners.map((point) => `${point.x},${point.y}`).join(' ')
  const trianglePoints = triangle
    .map((point) => `${point.x},${point.y}`)
    .join(' ')
  return {
    squarePoints,
    trianglePoints: trianglePoints,
  }
}
// Identical in both the SVG (2D) and PDF render branches.
export function getJungleTriangleShape(radius: number, borderWidth: number) {
  const halfBorder = borderWidth / 2
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    { x: 0, y: topYInner }, // top
    { x: rightXInner, y: topSideYInner }, // top-right
    { x: leftXInner, y: topSideYInner }, // top-left
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return {
    points,
  }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function getHexagonSvgPolygonPointsAt00(radius: number) {
  // Outer hexagon
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right
    { x: apothem, y: 0.5 * radius }, //  bottom-right
    { x: 0, y: radius }, // bottom
    { x: -apothem, y: 0.5 * radius }, // bottom-left
    { x: -apothem, y: -0.5 * radius }, // top-left
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function getHexagonPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const halfBorder = borderWidth / 2
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    { x: 0, y: topYInner }, // top hex1
    { x: rightXInner, y: topSideYInner }, // top-right
    { x: rightXInner, y: bottomSideYInner }, //  bottom-right
    { x: 0, y: bottomYInner }, // bottom
    { x: leftXInner, y: bottomSideYInner }, // bottom-left
    { x: leftXInner, y: topSideYInner }, // top-left
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get1HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  // Outer hexagon
  const apothem = (Math.sqrt(3) * radius) / 2

  // Inner hexagon
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    // OUTER
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right
    { x: apothem, y: 0.5 * radius }, //  bottom-right
    { x: 0, y: radius }, // bottom
    { x: -apothem, y: 0.5 * radius }, // bottom-left
    { x: -apothem, y: -0.5 * radius }, // top-left
    // MID
    { x: 0, y: -radius }, // top hex1
    // INNER
    { x: 0, y: -radiusInner }, // top hex1
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left
    { x: -apothemInner, y: 0.5 * radiusInner }, // bottom-left
    { x: 0, y: radiusInner }, // bottom
    { x: apothemInner, y: 0.5 * radiusInner }, //  bottom-right
    { x: apothemInner, y: -0.5 * radiusInner }, // top-right
    // END
    { x: 0, y: -radiusInner }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get2HexSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 2 * apothem + apothem, y: -0.5 * radius }, // top-right hex2
    { x: 2 * apothem + apothem, y: 0.5 * radius }, // bottom-right hex2
    { x: 2 * apothem, y: radius }, // bottom hex2

    { x: apothem, y: 0.5 * radius }, // bottom-left hex2, bottom-right hex1

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get2HexPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  // Outer hexagon
  const topSideYOuter = -0.5 * radius
  const bottomSideYOuter = 0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    { x: 0, y: topYInner }, // top hex1
    // { x: apothemInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2
    { x: hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex2
    { x: hexWidth, y: bottomYInner }, // bottom hex2
    // { x: hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex2

    { x: apothem, y: bottomSideYOuter - halfBorder }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    // { x: apothemInner, y: bottomSideYInner }, // bottom-right hex1
    { x: 0, y: bottomYInner }, // bottom hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get2HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const corners: Point[] = [
    // OUTER
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2 TWEENSIE

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 2 * apothem + apothem, y: -0.5 * radius }, // top-right hex2
    { x: 2 * apothem + apothem, y: 0.5 * radius }, // bottom-right hex2
    { x: 2 * apothem, y: radius }, // bottom hex2

    { x: apothem, y: 0.5 * radius }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    //MID
    { x: 0, y: -radius }, // top hex1
    // INNER
    { x: 0, y: -radiusInner }, // top hex1

    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1
    { x: -apothemInner, y: 0.5 * radiusInner }, // bottom-left hex1
    { x: 0, y: radiusInner }, // bottom hex1

    { x: apothem, y: 0.5 * radius - borderWidth }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    { x: 2 * apothem, y: radiusInner }, // bottom hex2
    { x: 2 * apothem + apothemInner, y: 0.5 * radiusInner }, // bottom-right hex2
    { x: 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex2
    { x: 2 * apothem, y: -radiusInner }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-right hex1, top-left hex2 TWEENSIE
    // END
    { x: 0, y: -radiusInner }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get3HexSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 
     /\/\
    |1  2|
     \  /
     | 3|
      \/
    */
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2 TWEENSIE

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 2 * apothem + apothem, y: -0.5 * radius }, // top-right hex2
    { x: 2 * apothem + apothem, y: 0.5 * radius }, // bottom-right hex2

    {
      x: apothem + apothem,
      y: 1.5 * radius - 0.5 * radius,
    }, // bottom hex2, top-right hex3 TWEENSIE

    { x: apothem + apothem, y: 1.5 * radius + 0.5 * radius }, // bottom-right hex3
    { x: apothem, y: 1.5 * radius + radius }, // bottom hex3
    { x: apothem - apothem, y: 1.5 * radius + 0.5 * radius }, // bottom-left hex3

    {
      x: apothem - apothem,
      y: 1.5 * radius - 0.5 * radius,
    }, // top-left hex3, bottom hex1 TWEENSIE

    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get3HexPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  // Outer hexagon
  const rightXOuter = apothem
  const topSideYOuter = -0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
     /\/\
    |    |
     \  /
     |  |
      \/
    */
    { x: 0, y: topYInner }, // top hex1
    // { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2
    { x: hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex2
    // { x: hexWidth, y: bottomYInner }, // bottom hex2

    {
      x: rightXOuter + apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - 0.5 * borderWidth,
    }, // bottom hex2, top-right hex3 TWEENSIE

    // { x: rightXOuter + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex3
    { x: rightXOuter + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3
    { x: rightXOuter, y: 1.5 * radius + radiusInner }, // bottom hex3
    { x: rightXOuter - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex3
    // { x: rightXOuter - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex3

    {
      x: rightXOuter - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - 0.5 * borderWidth,
    }, // top-left hex3, bottom hex1 TWEENSIE

    // { x: topX, y: bottomYInner }, // bottom hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get3HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
     /\/\
    |1  2|
     \  /
     | 3|
      \/
    */
    // OUTER
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2
    { x: 3 * apothem, y: 0.5 * radius }, // bottom-right hex2

    { x: 2 * apothem, y: radius }, // bottom hex2, top-right hex3

    { x: 2 * apothem, y: 2 * radius }, // bottom-right hex3
    { x: apothem, y: 2.5 * radius }, // bottom hex3
    { x: 0, y: 2 * radius }, // bottom-left hex3

    { x: 0, y: radius }, // top-left hex3, bottom hex1

    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    // MID
    { x: 0, y: -radius }, // top hex1
    // INNER
    { x: 0, y: -radius + borderWidth }, // top hex1

    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1
    { x: -apothemInner, y: 0.5 * radiusInner }, // bottom-left hex1

    { x: apothem - apothemInner, y: radius - 0.5 * borderWidth }, // bottom hex1, top-left hex3 TWEENSIE

    { x: apothem - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex3
    { x: apothem, y: 2.5 * radius - borderWidth }, // bottom hex3
    { x: apothem + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3

    { x: apothem + apothemInner, y: radius - 0.5 * borderWidth }, // bottom hex2, top-right hex3 TWEENSIE

    { x: 2 * apothem + apothemInner, y: 0.5 * radiusInner }, // bottom-right hex2
    { x: 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex2
    { x: 2 * apothem, y: -radius + borderWidth }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-right hex1, top-left hex2 TWEENSIE
    // END
    { x: 0, y: -radius + borderWidth }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): only used for castle arch, no outline needed. Border drawn separately.
export function get3HexStraightSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  // Outer hexagon
  // Inner hexagon

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢
    1 2 3
    */
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2 TWEENSIE

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 2 * apothem + apothem, y: -0.5 * radius }, // top-right hex2

    { x: 4 * apothem - apothem, y: -0.5 * radius }, // top-left hex3
    { x: 4 * apothem, y: -radius }, //  top hex3
    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3
    { x: 5 * apothem, y: 0.5 * radius }, // bottom-right hex3
    { x: 4 * apothem, y: radius }, // bottom hex3

    { x: 3 * apothem, y: 0.5 * radius }, // bottom-left hex3, bottom-right hex2 TWEENSIE

    { x: 2 * apothem, y: radius }, // bottom hex2

    { x: apothem, y: 0.5 * radius }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get3HexStraightPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem

  // Outer hexagon
  const topSideYOuter = -0.5 * radius
  const bottomSideYOuter = 0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢
    1 2 3
    */
    { x: 0, y: topYInner }, // top hex1
    // { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2

    { x: 2 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex3
    { x: 2 * hexWidth, y: topYInner }, //  top hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex3
    { x: 2 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex3
    { x: 2 * hexWidth, y: bottomYInner }, // bottom hex3
    // { x: 2 * hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex3

    { x: 3 * apothem, y: bottomSideYOuter - halfBorder }, // bottom-left hex3, bottom-right hex2 TWEENSIE

    // { x: hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex2
    { x: hexWidth, y: bottomYInner }, // bottom hex2
    // { x: hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex2

    { x: apothem, y: bottomSideYOuter - halfBorder }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    // { x: rightXInner, y: bottomSideYInner }, // bottom-right hex1
    { x: 0, y: bottomYInner }, // bottom hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get5HexStraightSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢ ⬢
    1 2 3 4 5
    */
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2

    { x: 2 * apothem, y: -radius }, //  top hex2

    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2, top-left hex3

    { x: 4 * apothem, y: -radius }, //  top hex3

    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3, top-left hex4

    { x: 6 * apothem, y: -radius }, //  top hex4

    { x: 7 * apothem, y: -0.5 * radius }, // top-right hex4, top-left hex5

    { x: 8 * apothem, y: -radius }, //  top hex5
    { x: 9 * apothem, y: -0.5 * radius }, // top-right hex5
    { x: 9 * apothem, y: 0.5 * radius }, // bottom-right hex5
    { x: 8 * apothem, y: radius }, // bottom hex5

    { x: 7 * apothem, y: 0.5 * radius }, // bottom-left hex5, bottom-right hex4

    { x: 6 * apothem, y: radius }, // bottom hex4

    { x: 5 * apothem, y: 0.5 * radius }, // bottom-left hex4, bottom-right hex3

    { x: 4 * apothem, y: radius }, // bottom hex3

    { x: 3 * apothem, y: 0.5 * radius }, // bottom-left hex3, bottom-right hex2

    { x: 2 * apothem, y: radius }, // bottom hex2

    { x: apothem, y: 0.5 * radius }, // bottom-left hex2, bottom-right hex1

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get5HexStraightPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Outer hexagon
  const topSideYOuter = -0.5 * radius
  const bottomSideYOuter = 0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢ ⬢
    1 2 3 4 5
    */
    { x: topX, y: topYInner }, // top hex1
    // { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    // { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2

    { x: 3 * apothem, y: topSideYOuter + halfBorder }, // top-right hex2, top-left hex3 TWEENSIE

    // { x: 2 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex3
    { x: 2 * hexWidth, y: topYInner }, //  top hex3
    // { x: 2 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex3

    { x: 5 * apothem, y: topSideYOuter + halfBorder }, // top-right hex3, top-left hex4 TWEENSIE

    // { x: 3 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex4
    { x: 3 * hexWidth, y: topYInner }, //  top hex4
    // { x: 3 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex4

    { x: 7 * apothem, y: topSideYOuter + halfBorder }, // top-right hex4, top-left hex5 TWEENSIE

    // { x: 4 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex5
    { x: 4 * hexWidth, y: topYInner }, //  top hex5
    { x: 4 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex5
    { x: 4 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex5
    { x: 4 * hexWidth, y: bottomYInner }, // bottom hex5
    // { x: 4 * hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex5

    { x: 7 * apothem, y: bottomSideYOuter - halfBorder }, // bottom-left hex5, bottom-right hex4 TWEENSIE

    // { x: 3 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex4
    { x: 3 * hexWidth, y: bottomYInner }, // bottom hex4
    // { x: 3 * hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex4

    { x: 5 * apothem, y: bottomSideYOuter - halfBorder }, // bottom-left hex4, bottom-right hex3 TWEENSIE

    // { x: 2 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex3
    { x: 2 * hexWidth, y: bottomYInner }, // bottom hex3
    // { x: 2 * hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex3

    { x: 3 * apothem, y: bottomSideYOuter - halfBorder }, // bottom-left hex3, bottom-right hex2 TWEENSIE

    // { x: hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex2
    { x: hexWidth, y: bottomYInner }, // bottom hex2
    // { x: hexWidth - apothemInner, y: bottomSideYInner }, // bottom-left hex2

    { x: apothem, y: bottomSideYOuter - halfBorder }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    // { x: rightXInner, y: bottomSideYInner }, // bottom-right hex1
    { x: topX, y: bottomYInner }, // bottom hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get5HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢ ⬢
    1 2 3 4 5
    */
    // OUTER
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2 TWEENSIE

    { x: 2 * apothem, y: -radius }, //  top hex2

    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2, top-left hex3 TWEENSIE

    { x: 4 * apothem, y: -radius }, //  top hex3

    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3, top-left hex4 TWEENSIE

    { x: 6 * apothem, y: -radius }, //  top hex4

    { x: 7 * apothem, y: -0.5 * radius }, // top-right hex4, top-left hex5 TWEENSIE

    { x: 8 * apothem, y: -radius }, //  top hex5
    { x: 9 * apothem, y: -0.5 * radius }, // top-right hex5
    { x: 9 * apothem, y: 0.5 * radius }, // bottom-right hex5
    { x: 8 * apothem, y: radius }, // bottom hex5

    { x: 7 * apothem, y: 0.5 * radius }, // bottom-left hex5, bottom-right hex4 TWEENSIE

    { x: 6 * apothem, y: radius }, // bottom hex4

    { x: 5 * apothem, y: 0.5 * radius }, // bottom-left hex4, bottom-right hex3 TWEENSIE

    { x: 4 * apothem, y: radius }, // bottom hex3

    { x: 3 * apothem, y: 0.5 * radius }, // bottom-left hex3, bottom-right hex2 TWEENSIE

    { x: 2 * apothem, y: radius }, // bottom hex2

    { x: apothem, y: 0.5 * radius }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    // MID
    { x: 0, y: -radius }, // top hex1
    { x: 0, y: -radius + borderWidth }, // top hex1
    // INNER
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1
    { x: -apothemInner, y: 0.5 * radiusInner }, // bottom-left hex1
    { x: 0, y: radiusInner }, // bottom hex1

    { x: apothem, y: 0.5 * radius - borderWidth }, // bottom-left hex2, bottom-right hex1 TWEENSIE

    { x: 2 * apothem, y: radiusInner }, // bottom hex2

    { x: 3 * apothem, y: 0.5 * radius - borderWidth }, // bottom-left hex3, bottom-right hex2 TWEENSIE

    { x: 4 * apothem, y: radiusInner }, // bottom hex3

    { x: 5 * apothem, y: 0.5 * radius - borderWidth }, // bottom-left hex4, bottom-right hex3 TWEENSIE

    { x: 6 * apothem, y: radiusInner }, // bottom hex4

    { x: 7 * apothem, y: 0.5 * radius - borderWidth }, // bottom-left hex5, bottom-right hex4 TWEENSIE

    { x: 8 * apothem, y: radiusInner }, // bottom hex5
    { x: 8 * apothem + apothemInner, y: 0.5 * radiusInner }, // bottom-right hex5
    { x: 8 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex5
    { x: 8 * apothem, y: -radiusInner }, //  top hex5

    { x: 7 * apothem, y: -0.5 * radius + borderWidth }, // top-right hex4, top-left hex5 TWEENSIE

    { x: 6 * apothem, y: -radiusInner }, //  top hex4

    { x: 5 * apothem, y: -0.5 * radius + borderWidth }, // top-right hex3, top-left hex4 TWEENSIE

    { x: 4 * apothem, y: -radiusInner }, //  top hex3

    { x: 3 * apothem, y: -0.5 * radius + borderWidth }, // top-right hex2, top-left hex3 TWEENSIE

    { x: 2 * apothem, y: -radiusInner }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-right hex1, top-left hex2 TWEENSIE

    // END
    { x: 0, y: -radius + borderWidth }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get4HexSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 
    /\/\
    |    |
     \   \
     |    |
      \/\/
    */
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: 0.5 * radius }, // bottom-right hex2, top hex3

    { x: 4 * apothem, y: radius }, // top-right hex3
    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex3
    { x: 3 * apothem, y: 1.5 * radius + radius }, // bottom hex3

    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex3, bottom-right hex4

    { x: apothem, y: 2.5 * radius }, // bottom hex4
    { x: 0, y: 2 * radius }, // bottom-left hex4

    { x: 0, y: radius }, // top-left hex4, bottom hex1

    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get4HexPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Outer hexagon
  const rightXOuter = apothem
  const topSideYOuter = -0.5 * radius

  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  // const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    /\/\
    |    |
     \   \
     |    |
      \/\/
    */
    { x: topX, y: topYInner }, // top hex1
    // { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2
    // { x: hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex2

    { x: hexWidth + apothemInner, y: bottomSideYInner + halfBorder }, // bottom-right hex2, top hex3 TWEENSIE

    // { x: 1.5 * hexWidth, y: 1.5 * radius - radiusInner }, // top hex3
    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex3
    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3
    { x: 1.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex3
    // { x: 1.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex3

    { x: rightXOuter + apothem, y: 2 * radius - halfBorder }, // bottom-left hex3, bottom-right hex4 TWEENSIE

    // { x: rightXOuter + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex4
    { x: rightXOuter, y: 1.5 * radius + radiusInner }, // bottom hex4
    { x: rightXOuter - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex4
    // { x: rightXOuter - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex4

    {
      x: rightXOuter - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - halfBorder,
    }, // top-left hex4, bottom hex1 TWEENSIE

    // { x: topX, y: radiusInner }, // bottom hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get4HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
    /\/\
    |    |
     \   \
     |    |
      \/\/
    */
    //  OUTER
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2 TWEENSIE

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: 0.5 * radius }, // bottom-right hex2, top hex3 TWEENSIE

    { x: 4 * apothem, y: radius }, // top-right hex3
    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex3
    { x: 3 * apothem, y: 1.5 * radius + radius }, // bottom hex3

    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex3, bottom-right hex4 TWEENSIE

    { x: apothem, y: 2.5 * radius }, // bottom hex4
    { x: 0, y: 2 * radius }, // bottom-left hex4

    { x: 0, y: radius }, // top-left hex4, bottom hex1 TWEENSIE

    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    // MID
    { x: 0, y: -radius }, // top hex1
    { x: 0, y: -radius + borderWidth }, // top hex1
    // INNER
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1
    { x: -apothemInner, y: 0.5 * radiusInner }, // bottom-left hex1

    {
      x: apothem - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - borderWidth,
    }, // top-left hex4, bottom hex1 TWEENSIE

    { x: apothem - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex4
    { x: apothem, y: 1.5 * radius + radiusInner }, // bottom hex4

    { x: 2 * apothem, y: 2 * radius - borderWidth }, // bottom-left hex3, bottom-right hex4 TWEENSIE

    { x: 3 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex3
    { x: 3 * apothem + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3
    { x: 3 * apothem + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex3

    { x: 2 * apothem + apothemInner, y: 0.5 * radiusInner + borderWidth }, // bottom-right hex2, top hex3 TWEENSIE

    { x: 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex2
    { x: 2 * apothem, y: -radiusInner }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-right hex1, top-left hex2 TWEENSIE
    // END
    { x: 0, y: -radius + borderWidth }, // top hex1
    { x: 0, y: -radius }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get6HexSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢
   ⬢ ⬢ ⬢
    1 2 3
   6 5 4
    */
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1
    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 4 * apothem, y: -radius }, //  top hex3
    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3
    { x: 5 * apothem, y: 0.5 * radius }, // bottom-right hex3
    { x: 4 * apothem, y: radius }, // bottom hex3

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex4
    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex4
    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex4

    { x: apothem, y: 2.5 * radius }, // bottom hex5
    { x: 0, y: 2 * radius }, // bottom-left hex5

    { x: -apothem, y: 2.5 * radius }, // bottom hex6
    { x: -2 * apothem, y: 2 * radius }, // bottom-left hex6
    { x: -2 * apothem, y: radius }, // top-left hex6
    { x: -apothem, y: 0.5 * radius }, // top hex6

    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get6HexPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Outer hexagon
  const topSideYOuter = -0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  // const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  // const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢
   ⬢ ⬢ ⬢
    1 2 3
   6 5 4
    */
    { x: topX, y: topYInner }, // top hex1
    // { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    // { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2

    { x: 3 * apothem, y: topSideYOuter + halfBorder }, // top-right hex2, top-left hex3 TWEENSIE

    // { x: 2 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex3
    { x: 2 * hexWidth, y: topYInner }, //  top hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex3
    { x: 2 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex3
    // { x: 2 * hexWidth, y: bottomYInner }, // bottom hex3

    {
      x: 1.5 * hexWidth + apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - halfBorder,
    }, // bottom hex3, top-right hex4 TWEENSIE

    // { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex4
    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex4
    { x: 1.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex4
    // { x: 1.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex4

    { x: 2 * apothem, y: 1.5 * radius + 0.5 * radiusInner - halfBorder / 2 }, // bottom-left hex4, bottom-right hex5 TWEENSIE

    // { x: 0.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex5
    { x: 0.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex5
    // { x: 0.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex5

    { x: 0, y: 1.5 * radius + 0.5 * radiusInner - halfBorder / 2 }, // bottom-left hex5, bottom-right hex6 TWEENSIE

    // { x: -0.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex6
    { x: -0.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex6
    { x: -0.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex6
    { x: -0.5 * hexWidth - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex6
    // { x: -0.5 * hexWidth, y: 1.5 * radius - radiusInner }, // top hex6

    { x: leftXInner, y: bottomSideYInner + halfBorder }, // top hex6, bottom-left hex1 TWEENSIE

    // { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get6HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢
   ⬢ ⬢ ⬢
    1 2 3
   6 5 4
    */
    // OUTER
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1
    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 4 * apothem, y: -radius }, //  top hex3
    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3
    { x: 5 * apothem, y: 0.5 * radius }, // bottom-right hex3
    { x: 4 * apothem, y: radius }, // bottom hex3

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex4
    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex4
    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex4

    { x: apothem, y: 2.5 * radius }, // bottom hex5
    { x: 0, y: 2 * radius }, // bottom-left hex5

    { x: -apothem, y: 2.5 * radius }, // bottom hex6
    { x: -2 * apothem, y: 2 * radius }, // bottom-left hex6
    { x: -2 * apothem, y: radius }, // top-left hex6
    { x: -apothem, y: 0.5 * radius }, // top hex6

    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    // MID
    { x: 0, y: -radius }, // top hex1

    // INNER
    { x: 0, y: -radiusInner }, // top hex1
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1

    { x: -apothemInner, y: 0.5 * radiusInner + borderWidth }, // top hex6, bottom-left hex1 TWEENSIE

    {
      x: -0.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner,
    }, // top-left hex6
    {
      x: -0.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-left hex6
    { x: -0.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex6

    { x: 0, y: 1.5 * radius + 0.5 * radiusInner - borderWidth / 2 }, // bottom-left hex5, bottom-right hex6 TWEENSIE

    { x: 0.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex5

    { x: 2 * apothem, y: 1.5 * radius + 0.5 * radiusInner - borderWidth / 2 }, // bottom-left hex4, bottom-right hex5 TWEENSIE

    { x: 3 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex4
    {
      x: 1.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-right hex4

    {
      x: 1.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - borderWidth,
    }, // bottom hex3, top-right hex4 TWEENSIE

    { x: 2 * 2 * apothem + apothemInner, y: 0.5 * radiusInner }, // bottom-right hex3
    { x: 2 * 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex3
    { x: 2 * 2 * apothem, y: -radiusInner }, //  top hex3

    { x: 3 * apothem, y: -0.5 * radius + borderWidth }, // top-right hex2, top-left hex3 TWEENSIE

    { x: 2 * apothem, y: -radiusInner }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-right hex1, top-left hex2 TWEENSIE
    // END
    { x: 0, y: -radiusInner }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function getMarvel6HexSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 
     /\/\
    |6  1|
     \   \/\/\
     | 5 2 3 4|
      \/\/\/\/
    */
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1

    { x: apothem, y: 0.5 * radius }, // bottom-right hex1, top hex2

    { x: 2 * apothem, y: radius }, // top-right hex2, top-left hex3

    { x: 3 * apothem, y: 0.5 * radius }, // top hex3

    { x: 4 * apothem, y: radius }, // top-right hex3, top-left hex4

    { x: 5 * apothem, y: 0.5 * radius }, // top hex4
    { x: 6 * apothem, y: radius }, // top-right hex4
    { x: 6 * apothem, y: 2 * radius }, // bottom-right hex4
    { x: 5 * apothem, y: 2.5 * radius }, // bottom hex4

    { x: 4 * apothem, y: 2 * radius }, // bottom-left hex4, bottom-right hex3

    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex3

    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex3, bottom-right hex2

    { x: apothem, y: 2.5 * radius }, // bottom hex2

    { x: 0, y: 2 * radius }, // bottom-left hex2, bottom-right hex5

    { x: -apothem, y: 2.5 * radius }, // bottom hex5
    { x: -2 * apothem, y: 2 * radius }, // bottom-left hex5

    { x: -2 * apothem, y: radius }, // top-left hex5, bottom hex6

    { x: -2 * apothem + -apothem, y: 0.5 * radius }, // bottom-left hex6
    { x: -2 * apothem + -apothem, y: -0.5 * radius }, // top-left hex6
    { x: -2 * apothem, y: -radius }, // top hex6

    { x: -apothem, y: -0.5 * radius }, // top-right hex6, top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function getMarvel6HexPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  // Outer hexagon
  const rightXOuter = apothem
  const topSideYOuter = -0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  // const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
     /\/\
    |6  1|
     \   \/\/\
     | 5 2 3 4|
      \/\/\/\/
    */
    { x: -apothemInner, y: topSideYInner }, // top-left hex1
    { x: 0, y: topYInner }, // top hex1
    { x: rightXInner, y: topSideYInner }, // top-right hex1
    // { x: apothemInner, y: bottomSideYInner }, // bottom-right hex1

    { x: apothemInner, y: bottomSideYInner + halfBorder }, // bottom-right hex1, top hex2 TWEENSIE

    // { x: 0.5 * hexWidth, y: 1.5 * radius - radiusInner }, // top hex2
    // { x: 0.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex2

    { x: 2 * apothem, y: 1.5 * radius - 0.5 * radiusInner + halfBorder / 2 }, // top-right hex2, top-left hex3 TWEENSIE

    // { x: 1.5 * hexWidth - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex3
    { x: 1.5 * hexWidth, y: 1.5 * radius - radiusInner }, // top hex3
    // { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex3

    { x: 4 * apothem, y: 1.5 * radius - 0.5 * radiusInner + halfBorder / 2 }, // top-right hex3, top-left hex4 TWEENSIE

    // { x: 2.5 * hexWidth - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex4
    { x: 2.5 * hexWidth, y: 1.5 * radius - radiusInner }, // top hex4
    { x: 2.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex4
    { x: 2.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex4
    { x: 2.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex4
    // { x: 2.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex4

    { x: 4 * apothem, y: 1.5 * radius + 0.5 * radiusInner - halfBorder / 2 }, // bottom-left hex4, bottom-right hex3 TWEENSIE

    // { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3
    { x: 1.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex3
    // { x: 1.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex3

    { x: 2 * apothem, y: 1.5 * radius + 0.5 * radiusInner - halfBorder / 2 }, // bottom-left hex3, bottom-right hex2 TWEENSIE

    // { x: 0.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex2
    { x: 0.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex2
    // { x: 0.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex2

    { x: 0, y: 1.5 * radius + 0.5 * radiusInner - halfBorder / 2 }, // bottom-left hex2, bottom-right hex5 TWEENSIE

    // {
    //   x: -hexWidth + rightXOuter + apothemInner,
    //   y: 1.5 * radius + 0.5 * radiusInner,
    // }, //bottom-right hex5
    { x: -hexWidth + rightXOuter, y: 1.5 * radius + radiusInner }, // bottom hex5
    {
      x: -hexWidth + rightXOuter - apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-left hex5
    // {
    //   x: -hexWidth + rightXOuter - apothemInner,
    //   y: 1.5 * radius - 0.5 * radiusInner,
    // }, // top-left hex5

    {
      x: -hexWidth + rightXOuter - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - halfBorder,
    }, // top-left hex5, bottom hex6 TWEENSIE

    // { x: -hexWidth, y: bottomYInner }, // bottom hex6
    { x: -hexWidth + leftXInner, y: bottomSideYInner }, // bottom-left hex6
    { x: -hexWidth + leftXInner, y: topSideYInner }, // top-left hex6
    { x: -hexWidth, y: topYInner }, // top hex6
    // { x: -hexWidth - leftXInner, y: topSideYInner }, // top-right hex6

    { x: -apothem, y: topSideYOuter + halfBorder }, // top-right hex6, top-left hex1 TWEENSIE
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function getMarvel6HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
     /\/\
    |6  1|
     \   \/\/\
     | 5 2 3 4|
      \/\/\/\/
    */
    // OUTER
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1

    { x: apothem, y: 0.5 * radius }, // bottom-right hex1, top hex2 TWEENSIE

    { x: 2 * apothem, y: radius }, // top-right hex2, top-left hex3

    { x: 3 * apothem, y: 0.5 * radius }, // top hex3

    { x: 4 * apothem, y: radius }, // top-right hex3, top-left hex4

    { x: 5 * apothem, y: 0.5 * radius }, // top hex4
    { x: 6 * apothem, y: radius }, // top-right hex4
    { x: 6 * apothem, y: 2 * radius }, // bottom-right hex4
    { x: 5 * apothem, y: 2.5 * radius }, // bottom hex4

    { x: 4 * apothem, y: 2 * radius }, // bottom-left hex4, bottom-right hex3

    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex3

    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex3, bottom-right hex2

    { x: apothem, y: 2.5 * radius }, // bottom hex2

    { x: 0, y: 2 * radius }, // bottom-left hex2, bottom-right hex5

    { x: -apothem, y: 2.5 * radius }, // bottom hex5
    { x: -2 * apothem, y: 2 * radius }, // bottom-left hex5

    { x: -2 * apothem, y: radius }, // top-left hex5, bottom hex6

    { x: -2 * apothem + -apothem, y: 0.5 * radius }, // bottom-left hex6
    { x: -2 * apothem + -apothem, y: -0.5 * radius }, // top-left hex6
    { x: -2 * apothem, y: -radius }, // top hex6

    { x: -apothem, y: -0.5 * radius }, // top-right hex6, top-left hex1

    { x: -apothem, y: -0.5 * radius }, // top-left hex1

    //MID
    { x: 0, y: -radius }, // top hex1
    { x: 0, y: -radiusInner }, // top hex1

    // INNER
    { x: -apothem, y: -0.5 * radius + borderWidth }, // top-left hex1, top-right hex6 TWEENSIE

    { x: -(2 * apothem), y: -radiusInner }, // top hex6
    { x: -(2 * apothem) + -apothemInner, y: -0.5 * radiusInner }, // top-left hex6
    { x: -(2 * apothem) + -apothemInner, y: 0.5 * radiusInner }, // bottom-left hex6

    {
      x: -(2 * apothem) + apothem - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - borderWidth,
    }, // bottom hex6, top-left hex5 TWEENSIE

    {
      x: -(2 * apothem) + apothem - apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-left hex5
    { x: -(2 * apothem) + apothem, y: 1.5 * radius + radiusInner }, // bottom hex5

    { x: 0, y: 1.5 * radius + 0.5 * radiusInner - borderWidth / 2 }, // bottom-left hex2, bottom-right hex5 TWEENSIE

    { x: 0.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex2

    {
      x: 2 * apothem,
      y: 1.5 * radius + 0.5 * radiusInner - borderWidth / 2,
    }, // bottom-left hex3, bottom-right hex2 TWEENSIE

    { x: 1.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex3

    {
      x: 4 * apothem,
      y: 1.5 * radius + 0.5 * radiusInner - borderWidth / 2,
    }, // bottom-left hex4, bottom-right hex3 TWEENSIE

    { x: 2.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex4
    {
      x: 2.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-right hex4
    {
      x: 2.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner,
    }, // top-right hex4
    { x: 2.5 * 2 * apothem, y: 1.5 * radius - radiusInner }, // top hex4

    {
      x: 4 * apothem,
      y: 1.5 * radius - 0.5 * radiusInner + borderWidth / 2,
    }, // top-right hex3, top-left hex4 TWEENSIE

    { x: 1.5 * 2 * apothem, y: 1.5 * radius - radiusInner }, // top hex3

    {
      x: 2 * apothem,
      y: 1.5 * radius - 0.5 * radiusInner + borderWidth / 2,
    }, // top-right hex2, top-left hex3 TWEENSIE

    { x: apothemInner, y: 0.5 * radiusInner + borderWidth }, // bottom-right hex1, top hex2 TWEENSIE

    { x: apothemInner, y: -0.5 * radiusInner }, // top-right hex1

    //END
    { x: 0, y: -radiusInner }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get7HexSvgPolygonPointsAt00(radius: number) {
  // Outer hexagon
  const apothem = (Math.sqrt(3) * radius) / 2
  const hexWidth = 2 * apothem

  const corners: Point[] = [
    /* 
     1 2
    6 ⬢ 3
     5 4  
    */
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2

    { x: hexWidth, y: -radius }, //  top hex2
    { x: 1.5 * hexWidth, y: -0.5 * radius }, // top-right hex2

    { x: 1.5 * hexWidth, y: 0.5 * radius }, // bottom-right hex2, top hex3

    { x: 2 * hexWidth, y: radius }, // top-right hex3
    { x: 2 * hexWidth, y: 2 * radius }, // bottom-right hex3

    {
      x: 1.5 * hexWidth,
      y: 2.5 * radius,
    }, // bottom hex3, top-right hex4

    { x: 1.5 * hexWidth, y: 3.5 * radius }, // bottom-right hex4
    { x: hexWidth, y: 4 * radius }, // bottom hex4

    {
      x: apothem,
      y: 3.5 * radius,
    }, // bottom-left hex4, bottom-right hex5

    { x: 0, y: 4 * radius }, // bottom hex5
    { x: -apothem, y: 3.5 * radius }, // bottom-left hex5

    { x: -apothem, y: 2.5 * radius }, // top-left hex5, bottom hex6

    { x: -hexWidth, y: 2 * radius }, // bottom-left hex6
    { x: -hexWidth, y: 1 * radius }, // top-left hex6

    { x: -apothem, y: 0.5 * radius }, // top hex6, bottom-left hex6

    // { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get7HexPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Outer hexagon
  const leftXOuter = -apothem
  const topSideYOuter = -0.5 * radius
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  // const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
     1 2
    6 ⬢ 3
     5 4  
    */
    { x: topX, y: topYInner }, // top hex1
    // { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2
    // { x: hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex2

    { x: hexWidth + apothemInner, y: bottomSideYInner + halfBorder }, // bottom-right hex2, top hex3 TWEENSIE

    // { x: 1.5 * hexWidth, y: 1.5 * radius - radiusInner }, // top hex3
    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex3
    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3
    // { x: 1.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex3

    {
      x: hexWidth + apothemInner,
      y: 3 * radius - 0.5 * radiusInner - halfBorder,
    }, // bottom hex3, top-right hex4 TWEENSIE

    // { x: hexWidth + apothemInner, y: 3 * radius - 0.5 * radiusInner }, // top-right hex4
    { x: hexWidth + apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-right hex4
    { x: hexWidth, y: 3 * radius + radiusInner }, // bottom hex4
    // { x: hexWidth - apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-left hex4

    {
      x: hexWidth - apothemInner - halfBorder,
      y: 3 * radius + 0.5 * radiusInner - halfBorder / 2,
    }, // bottom-left hex4, bottom-right hex5 TWEENSIE

    // { x: apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-right hex5
    { x: topX, y: 3 * radius + radiusInner }, // bottom hex5
    { x: -apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-left hex5
    // { x: -apothemInner, y: 3 * radius - 0.5 * radiusInner }, // top-left hex5

    { x: -apothemInner, y: 3 * radius - 0.5 * radiusInner - halfBorder }, // top-left hex5, bottom hex6 TWEENSIE

    // { x: leftXOuter, y: 1.5 * radius + radiusInner }, // bottom hex6
    { x: leftXOuter - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex6
    { x: leftXOuter - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex6
    // { x: leftXOuter, y: 1.5 * radius - radiusInner }, // top hex6

    { x: leftXInner, y: bottomSideYInner + halfBorder }, // top hex6, bottom-left hex6 TWEENSIE

    // { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get7HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const topX = 0
  // Outer hexagon
  const apothem = (Math.sqrt(3) * radius) / 2
  const hexWidth = 2 * apothem

  // Inner hexagon
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
     1 2
    6 ⬢ 3
     5 4  
    */

    //  OUTER
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2

    { x: hexWidth, y: -radius }, //  top hex2
    { x: 1.5 * hexWidth, y: -0.5 * radius }, // top-right hex2

    { x: 1.5 * hexWidth, y: 0.5 * radius }, // bottom-right hex2, top hex3

    { x: 2 * hexWidth, y: radius }, // top-right hex3
    { x: 2 * hexWidth, y: 2 * radius }, // bottom-right hex3

    {
      x: 1.5 * hexWidth,
      y: 2.5 * radius,
    }, // bottom hex3, top-right hex4

    { x: 1.5 * hexWidth, y: 3.5 * radius }, // bottom-right hex4
    { x: hexWidth, y: 4 * radius }, // bottom hex4

    {
      x: apothem,
      y: 3.5 * radius,
    }, // bottom-left hex4, bottom-right hex5

    { x: 0, y: 4 * radius }, // bottom hex5
    { x: -apothem, y: 3.5 * radius }, // bottom-left hex5

    { x: -apothem, y: 2.5 * radius }, // top-left hex5, bottom hex6

    { x: -hexWidth, y: 2 * radius }, // bottom-left hex6
    { x: -hexWidth, y: 1 * radius }, // top-left hex6

    { x: -apothem, y: 0.5 * radius }, // top hex6, bottom-left hex6

    { x: -apothem, y: -0.5 * radius }, // top-left hex1

    // MIDPOINT
    { x: 0, y: -radius }, // top hex1

    // INNER
    { x: topX, y: -radiusInner }, // top hex1
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1

    { x: -apothemInner, y: 0.5 * radiusInner + borderWidth }, // top hex6, bottom-left hex1 TWEENSIE

    { x: -apothem - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex6
    { x: -apothem - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex6

    { x: -apothemInner, y: 3 * radius - 0.5 * radiusInner - borderWidth }, // top-left hex5, bottom hex6 TWEENSIE

    { x: -apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-left hex5
    { x: topX, y: 3 * radius + radiusInner }, // bottom hex5

    { x: apothem, y: 3 * radius + 0.5 * radiusInner - borderWidth / 2 }, // bottom-left hex4, bottom-right hex5 TWEENSIE

    { x: hexWidth, y: 3 * radius + radiusInner }, // bottom hex4
    { x: hexWidth + apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-right hex4

    {
      x: hexWidth + apothemInner,
      y: 3 * radius - 0.5 * radiusInner - borderWidth,
    }, // bottom hex3, top-right hex4 TWEENSIE

    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3
    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex3

    { x: hexWidth + apothemInner, y: 0.5 * radiusInner + borderWidth }, // bottom-right hex2, top hex3 TWEENSIE

    { x: hexWidth + apothemInner, y: -0.5 * radiusInner }, // top-right hex2
    { x: hexWidth, y: -radiusInner }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-right hex1, top-left hex2 TWEENSIE

    { x: topX, y: -radiusInner }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get24HexSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 24-hex
     1 2
    17 ⬢ 3
     16 ⬢ 4
    15 ⬢ ⬢ 5  6
     14 ⬢ ⬢ ⬢  7
    13 12 11 10 9 8
    */
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: 0.5 * radius }, // bottom-right hex2, top hex3

    { x: 4 * apothem, y: radius }, // top-right hex3

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex3, top hex4

    { x: 5 * apothem, y: 2.5 * radius }, // top-right hex4

    { x: 5 * apothem, y: 3.5 * radius }, // bottom-right hex4, top hex5

    { x: 6 * apothem, y: 4 * radius }, // top-right hex5, top-left hex6

    { x: 7 * apothem, y: 3.5 * radius }, // top hex6
    { x: 8 * apothem, y: 4 * radius }, // top-right hex6

    { x: 8 * apothem, y: 5 * radius }, // bottom-right hex6, top hex7

    { x: 9 * apothem, y: 5.5 * radius }, // top-right hex7

    { x: 9 * apothem, y: 6.5 * radius }, // bottom-right hex7, top hex8

    { x: 10 * apothem, y: 7 * radius }, // top-right hex8
    // BEGIN STRAIGHT BOTTOM: 1,2,3...1,2,3... only X changes
    { x: 10 * apothem, y: 8 * radius }, // bottom-right hex8
    { x: 9 * apothem, y: 8.5 * radius }, // bottom hex8

    { x: 8 * apothem, y: 8 * radius }, // bottom-left hex8, bottom-right hex9

    { x: 7 * apothem, y: 8.5 * radius }, // bottom hex9

    { x: 6 * apothem, y: 8 * radius }, // bottom-left hex9, bottom-right hex10

    { x: 5 * apothem, y: 8.5 * radius }, // bottom hex10

    { x: 4 * apothem, y: 8 * radius }, // bottom-left hex10, bottom-right hex11

    { x: 3 * apothem, y: 8.5 * radius }, // bottom hex11

    { x: 2 * apothem, y: 8 * radius }, // bottom-left hex11, bottom-right hex12

    { x: apothem, y: 8.5 * radius }, // bottom hex12

    { x: 0, y: 8 * radius }, // bottom-left hex12, bottom-right hex13

    { x: -apothem, y: 8.5 * radius }, // bottom hex13
    { x: -2 * apothem, y: 8 * radius }, // bottom-left hex13
    { x: -2 * apothem, y: 7 * radius }, // top-left hex13

    { x: -apothem, y: 6.5 * radius }, // top hex13, bottom-left hex14

    { x: -apothem, y: 5.5 * radius }, // top-left hex14, bottom hex15

    { x: -2 * apothem, y: 5 * radius }, // bottom-left hex15
    { x: -2 * apothem, y: 4 * radius }, // top-left hex15

    { x: -apothem, y: 3.5 * radius }, // top hex15, bottom-left hex16

    { x: -apothem, y: 2.5 * radius }, // top-left hex16, bottom hex17

    { x: -2 * apothem, y: 2 * radius }, // bottom-left hex17
    { x: -2 * apothem, y: radius }, // top-left hex17

    { x: -apothem, y: 0.5 * radius }, // top hex17, bottom-left hex1

    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get24HexPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Outer hexagon
  const leftXOuter = -apothem
  const rightXOuter = apothem
  const topSideYOuter = -0.5 * radius
  const bottomSideYOuter = 0.5 * radius

  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  // const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  // const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 24-hex
     1 2
    17 ⬢ 3
     16 ⬢ 4
    15 ⬢ ⬢ 5  6
     14 ⬢ ⬢ ⬢  7
    13 12 11 10 9 8
    */
    { x: topX, y: topYInner }, // top hex1
    // { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: apothem, y: topSideYOuter + halfBorder }, // top-right hex1, top-left hex2 TWEENSIE

    // { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2
    // { x: hexWidth + apothemInner, y: topSideYInner + radiusInner }, // bottom-right hex2

    { x: hexWidth + apothemInner, y: topSideYInner + radiusInner + halfBorder }, // bottom-right hex2, top hex3 TWEENSIE

    // { x: 1.5 * hexWidth, y: 1.5 * radius - radiusInner }, // top hex3
    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex3
    // { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex3

    {
      x: 1.5 * hexWidth + apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner + halfBorder,
    }, // bottom-right hex3, top hex4 TWEENSIE

    // { x: 2 * hexWidth, y: 3 * radius - radiusInner }, // top hex4
    { x: 2 * hexWidth + apothemInner, y: 3 * radius - 0.5 * radiusInner }, // top-right hex4
    // { x: 2 * hexWidth + apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-right hex4

    {
      x: 2 * hexWidth + apothemInner,
      y: 3 * radius + 0.5 * radiusInner + halfBorder,
    }, // bottom-right hex4, top hex5 TWEENSIE

    // { x: 2.5 * hexWidth, y: 4.5 * radius - radiusInner }, // top hex5
    // { x: 2.5 * hexWidth + apothemInner, y: 4.5 * radius - 0.5 * radiusInner }, // top-right hex5

    {
      x: 2.5 * hexWidth + apothemInner + halfBorder,
      y: 4.5 * radius - 0.5 * radiusInner + halfBorder / 2,
    }, // top-right hex5, top-left hex6 TWEENSIE

    // { x: 3.5 * hexWidth - apothemInner, y: 4.5 * radius - 0.5 * radiusInner }, // top-left hex6
    { x: 3.5 * hexWidth, y: 4.5 * radius - radiusInner }, // top hex6
    { x: 3.5 * hexWidth + apothemInner, y: 4.5 * radius - 0.5 * radiusInner }, // top-right hex6
    // { x: 3.5 * hexWidth + apothemInner, y: 4.5 * radius + 0.5 * radiusInner }, // bottom-right hex6

    {
      x: 3.5 * hexWidth + apothemInner,
      y: 4.5 * radius + 0.5 * radiusInner + halfBorder,
    }, // bottom-right hex6, top hex7 TWEENSIE

    // { x: 4 * hexWidth, y: 6 * radius - radiusInner }, // top hex7
    { x: 4 * hexWidth + apothemInner, y: 6 * radius - 0.5 * radiusInner }, // top-right hex7
    // { x: 4 * hexWidth + apothemInner, y: 6 * radius + 0.5 * radiusInner }, // bottom-right hex7

    {
      x: 4 * hexWidth + apothemInner,
      y: 6 * radius + 0.5 * radiusInner + halfBorder,
    }, // bottom-right hex7, top hex8 TWEENSIE

    // { x: 4.5 * hexWidth, y: 7.5 * radius - radiusInner }, // top hex8
    { x: 4.5 * hexWidth + apothemInner, y: 7.5 * radius - 0.5 * radiusInner }, // top-right hex8
    // BEGIN STRAIGHT BOTTOM: 1,2,3...1,2,3... only X changes
    { x: 4.5 * hexWidth + apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-right hex8
    { x: 4.5 * hexWidth, y: 7.5 * radius + radiusInner }, // bottom hex8
    // { x: 4.5 * hexWidth - apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-left hex8

    {
      x: 4.5 * hexWidth - apothemInner - halfBorder,
      y: 7.5 * radius + 0.5 * radiusInner - halfBorder / 2,
    }, // bottom-left hex8, bottom-right hex9 TWEENSIE

    // { x: 3.5 * hexWidth + apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-right hex9
    { x: 3.5 * hexWidth, y: 7.5 * radius + radiusInner }, // bottom hex9
    // { x: 3.5 * hexWidth - apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-left hex9

    {
      x: 3.5 * hexWidth - apothemInner - halfBorder,
      y: 7.5 * radius + 0.5 * radiusInner - halfBorder / 2,
    }, // bottom-left hex9, bottom-right hex10 TWEENSIE

    // { x: 2.5 * hexWidth + apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-right hex10
    { x: 2.5 * hexWidth, y: 7.5 * radius + radiusInner }, // bottom hex10
    // { x: 2.5 * hexWidth - apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-left hex10

    {
      x: 2.5 * hexWidth - apothemInner - halfBorder,
      y: 7.5 * radius + 0.5 * radiusInner - halfBorder / 2,
    }, // bottom-left hex10, bottom-right hex11 TWEENSIE

    // { x: 1.5 * hexWidth + apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-right hex11
    { x: 1.5 * hexWidth, y: 7.5 * radius + radiusInner }, // bottom hex11
    // { x: 1.5 * hexWidth - apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-left hex11

    {
      x: 1.5 * hexWidth - apothemInner - halfBorder,
      y: 7.5 * radius + 0.5 * radiusInner - halfBorder / 2,
    }, // bottom-left hex11, bottom-right hex12 TWEENSIE

    // { x: rightXOuter + apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-right hex12
    { x: rightXOuter, y: 7.5 * radius + radiusInner }, // bottom hex12
    // { x: rightXOuter - apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-left hex12

    {
      x: rightXOuter - apothemInner - halfBorder,
      y: 7.5 * radius + 0.5 * radiusInner - halfBorder / 2,
    }, // bottom-left hex12, bottom-right hex13  TWEENSIE

    // { x: leftXOuter + apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-right hex13
    { x: leftXOuter, y: 7.5 * radius + radiusInner }, // bottom hex13
    { x: leftXOuter - apothemInner, y: 7.5 * radius + 0.5 * radiusInner }, // bottom-left hex13
    { x: leftXOuter - apothemInner, y: 7.5 * radius - 0.5 * radiusInner }, // top-left hex13
    // { x: leftXOuter, y: 7.5 * radius - radiusInner }, // top hex13

    { x: leftXInner, y: 7.5 * radius - radiusInner - halfBorder / 2 }, // top hex13, bottom-left hex14 TWEENSIE

    // { x: -apothemInner, y: 6 * radius + 0.5 * radiusInner }, // bottom-left hex14
    // { x: -apothemInner, y: 6 * radius - 0.5 * radiusInner }, // top-left hex14

    { x: -apothemInner, y: 6 * radius - 0.5 * radiusInner - halfBorder }, // top-left hex14, bottom hex15 TWEENSIE

    // { x: leftXOuter, y: 4.5 * radius + radiusInner }, // bottom hex15
    { x: leftXOuter - apothemInner, y: 4.5 * radius + 0.5 * radiusInner }, // bottom-left hex15
    { x: leftXOuter - apothemInner, y: 4.5 * radius - 0.5 * radiusInner }, // top-left hex15
    // { x: leftXOuter, y: 4.5 * radius - radiusInner }, // top hex15

    { x: -apothemInner, y: 3 * radius + 0.5 * radiusInner + halfBorder }, // top hex15, bottom-left hex16 TWEENSIE

    // { x: -apothemInner, y: 3 * radius + 0.5 * radiusInner }, // bottom-left hex16
    // { x: -apothemInner, y: 3 * radius - 0.5 * radiusInner }, // top-left hex16

    { x: -apothemInner, y: 3 * radius - 0.5 * radiusInner - halfBorder }, // top-left hex16, bottom hex17 TWEENSIE

    // { x: leftXOuter, y: 1.5 * radius + radiusInner }, // bottom hex17
    { x: leftXOuter - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex17
    { x: leftXOuter - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex17
    // { x: leftXOuter, y: 1.5 * radius - radiusInner }, // top hex17

    { x: -apothemInner, y: bottomSideYOuter + halfBorder / 2 }, // top hex17, bottom-left hex1 TWEENSIE

    // { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get24HexOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  // Inner hexagon
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 24-hex
     1 2
    17 ⬢ 3
     16 ⬢ 4
    15 ⬢ ⬢ 5  6
     14 ⬢ ⬢ ⬢  7
    13 12 11 10 9 8
    */
    // OUTER
    { x: 0, y: -radius }, // top hex1

    { x: apothem, y: -0.5 * radius }, // top-right hex1, top-left hex2 TWEENSIE

    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: 0.5 * radius }, // bottom-right hex2, top hex3 TWEENSIE

    { x: 4 * apothem, y: radius }, // top-right hex3

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex3, top hex4 TWEENSIE

    { x: 5 * apothem, y: 2.5 * radius }, // top-right hex4

    { x: 5 * apothem, y: 3.5 * radius }, // bottom-right hex4, top hex5 TWEENSIE

    { x: 6 * apothem, y: 4 * radius }, // top-right hex5, top-left hex6 TWEENSIE

    { x: 7 * apothem, y: 3.5 * radius }, // top hex6
    { x: 8 * apothem, y: 4 * radius }, // top-right hex6

    { x: 8 * apothem, y: 5 * radius }, // bottom-right hex6, top hex7 TWEENSIE

    { x: 9 * apothem, y: 5.5 * radius }, // top-right hex7

    { x: 9 * apothem, y: 6.5 * radius }, // bottom-right hex7, top hex8 TWEENSIE

    { x: 10 * apothem, y: 7 * radius }, // top-right hex8
    { x: 10 * apothem, y: 8 * radius }, // bottom-right hex8
    { x: 9 * apothem, y: 8.5 * radius }, // bottom hex8

    { x: 8 * apothem, y: 8 * radius }, // bottom-left hex8, bottom-right hex9 TWEENSIE

    { x: 7 * apothem, y: 8.5 * radius }, // bottom hex9

    { x: 6 * apothem, y: 8 * radius }, // bottom-left hex9, bottom-right hex10 TWEENSIE

    { x: 5 * apothem, y: 8.5 * radius }, // bottom hex10

    { x: 4 * apothem, y: 8 * radius }, // bottom-left hex10, bottom-right hex11 TWEENSIE

    { x: 3 * apothem, y: 8.5 * radius }, // bottom hex11

    { x: 2 * apothem, y: 8 * radius }, // bottom-left hex11, bottom-right hex12 TWEENSIE

    { x: apothem, y: 8.5 * radius }, // bottom hex12

    { x: 0, y: 8 * radius }, // bottom-left hex12, bottom-right hex13  TWEENSIE

    { x: -apothem, y: 8.5 * radius }, // bottom hex13
    { x: -2 * apothem, y: 8 * radius }, // bottom-left hex13
    { x: -2 * apothem, y: 7 * radius }, // top-left hex13

    { x: -apothem, y: 6.5 * radius }, // top hex13, bottom-left hex14 TWEENSIE

    { x: -apothem, y: 5.5 * radius }, // top-left hex14, bottom hex15 TWEENSIE

    { x: -2 * apothem, y: 5 * radius }, // bottom-left hex15
    { x: -2 * apothem, y: 4 * radius }, // top-left hex15

    { x: -apothem, y: 3.5 * radius }, // top hex15, bottom-left hex16 TWEENSIE

    { x: -apothem, y: 2.5 * radius }, // top-left hex16, bottom hex17 TWEENSIE

    { x: -2 * apothem, y: 2 * radius }, // bottom-left hex17
    { x: -2 * apothem, y: radius }, // top-left hex17

    { x: -apothem, y: 0.5 * radius }, // top hex17, bottom-left hex1 TWEENSIE

    { x: -apothem, y: -0.5 * radius }, // top-left hex1

    // MID
    { x: 0, y: -radius }, // top hex1

    // INNER
    { x: 0, y: -radius + borderWidth }, // top hex1
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1

    { x: -apothemInner, y: 0.5 * radius + borderWidth / 2 }, // bottom-left hex1, top hex17,  TWEENSIE

    { x: -apothem - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex17
    { x: -apothem - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex17

    { x: -apothemInner, y: 2.5 * radius - borderWidth / 2 }, // bottom hex17, top-left hex16 TWEENSIE

    { x: -apothemInner, y: 3 * radius + radiusInner / 2 + borderWidth }, // top hex15, bottom-left hex16 TWEENSIE

    { x: -apothem - apothemInner, y: 4.5 * radius - 0.5 * radiusInner }, // top-left hex15
    { x: -apothem - apothemInner, y: 4.5 * radius + 0.5 * radiusInner }, // bottom-left hex15

    { x: -apothemInner, y: 6 * radius - 0.5 * radiusInner - borderWidth }, // bottom hex15, top-left hex14 TWEENSIE

    { x: -apothemInner, y: 6 * radius + 0.5 * radiusInner + borderWidth }, // bottom-left hex14, top hex13 TWEENSIE

    { x: -apothem - apothemInner, y: 7.5 * radius - radiusInner / 2 }, // top-left hex13
    { x: -apothem - apothemInner, y: 7.5 * radius + radiusInner / 2 }, // bottom-left hex13
    { x: -apothem, y: 7.5 * radius + radiusInner }, // bottom hex13

    { x: 0, y: 8 * radius - borderWidth }, // bottom-right hex13, bottom-left hex12 TWEENSIE

    { x: apothem, y: 7.5 * radius + radiusInner }, // bottom hex12

    { x: 2 * apothem, y: 8 * radius - borderWidth }, // bottom-right hex12, bottom-left hex11 TWEENSIE

    { x: 3 * apothem, y: 7.5 * radius + radiusInner }, // bottom hex11

    { x: 4 * apothem, y: 8 * radius - borderWidth }, // bottom-right hex11, bottom-left hex10 TWEENSIE

    { x: 5 * apothem, y: 7.5 * radius + radiusInner }, // bottom hex10

    { x: 6 * apothem, y: 8 * radius - borderWidth }, // bottom-right hex10, bottom-left hex9 TWEENSIE

    { x: 7 * apothem, y: 7.5 * radius + radiusInner }, // bottom hex9

    { x: 8 * apothem, y: 8 * radius - borderWidth }, // bottom-right hex9, bottom-left hex8 TWEENSIE

    { x: 9 * apothem, y: 7.5 * radius + radiusInner }, // bottom hex8

    { x: 9 * apothem + apothemInner, y: 7.5 * radius + radiusInner / 2 }, // bottom-right hex8
    { x: 9 * apothem + apothemInner, y: 7.5 * radius - radiusInner / 2 }, // top-right hex8

    {
      x: 8 * apothem + apothemInner,
      y: 6 * radius + radiusInner / 2 + borderWidth,
    }, // top-left hex8, bottom-right hex7 TWEENSIE

    { x: 8 * apothem + apothemInner, y: 6 * radius - radiusInner / 2 }, // top-right hex7

    {
      x: 7 * apothem + apothemInner,
      y: 4.5 * radius + radiusInner / 2 + borderWidth,
    }, // top hex7, bottom-right hex6 TWEENSIE

    { x: 7 * apothem + apothemInner, y: 4.5 * radius - radiusInner / 2 }, // top-right hex6
    { x: 7 * apothem, y: 4.5 * radius - radiusInner }, // top hex6

    { x: 6 * apothem, y: 4 * radius + borderWidth }, // top-left hex6, top-right hex5 TWEENSIE

    {
      x: 4 * apothem + apothemInner,
      y: 3 * radius + radiusInner / 2 + borderWidth,
    }, // top hex5, bottom-right hex4 TWEENSIE

    { x: 4 * apothem + apothemInner, y: 3 * radius - radiusInner / 2 }, // top-right hex4

    {
      x: 3 * apothem + apothemInner,
      y: 1.5 * radius + radiusInner / 2 + borderWidth,
    }, // top hex4, bottom-right hex3 TWEENSIE

    { x: 3 * apothem + apothemInner, y: 1.5 * radius - radiusInner / 2 }, // top-right hex3

    { x: 2 * apothem + apothemInner, y: radiusInner / 2 + borderWidth }, // top hex3, bottom-right hex2 TWEENSIE

    { x: 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex2
    { x: 2 * apothem, y: -radiusInner }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-right hex1, top-left hex2 TWEENSIE
    // END
    { x: 0, y: -radius + borderWidth }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get7HexWallWalkSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢
     ⬢ ⬢ ⬢
    1 2 3 4
   7 6 5 4
    */
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1

    { x: apothem, y: -0.5 * radius }, // top-left hex2
    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: -0.5 * radius }, // top-left hex3
    { x: 4 * apothem, y: -radius }, //  top hex3
    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3

    { x: 5 * apothem, y: -0.5 * radius }, // top-left hex4
    { x: 6 * apothem, y: -radius }, //  top hex4
    { x: 7 * apothem, y: -0.5 * radius }, // top-right hex4
    { x: 7 * apothem, y: 0.5 * radius }, // bottom-right hex4
    { x: 6 * apothem, y: radius }, // bottom hex4

    { x: 6 * apothem, y: radius }, // top-right hex5
    { x: 6 * apothem, y: 2 * radius }, // bottom-right hex5
    { x: 5 * apothem, y: 1.5 * radius + radius }, // bottom hex5
    { x: 4 * apothem, y: 2 * radius }, // bottom-left hex5

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex6
    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex6
    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex6

    { x: 2 * apothem, y: 2 * radius }, // bottom-right hex7
    { x: apothem, y: 1.5 * radius + radius }, // bottom hex7
    { x: 0, y: 2 * radius }, // bottom-left hex7
    { x: 0, y: radius }, // top-left hex7

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get7HexWallWalkPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢
     ⬢ ⬢ ⬢
    1 2 3 4
   7 6 5 4
    */
    { x: topX, y: topYInner }, // top hex1
    { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2

    { x: 2 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex3
    { x: 2 * hexWidth, y: topYInner }, //  top hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex3

    { x: 3 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex4
    { x: 3 * hexWidth, y: topYInner }, //  top hex4
    { x: 3 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex4
    { x: 3 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex4
    { x: 3 * hexWidth, y: bottomYInner }, // bottom hex4

    { x: 2.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex5
    { x: 2.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex5
    { x: 2.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex5
    { x: 2.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex5

    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex6
    { x: 1.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex6
    { x: 1.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex6

    { x: 0.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex7
    { x: 0.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex7
    { x: 0.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex7
    { x: 0.5 * hexWidth - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex7

    { x: topX, y: bottomYInner }, // bottom hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get7HexWallWalkOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢
     ⬢ ⬢ ⬢
    1 2 3 4
   7 6 5 4
    */
    // OUTER
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1

    { x: apothem, y: -0.5 * radius }, // top-left hex2
    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: -0.5 * radius }, // top-left hex3
    { x: 4 * apothem, y: -radius }, //  top hex3
    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3

    { x: 5 * apothem, y: -0.5 * radius }, // top-left hex4
    { x: 6 * apothem, y: -radius }, //  top hex4
    { x: 7 * apothem, y: -0.5 * radius }, // top-right hex4
    { x: 7 * apothem, y: 0.5 * radius }, // bottom-right hex4
    { x: 6 * apothem, y: radius }, // bottom hex4

    { x: 6 * apothem, y: radius }, // top-right hex5
    { x: 6 * apothem, y: 2 * radius }, // bottom-right hex5
    { x: 5 * apothem, y: 1.5 * radius + radius }, // bottom hex5
    { x: 4 * apothem, y: 2 * radius }, // bottom-left hex5

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex6
    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex6
    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex6

    { x: 2 * apothem, y: 2 * radius }, // bottom-right hex7
    { x: apothem, y: 1.5 * radius + radius }, // bottom hex7
    { x: 0, y: 2 * radius }, // bottom-left hex7
    { x: 0, y: radius }, // top-left hex7

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    // MID
    { x: 0, y: -radius }, // top hex1
    { x: 0, y: -radiusInner }, // top hex1

    //INNER
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1
    { x: -apothemInner, y: 0.5 * radiusInner }, // bottom-left hex1
    // { x: topX, y: bottomYInner }, // bottom hex1

    {
      x: 0.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - borderWidth,
    }, // top-left hex7

    {
      x: 0.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-left hex7
    { x: 0.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex7

    { x: 2 * apothem, y: 2 * radius - borderWidth }, // bottom-right hex7

    {
      x: 1.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-left hex6
    { x: 1.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex6

    { x: 4 * apothem, y: 2 * radius - borderWidth }, // bottom-right hex6

    {
      x: 2.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-left hex5
    { x: 2.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex5
    {
      x: 2.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-right hex5
    {
      x: 2.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - borderWidth,
    }, // top-right hex5

    { x: 3 * 2 * apothem, y: radiusInner }, // bottom hex4
    { x: 3 * 2 * apothem + apothemInner, y: 0.5 * radiusInner }, // bottom-right hex4
    { x: 3 * 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex4
    { x: 3 * 2 * apothem, y: -radiusInner }, //  top hex4
    { x: 5 * apothem, y: -0.5 * radius + borderWidth }, // top-left hex4

    { x: 2 * 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex3
    { x: 2 * 2 * apothem, y: -radiusInner }, //  top hex3
    { x: 3 * apothem, y: -0.5 * radius + borderWidth }, // top-left hex3

    { x: 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex2
    { x: 2 * apothem, y: -radiusInner }, //  top hex2
    { x: apothem, y: -0.5 * radius + borderWidth }, // top-left hex2

    { x: apothemInner, y: -0.5 * radiusInner }, // top-right hex1
    //END
    { x: 0, y: -radiusInner }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D): border drawn as a separate outline element, so no borderWidth param.
export function get9HexWallWalkSvgPolygonPointsAt00(radius: number) {
  const apothem = (Math.sqrt(3) * radius) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢ ⬢
     ⬢ ⬢ ⬢ ⬢
    1 2 3 4 5
     9 8 7 6
    */
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1

    { x: apothem, y: -0.5 * radius }, // top-left hex2
    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: -0.5 * radius }, // top-left hex3
    { x: 4 * apothem, y: -radius }, //  top hex3
    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3

    { x: 5 * apothem, y: -0.5 * radius }, // top-left hex4
    { x: 6 * apothem, y: -radius }, //  top hex4
    { x: 7 * apothem, y: -0.5 * radius }, // top-right hex4

    { x: 7 * apothem, y: -0.5 * radius }, // top-left hex5
    { x: 4 * 2 * apothem, y: -radius }, //  top hex5
    { x: 9 * apothem, y: -0.5 * radius }, // top-right hex5
    { x: 9 * apothem, y: 0.5 * radius }, // bottom-right hex5
    { x: 8 * apothem, y: radius }, // bottom hex5

    { x: 8 * apothem, y: radius }, // top-right hex6
    { x: 8 * apothem, y: 2 * radius }, // bottom-right hex6
    { x: 7 * apothem, y: 2.5 * radius }, // bottom hex6
    { x: 6 * apothem, y: 2 * radius }, // bottom-left hex6

    { x: 6 * apothem, y: 2 * radius }, // bottom-right hex7
    { x: 5 * apothem, y: 2.5 * radius }, // bottom hex7
    { x: 4 * apothem, y: 2 * radius }, // bottom-left hex7

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex8
    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex8
    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex8

    { x: 2 * apothem, y: 2 * radius }, // bottom-right hex9
    { x: apothem, y: 2.5 * radius }, // bottom hex9
    { x: 0, y: 2 * radius }, // bottom-left hex9
    { x: 0, y: radius }, // top-left hex9

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// PDF: border baked into the corners via borderWidth (inner hexagon inset).
export function get9HexWallWalkPdfPolygonPointsAt00(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const halfBorder = borderWidth / 2
  const hexWidth = 2 * apothem
  const topX = 0
  // Inner hexagon
  const radiusInner = radius - halfBorder
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2
  const rightXInner = apothemInner
  const leftXInner = -apothemInner
  const topYInner = -radiusInner
  const bottomYInner = radiusInner
  const bottomSideYInner = 0.5 * radiusInner
  const topSideYInner = -0.5 * radiusInner

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢ ⬢
     ⬢ ⬢ ⬢ ⬢
    1 2 3 4 5
     9 8 7 6
    */
    { x: topX, y: topYInner }, // top hex1
    { x: rightXInner, y: topSideYInner }, // top-right hex1

    { x: hexWidth - apothemInner, y: topSideYInner }, // top-left hex2
    { x: hexWidth, y: topYInner }, //  top hex2
    { x: hexWidth + apothemInner, y: topSideYInner }, // top-right hex2

    { x: 2 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex3
    { x: 2 * hexWidth, y: topYInner }, //  top hex3
    { x: 2 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex3

    { x: 3 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex4
    { x: 3 * hexWidth, y: topYInner }, //  top hex4
    { x: 3 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex4

    { x: 4 * hexWidth - apothemInner, y: topSideYInner }, // top-left hex5
    { x: 4 * hexWidth, y: topYInner }, //  top hex5
    { x: 4 * hexWidth + apothemInner, y: topSideYInner }, // top-right hex5
    { x: 4 * hexWidth + apothemInner, y: bottomSideYInner }, // bottom-right hex5
    { x: 4 * hexWidth, y: bottomYInner }, // bottom hex5

    { x: 3.5 * hexWidth + apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-right hex6
    { x: 3.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex6
    { x: 3.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex6
    { x: 3.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex6

    { x: 2.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex7
    { x: 2.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex7
    { x: 2.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex7

    { x: 1.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex8
    { x: 1.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex8
    { x: 1.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex8

    { x: 0.5 * hexWidth + apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-right hex9
    { x: 0.5 * hexWidth, y: 1.5 * radius + radiusInner }, // bottom hex9
    { x: 0.5 * hexWidth - apothemInner, y: 1.5 * radius + 0.5 * radiusInner }, // bottom-left hex9
    { x: 0.5 * hexWidth - apothemInner, y: 1.5 * radius - 0.5 * radiusInner }, // top-left hex9

    { x: topX, y: bottomYInner }, // bottom hex1
    { x: leftXInner, y: bottomSideYInner }, // bottom-left hex1
    { x: leftXInner, y: topSideYInner }, // top-left hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
// SVG (2D) only.
export function get9HexWallWalkOutlineSvgPolygonPoints(
  radius: number,
  borderWidth: number,
) {
  const apothem = (Math.sqrt(3) * radius) / 2
  const radiusInner = radius - borderWidth
  const apothemInner = (Math.sqrt(3) * radiusInner) / 2

  const corners: Point[] = [
    /* 
    ⬢ ⬢ ⬢ ⬢ ⬢
     ⬢ ⬢ ⬢ ⬢
    1 2 3 4 5
     9 8 7 6
    */
    // OUTER
    { x: 0, y: -radius }, // top hex1
    { x: apothem, y: -0.5 * radius }, // top-right hex1

    { x: apothem, y: -0.5 * radius }, // top-left hex2
    { x: 2 * apothem, y: -radius }, //  top hex2
    { x: 3 * apothem, y: -0.5 * radius }, // top-right hex2

    { x: 3 * apothem, y: -0.5 * radius }, // top-left hex3
    { x: 4 * apothem, y: -radius }, //  top hex3
    { x: 5 * apothem, y: -0.5 * radius }, // top-right hex3

    { x: 5 * apothem, y: -0.5 * radius }, // top-left hex4
    { x: 6 * apothem, y: -radius }, //  top hex4
    { x: 7 * apothem, y: -0.5 * radius }, // top-right hex4

    { x: 7 * apothem, y: -0.5 * radius }, // top-left hex5
    { x: 4 * 2 * apothem, y: -radius }, //  top hex5
    { x: 9 * apothem, y: -0.5 * radius }, // top-right hex5
    { x: 9 * apothem, y: 0.5 * radius }, // bottom-right hex5
    { x: 8 * apothem, y: radius }, // bottom hex5

    { x: 8 * apothem, y: radius }, // top-right hex6
    { x: 8 * apothem, y: 2 * radius }, // bottom-right hex6
    { x: 7 * apothem, y: 2.5 * radius }, // bottom hex6
    { x: 6 * apothem, y: 2 * radius }, // bottom-left hex6

    { x: 6 * apothem, y: 2 * radius }, // bottom-right hex7
    { x: 5 * apothem, y: 2.5 * radius }, // bottom hex7
    { x: 4 * apothem, y: 2 * radius }, // bottom-left hex7

    { x: 4 * apothem, y: 2 * radius }, // bottom-right hex8
    { x: 3 * apothem, y: 2.5 * radius }, // bottom hex8
    { x: 2 * apothem, y: 2 * radius }, // bottom-left hex8

    { x: 2 * apothem, y: 2 * radius }, // bottom-right hex9
    { x: apothem, y: 2.5 * radius }, // bottom hex9
    { x: 0, y: 2 * radius }, // bottom-left hex9
    { x: 0, y: radius }, // top-left hex9

    { x: 0, y: radius }, // bottom hex1
    { x: -apothem, y: 0.5 * radius }, // bottom-left hex1
    { x: -apothem, y: -0.5 * radius }, // top-left hex1
    //MID
    { x: 0, y: -radius }, // top hex1
    { x: 0, y: -radiusInner }, // top hex1
    // INNER
    { x: -apothemInner, y: -0.5 * radiusInner }, // top-left hex1
    { x: -apothemInner, y: 0.5 * radiusInner }, // bottom-left hex1

    {
      x: 0.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - borderWidth,
    }, // top-left hex9
    {
      x: 0.5 * 2 * apothem - apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-left hex9
    { x: 0.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex9

    { x: 2 * apothem, y: 2 * radius - borderWidth }, // bottom-right hex9

    { x: 1.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex8

    { x: 4 * apothem, y: 2 * radius - borderWidth }, // bottom-right hex8

    { x: 2.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex7

    { x: 6 * apothem, y: 2 * radius - borderWidth }, // bottom-right hex7

    { x: 3.5 * 2 * apothem, y: 1.5 * radius + radiusInner }, // bottom hex6
    {
      x: 3.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius + 0.5 * radiusInner,
    }, // bottom-right hex6

    {
      x: 3.5 * 2 * apothem + apothemInner,
      y: 1.5 * radius - 0.5 * radiusInner - borderWidth,
    }, // top-right hex6

    { x: 4 * 2 * apothem + apothemInner, y: 0.5 * radiusInner }, // bottom-right hex5
    { x: 4 * 2 * apothem + apothemInner, y: -0.5 * radiusInner }, // top-right hex5
    { x: 4 * 2 * apothem, y: -radiusInner }, //  top hex5

    { x: 7 * apothem, y: -0.5 * radius + borderWidth }, // top-left hex5

    { x: 3 * 2 * apothem, y: -radiusInner }, //  top hex4
    { x: 5 * apothem, y: -0.5 * radius + borderWidth }, // top-left hex4

    { x: 2 * 2 * apothem, y: -radiusInner }, //  top hex3

    { x: 3 * apothem, y: -0.5 * radius + borderWidth }, // top-left hex3

    { x: 2 * apothem, y: -radiusInner }, //  top hex2

    { x: apothem, y: -0.5 * radius + borderWidth }, // top-left hex2

    // END
    { x: 0, y: -radiusInner }, // top hex1
  ]
  const points = corners.map((point) => `${point.x},${point.y}`).join(' ')
  return { points, corners }
}
