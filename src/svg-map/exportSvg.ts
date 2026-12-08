import {
  LEVEL_LOGO_ASPECT_RATIO,
  LEVEL_LOGO_LABEL_BASELINE_Y,
  LEVEL_LOGO_LABEL_FONT_SIZE,
  LEVEL_LOGO_LABEL_X,
  LEVEL_LOGO_LABEL_STROKE_WIDTH,
  LEVEL_LOGO_NUMBER_BASELINE_Y,
  LEVEL_LOGO_NUMBER_FONT_SIZE,
  LEVEL_LOGO_NUMBER_STROKE_WIDTH,
  LEVEL_LOGO_TEXT_BLOCK_HEIGHT,
  LEVEL_LOGO_TEXT_FILL,
  LEVEL_LOGO_TEXT_STROKE,
  LEVEL_LOGO_WIDTH,
  formatLevelNumber,
  getLevelNumberDigits,
} from '../pdf-svg-shared/levelLogoLayout'
import { levelLogoShapes } from '../pdf-svg-shared/levelLogoShapes'
import { LEVEL_LOGO_LABEL_PATH } from '../pdf-svg-shared/levelLogoTextPaths'

const SVG_NS = 'http://www.w3.org/2000/svg'
const INTER_FONT_FILE_PATH = '/fonts/Inter_18pt-Bold.ttf'
// Proxima Nova Condensed Black's typographic family name, its PostScript name
// (what Illustrator matches) and its legacy family name, then fallbacks.
const LEVEL_LOGO_LIVE_TEXT_FONT_FAMILY = [
  "'Proxima Nova Condensed'",
  "'ProximaNovaCond-Black'",
  "'Proxima Nova Cn Bl'",
  "'Proxima Nova'",
  "'Sofia Sans Condensed'",
  'sans-serif',
].join(', ')
/** Level logo occupies this fraction of the exported map's width. */
const LEVEL_LOGO_WIDTH_RATIO = 0.2

export type OpenTypePath = {
  toPathData: (decimalPlaces: number) => string
  getBoundingBox?: () => { x1: number; x2: number }
}

export type OpenTypeFont = {
  getAdvanceWidth: (
    text: string,
    fontSize: number,
    options?: { kerning?: boolean },
  ) => number
  getPath: (
    text: string,
    x: number,
    y: number,
    fontSize: number,
    options?: { kerning?: boolean },
  ) => OpenTypePath
}

type TextPathRun = {
  text: string
  fontSizePx: number
  y: number
  x?: number
  textAnchor?: string
}

export const getTextPathOriginX = (
  font: OpenTypeFont,
  text: string,
  fontSize: number,
  textAnchor: string,
  anchorX: number,
) => {
  const bounds = font
    .getPath(text, 0, 0, fontSize, { kerning: true })
    .getBoundingBox?.()
  if (!bounds) {
    const advanceWidth = font.getAdvanceWidth(text, fontSize, {
      kerning: true,
    })
    return textAnchor === 'middle'
      ? anchorX - advanceWidth / 2
      : textAnchor === 'end'
        ? anchorX - advanceWidth
        : anchorX
  }
  if (textAnchor === 'middle') {
    return anchorX - (bounds.x1 + bounds.x2) / 2
  }
  if (textAnchor === 'end') {
    return anchorX - bounds.x2
  }
  return anchorX - bounds.x1
}

let interFontPromise: Promise<OpenTypeFont | null> | null = null

type ClipperPoint = { X: number; Y: number }
type ClipperPath = ClipperPoint[]

type ClipperLibModule = {
  ClipperOffset: new () => {
    AddPaths: (paths: ClipperPath[], joinType: number, endType: number) => void
    Execute: (solution: ClipperPath[], delta: number) => void
  }
  JoinType: { jtRound: number }
  EndType: { etClosedPolygon: number; etOpenRound: number }
}

let clipperLibPromise: Promise<ClipperLibModule | null> | null = null

/** Coordinates are scaled up before handing them to clipper-lib, which requires integers. */
const CLIPPER_SCALE = 1000

async function getClipperLib(): Promise<ClipperLibModule | null> {
  if (!clipperLibPromise) {
    clipperLibPromise = (async () => {
      try {
        const clipperModule = (await import('clipper-lib')) as {
          default?: ClipperLibModule
        } & ClipperLibModule
        return clipperModule.default ?? clipperModule
      } catch (err) {
        console.warn('Could not load clipper-lib for level logo outline.', err)
        return null
      }
    })()
  }
  return clipperLibPromise
}

/** Flattens SVG path commands into point rings, sampling curves into line segments. */
export function pathDataToRings(d: string): Array<Array<[number, number]>> {
  const tokens =
    d.match(/[a-zA-Z]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
  const rings: Array<Array<[number, number]>> = []
  let current: Array<[number, number]> = []
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  let i = 0
  let command: string | null = null
  let previousCommand = ''
  let lastCubicControl: [number, number] | null = null
  let lastQuadraticControl: [number, number] | null = null
  const CURVE_STEPS = 8
  const readNums = (count: number) => {
    const values = tokens.slice(i, i + count)
    if (
      values.length !== count ||
      values.some((value) => /^[a-zA-Z]$/.test(value))
    ) {
      return null
    }
    i += count
    return values.map(Number)
  }
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      command = tokens[i]
      i += 1
      const upperCommand = command.toUpperCase()
      if (upperCommand === 'Z') {
        if (current.length) rings.push(current)
        current = []
        cx = startX
        cy = startY
        previousCommand = upperCommand
        lastCubicControl = null
        lastQuadraticControl = null
        command = null
        continue
      }
      if (upperCommand === 'A') {
        // Arc commands are not used by the paths currently exported.
        break
      }
    }
    if (!command) break

    const relative: boolean = command === command.toLowerCase()
    const upperCommand = command.toUpperCase()
    const values = readNums(
      upperCommand === 'H' || upperCommand === 'V'
        ? 1
        : upperCommand === 'M' || upperCommand === 'L' || upperCommand === 'T'
          ? 2
          : upperCommand === 'S' || upperCommand === 'Q'
            ? 4
            : upperCommand === 'C'
              ? 6
              : 0,
    )
    if (!values?.length) break

    if (upperCommand !== 'M' && !current.length) current.push([cx, cy])
    const baseX = cx
    const baseY = cy
    const coordinate = (x: number, y: number): [number, number] =>
      relative ? [baseX + x, baseY + y] : [x, y]
    if (upperCommand === 'M') {
      if (current.length) rings.push(current)
      ;[cx, cy] = coordinate(values[0], values[1])
      startX = cx
      startY = cy
      current = [[cx, cy]]
      command = relative ? 'l' : 'L'
      previousCommand = 'M'
      lastCubicControl = null
      lastQuadraticControl = null
    } else if (upperCommand === 'L') {
      ;[cx, cy] = coordinate(values[0], values[1])
      current.push([cx, cy])
      previousCommand = upperCommand
      lastCubicControl = null
      lastQuadraticControl = null
    } else if (upperCommand === 'H') {
      cx = relative ? baseX + values[0] : values[0]
      current.push([cx, cy])
      previousCommand = upperCommand
      lastCubicControl = null
      lastQuadraticControl = null
    } else if (upperCommand === 'V') {
      cy = relative ? baseY + values[0] : values[0]
      current.push([cx, cy])
      previousCommand = upperCommand
      lastCubicControl = null
      lastQuadraticControl = null
    } else if (upperCommand === 'C') {
      const [x1, y1] = coordinate(values[0], values[1])
      const [x2, y2] = coordinate(values[2], values[3])
      const [x, y] = coordinate(values[4], values[5])
      for (let s = 1; s <= CURVE_STEPS; s += 1) {
        const t = s / CURVE_STEPS
        const mt = 1 - t
        const px =
          mt * mt * mt * cx +
          3 * mt * mt * t * x1 +
          3 * mt * t * t * x2 +
          t * t * t * x
        const py =
          mt * mt * mt * cy +
          3 * mt * mt * t * y1 +
          3 * mt * t * t * y2 +
          t * t * t * y
        current.push([px, py])
      }
      lastCubicControl = [x2, y2]
      cx = x
      cy = y
      previousCommand = upperCommand
      lastQuadraticControl = null
    } else if (upperCommand === 'S') {
      const reflectedControl: [number, number] =
        previousCommand === 'C' || previousCommand === 'S'
          ? [
              2 * cx - (lastCubicControl?.[0] ?? cx),
              2 * cy - (lastCubicControl?.[1] ?? cy),
            ]
          : [cx, cy]
      const [x1, y1] = reflectedControl
      const [x2, y2] = coordinate(values[0], values[1])
      const [x, y] = coordinate(values[2], values[3])
      for (let s = 1; s <= CURVE_STEPS; s += 1) {
        const t = s / CURVE_STEPS
        const mt = 1 - t
        const px =
          mt * mt * mt * cx +
          3 * mt * mt * t * x1 +
          3 * mt * t * t * x2 +
          t * t * t * x
        const py =
          mt * mt * mt * cy +
          3 * mt * mt * t * y1 +
          3 * mt * t * t * y2 +
          t * t * t * y
        current.push([px, py])
      }
      lastCubicControl = [x2, y2]
      cx = x
      cy = y
      previousCommand = upperCommand
      lastQuadraticControl = null
    } else if (upperCommand === 'Q') {
      const [x1, y1] = coordinate(values[0], values[1])
      const [x, y] = coordinate(values[2], values[3])
      for (let s = 1; s <= CURVE_STEPS; s += 1) {
        const t = s / CURVE_STEPS
        const mt = 1 - t
        const px = mt * mt * cx + 2 * mt * t * x1 + t * t * x
        const py = mt * mt * cy + 2 * mt * t * y1 + t * t * y
        current.push([px, py])
      }
      lastQuadraticControl = [x1, y1]
      cx = x
      cy = y
      previousCommand = upperCommand
      lastCubicControl = null
    } else if (upperCommand === 'T') {
      const reflectedControl: [number, number] =
        previousCommand === 'Q' || previousCommand === 'T'
          ? [
              2 * cx - (lastQuadraticControl?.[0] ?? cx),
              2 * cy - (lastQuadraticControl?.[1] ?? cy),
            ]
          : [cx, cy]
      const [x1, y1] = reflectedControl
      const [x, y] = coordinate(values[0], values[1])
      for (let s = 1; s <= CURVE_STEPS; s += 1) {
        const t = s / CURVE_STEPS
        const mt = 1 - t
        const px = mt * mt * cx + 2 * mt * t * x1 + t * t * x
        const py = mt * mt * cy + 2 * mt * t * y1 + t * t * y
        current.push([px, py])
      }
      lastQuadraticControl = [x1, y1]
      cx = x
      cy = y
      previousCommand = upperCommand
      lastCubicControl = null
    }
  }
  if (current.length) rings.push(current)
  return rings
}

const outlinePathDataCache = new Map<string, string>()

/**
 * Computes a real filled vector outline (via polygon offsetting) instead of an SVG
 * stroke, since stroke-width doesn't scale correctly when the exported SVG is
 * opened and resized in Adobe Illustrator.
 */
async function getOutlinePathData(
  pathData: string,
  radius: number,
  isOpen = false,
): Promise<string | null> {
  const rings = pathDataToRings(pathData)
  if (!rings.length) return null
  const minX = Math.min(...rings.flatMap((ring) => ring.map(([x]) => x)))
  const minY = Math.min(...rings.flatMap((ring) => ring.map(([, y]) => y)))
  const normalizedRings = rings.map((ring) =>
    ring.map(([x, y]) => [x - minX, y - minY] as [number, number]),
  )
  const normalizedPathData = normalizedRings
    .map(
      (ring) =>
        `M${ring.map(([x, y]) => `${x} ${y}`).join('L')}${isOpen ? '' : 'Z'}`,
    )
    .join('')
  const cacheKey = `${normalizedPathData}|${radius}|${isOpen}`
  const translateToOriginal = (outline: string) =>
    outline.replace(
      /(-?\d*\.?\d+(?:e[-+]?\d+)?)\s+(-?\d*\.?\d+(?:e[-+]?\d+)?)/gi,
      (_match, x: string, y: string) =>
        `${Number(x) + minX} ${Number(y) + minY}`,
    )
  const cached = outlinePathDataCache.get(cacheKey)
  if (cached !== undefined) return translateToOriginal(cached)

  const ClipperLib = await getClipperLib()
  if (!ClipperLib) return null

  const clipperPaths: ClipperPath[] = normalizedRings.map((ring) =>
    ring.map(([x, y]) => ({
      X: Math.round(x * CLIPPER_SCALE),
      Y: Math.round(y * CLIPPER_SCALE),
    })),
  )

  const offset = new ClipperLib.ClipperOffset()
  offset.AddPaths(
    clipperPaths,
    ClipperLib.JoinType.jtRound,
    isOpen
      ? ClipperLib.EndType.etOpenRound
      : ClipperLib.EndType.etClosedPolygon,
  )
  const solution: ClipperPath[] = []
  offset.Execute(solution, radius * CLIPPER_SCALE)

  const outlinePathData = solution
    .map((ring) => {
      if (!ring.length) return ''
      const points = ring.map(
        (p) => `${p.X / CLIPPER_SCALE} ${p.Y / CLIPPER_SCALE}`,
      )
      return `M${points.join('L')}Z`
    })
    .join('')

  outlinePathDataCache.set(cacheKey, outlinePathData)
  return translateToOriginal(outlinePathData)
}

function getStrokedElementPath(element: Element): {
  pathData: string
  isOpen: boolean
} | null {
  const tag = element.tagName.toLowerCase()
  if (tag === 'path') {
    const pathData = element.getAttribute('d')
    return pathData ? { pathData, isOpen: !/[zZ]\s*$/.test(pathData) } : null
  }
  if (tag === 'polygon' || tag === 'polyline') {
    const points =
      element
        .getAttribute('points')
        ?.trim()
        .match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)
        ?.map(Number) ?? []
    if (points.length < 4 || points.length % 2 !== 0) return null
    const pathData = points
      .reduce<string[]>((result, value, index) => {
        if (index % 2 === 0) result.push(`${value}`)
        else result[result.length - 1] += ` ${value}`
        return result
      }, [])
      .join('L')
    return {
      pathData: `M${pathData}${tag === 'polygon' ? 'Z' : ''}`,
      isOpen: tag === 'polyline',
    }
  }
  if (tag === 'line') {
    return {
      pathData: `M${element.getAttribute('x1') ?? 0} ${element.getAttribute('y1') ?? 0}L${element.getAttribute('x2') ?? 0} ${element.getAttribute('y2') ?? 0}`,
      isOpen: true,
    }
  }
  if (tag === 'rect') {
    const x = parseFirstNumericValue(element.getAttribute('x'), 0)
    const y = parseFirstNumericValue(element.getAttribute('y'), 0)
    const width = parseFirstNumericValue(element.getAttribute('width'), 0)
    const height = parseFirstNumericValue(element.getAttribute('height'), 0)
    if (!width || !height) return null
    return {
      pathData: `M${x} ${y}L${x + width} ${y}L${x + width} ${y + height}L${x} ${y + height}Z`,
      isOpen: false,
    }
  }
  if (tag === 'circle' || tag === 'ellipse') {
    const cx = parseFirstNumericValue(element.getAttribute('cx'), 0)
    const cy = parseFirstNumericValue(element.getAttribute('cy'), 0)
    const rx = parseFirstNumericValue(
      element.getAttribute(tag === 'circle' ? 'r' : 'rx'),
      0,
    )
    const ry =
      tag === 'circle'
        ? rx
        : parseFirstNumericValue(element.getAttribute('ry'), 0)
    if (!rx || !ry) return null
    const points = Array.from({ length: 32 }, (_, index) => {
      const angle = (index / 32) * Math.PI * 2
      return `${cx + Math.cos(angle) * rx} ${cy + Math.sin(angle) * ry}`
    })
    return { pathData: `M${points.join('L')}Z`, isOpen: false }
  }
  return null
}

async function replaceStrokesWithPaths(
  sourceSvg: SVGSVGElement,
  clonedSvg: SVGSVGElement,
) {
  const sourceNodes = Array.from(sourceSvg.querySelectorAll('*'))
  const clonedNodes = Array.from(clonedSvg.querySelectorAll('*'))
  for (
    let i = 0;
    i < Math.min(sourceNodes.length, clonedNodes.length);
    i += 1
  ) {
    const sourceNode = sourceNodes[i]
    const clonedNode = clonedNodes[i]
    const stroke = sourceNode.getAttribute('stroke')
    if (stroke && stroke !== 'none') {
      const strokeWidth = parseFirstNumericValue(
        sourceNode.getAttribute('stroke-width'),
        1,
      )
      const shape = getStrokedElementPath(sourceNode)
      const outerPathData =
        shape && strokeWidth > 0
          ? await getOutlinePathData(
              shape.pathData,
              strokeWidth / 2,
              shape.isOpen,
            )
          : null
      const innerPathData =
        shape && !shape.isOpen && strokeWidth > 0
          ? await getOutlinePathData(shape.pathData, -strokeWidth / 2)
          : null
      if (outerPathData) {
        const pathNode = document.createElementNS(SVG_NS, 'path')
        pathNode.setAttribute('d', `${outerPathData}${innerPathData ?? ''}`)
        pathNode.setAttribute('fill', stroke)
        if (innerPathData) pathNode.setAttribute('fill-rule', 'evenodd')
        const opacity =
          sourceNode.getAttribute('stroke-opacity') ??
          sourceNode.getAttribute('opacity')
        if (opacity && opacity !== '1')
          pathNode.setAttribute('opacity', opacity)
        const transform = clonedNode.getAttribute('transform')
        if (transform) pathNode.setAttribute('transform', transform)
        clonedNode.parentNode?.insertBefore(pathNode, clonedNode.nextSibling)
      }
    }
    for (const attribute of Array.from(clonedNode.attributes)) {
      if (attribute.name.toLowerCase().startsWith('stroke')) {
        clonedNode.removeAttribute(attribute.name)
      }
    }
  }
}

function parseFirstNumericValue(value: string | null, fallback: number) {
  if (!value) return fallback
  const [firstToken] = value.trim().split(/[\s,]+/)
  const parsed = Number.parseFloat(firstToken)
  return Number.isFinite(parsed) ? parsed : fallback
}

function parseDyToPx(dyValue: string | null, fontSizePx: number) {
  if (!dyValue) return 0
  const [firstToken] = dyValue.trim().split(/[\s,]+/)
  if (firstToken.endsWith('em')) {
    return parseFirstNumericValue(firstToken, 0) * fontSizePx
  }
  return parseFirstNumericValue(firstToken, 0)
}

export async function getInterFont() {
  if (!interFontPromise) {
    interFontPromise = (async () => {
      try {
        const opentypeModule = (await import('opentype.js')) as {
          parse?: (fontData: ArrayBuffer) => OpenTypeFont
          default?: {
            parse?: (fontData: ArrayBuffer) => OpenTypeFont
          }
        }
        const parse = opentypeModule.parse ?? opentypeModule.default?.parse
        if (!parse) {
          throw new Error('Could not resolve opentype.js parse function')
        }

        const res = await fetch(INTER_FONT_FILE_PATH)
        if (!res.ok) {
          throw new Error(`Failed to fetch font: ${res.status}`)
        }
        const arrayBuffer = await res.arrayBuffer()
        return parse(arrayBuffer)
      } catch (err) {
        console.warn('Could not convert SVG text to paths.', err)
        return null
      }
    })()
  }

  return interFontPromise
}

async function replaceTextNodesWithPaths(
  sourceSvg: SVGSVGElement,
  clonedSvg: SVGSVGElement,
) {
  const interFont = await getInterFont()
  if (!interFont) {
    return
  }

  const sourceTextNodes = Array.from(sourceSvg.querySelectorAll('text'))
  const clonedTextNodes = Array.from(clonedSvg.querySelectorAll('text'))
  const count = Math.min(sourceTextNodes.length, clonedTextNodes.length)

  for (let i = 0; i < count; i += 1) {
    const sourceText = sourceTextNodes[i]
    const clonedText = clonedTextNodes[i]
    const textContent = sourceText.textContent ?? ''

    if (!textContent.trim()) {
      clonedText.remove()
      continue
    }

    const computedStyle = window.getComputedStyle(sourceText)
    const fontSizePx = parseFirstNumericValue(computedStyle.fontSize, 16)
    const x = parseFirstNumericValue(sourceText.getAttribute('x'), 0)
    const parentY =
      parseFirstNumericValue(sourceText.getAttribute('y'), 0) +
      parseDyToPx(sourceText.getAttribute('dy'), fontSizePx)
    const isPieceKeyText =
      sourceText.closest('[data-testid="svg-piece-key"]') !== null
    const tspan = sourceText.querySelector('tspan')
    const runs: TextPathRun[] = tspan
      ? Array.from(sourceText.childNodes).flatMap((node) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent ?? ''
            return text.trim() ? [{ text, fontSizePx, y: parentY }] : []
          }
          if (
            node.nodeType !== Node.ELEMENT_NODE ||
            (node as Element).tagName.toLowerCase() !== 'tspan'
          ) {
            return []
          }
          const span = node as SVGTSpanElement
          const spanStyle = window.getComputedStyle(span)
          const spanFontSize = parseFirstNumericValue(
            spanStyle.fontSize,
            fontSizePx,
          )
          const text = span.textContent ?? ''
          if (!text.trim()) return []
          const spanY = span.hasAttribute('y')
            ? parseFirstNumericValue(span.getAttribute('y'), parentY)
            : parentY + parseDyToPx(span.getAttribute('dy'), spanFontSize)
          return [
            {
              text,
              fontSizePx: spanFontSize,
              y: spanY,
              x: span.hasAttribute('x')
                ? parseFirstNumericValue(span.getAttribute('x'), x)
                : x,
              textAnchor: (
                span.getAttribute('text-anchor') ||
                window.getComputedStyle(span).textAnchor ||
                ''
              ).trim(),
            },
          ]
        })
      : [{ text: textContent, fontSizePx, y: parentY }]

    const textAnchor = (
      sourceText.getAttribute('text-anchor') ||
      computedStyle.textAnchor ||
      'start'
    ).trim()

    const advanceWidth = isPieceKeyText
      ? 0
      : runs.reduce(
          (width, run) =>
            width +
            interFont.getAdvanceWidth(run.text, run.fontSizePx, {
              kerning: true,
            }),
          0,
        )
    let xWithAnchor = x

    if (textAnchor === 'middle') {
      xWithAnchor -= advanceWidth / 2
    } else if (textAnchor === 'end') {
      xWithAnchor -= advanceWidth
    }

    const fill = sourceText.getAttribute('fill') || computedStyle.fill
    const opacity = sourceText.getAttribute('opacity') || computedStyle.opacity
    let runX = xWithAnchor
    const pathNodes: SVGPathElement[] = []

    for (const run of runs) {
      const pathX = isPieceKeyText
        ? getTextPathOriginX(
            interFont,
            run.text,
            run.fontSizePx,
            run.textAnchor || textAnchor,
            run.x ?? x,
          )
        : runX
      const pathData = interFont
        .getPath(run.text, pathX, run.y, run.fontSizePx, {
          kerning: true,
        })
        .toPathData(3)
      const pathNode = document.createElementNS(SVG_NS, 'path')
      pathNode.setAttribute('d', pathData)
      pathNode.setAttribute('fill', fill || 'black')
      if (opacity && opacity !== '1') {
        pathNode.setAttribute('opacity', opacity)
      }
      pathNodes.push(pathNode)
      if (!isPieceKeyText) {
        runX += interFont.getAdvanceWidth(run.text, run.fontSizePx, {
          kerning: true,
        })
      }
    }

    const transform = clonedText.getAttribute('transform')
    if (pathNodes.length === 1) {
      if (transform) {
        pathNodes[0].setAttribute('transform', transform)
      }
      clonedText.replaceWith(pathNodes[0])
      continue
    }

    const groupNode = document.createElementNS(SVG_NS, 'g')
    if (transform) groupNode.setAttribute('transform', transform)
    for (const pathNode of pathNodes) {
      groupNode.appendChild(pathNode)
    }
    clonedText.replaceWith(groupNode)
  }
}

type LevelLogoTextElement = {
  tagName: 'path' | 'text'
  attributes: Record<string, string>
  textContent?: string
}

async function getLogoTextOutline(
  pathData: string,
  transform: string,
  radius: number,
): Promise<LevelLogoTextElement> {
  const outlinePathData = await getOutlinePathData(pathData, radius)
  return {
    tagName: 'path',
    attributes: {
      d: outlinePathData ?? pathData,
      transform,
      fill: LEVEL_LOGO_TEXT_STROKE,
    },
  }
}

const getLogoTextFill = (
  pathData: string,
  transform: string,
): LevelLogoTextElement => ({
  tagName: 'path',
  attributes: {
    d: pathData,
    transform,
    fill: LEVEL_LOGO_TEXT_FILL,
  },
})

// Live designer text is drawn like the traced version: a white copy grown by
// a round-joined stroke underneath, then the purple letters on top. Two copies
// instead of paint-order, which Illustrator and other editors may ignore.
const getLiveLogoTextElement = (
  text: string,
  baselineY: number,
  fontSize: number,
  layer: { fill: string; strokeWidth?: number },
): LevelLogoTextElement => ({
  tagName: 'text',
  textContent: text,
  attributes: {
    x: String(LEVEL_LOGO_WIDTH / 2),
    y: String(baselineY),
    'text-anchor': 'middle',
    'font-family': LEVEL_LOGO_LIVE_TEXT_FONT_FAMILY,
    'font-size': String(fontSize),
    'font-weight': '900',
    fill: layer.fill,
    ...(layer.strokeWidth
      ? {
          stroke: layer.fill,
          'stroke-width': String(layer.strokeWidth),
          'stroke-linejoin': 'round',
        }
      : {}),
  },
})

export async function getLevelLogoTextElements(
  level: number,
  levelLogoAsLiveText = false,
): Promise<LevelLogoTextElement[]> {
  if (levelLogoAsLiveText) {
    const number = formatLevelNumber(level)
    const outline = (strokeWidth: number) => ({
      fill: LEVEL_LOGO_TEXT_STROKE,
      strokeWidth,
    })
    const letters = { fill: LEVEL_LOGO_TEXT_FILL }
    return [
      getLiveLogoTextElement(
        'LEVEL',
        LEVEL_LOGO_LABEL_BASELINE_Y,
        LEVEL_LOGO_LABEL_FONT_SIZE,
        outline(LEVEL_LOGO_LABEL_STROKE_WIDTH),
      ),
      getLiveLogoTextElement(
        number,
        LEVEL_LOGO_NUMBER_BASELINE_Y,
        LEVEL_LOGO_NUMBER_FONT_SIZE,
        outline(LEVEL_LOGO_NUMBER_STROKE_WIDTH),
      ),
      getLiveLogoTextElement(
        'LEVEL',
        LEVEL_LOGO_LABEL_BASELINE_Y,
        LEVEL_LOGO_LABEL_FONT_SIZE,
        letters,
      ),
      getLiveLogoTextElement(
        number,
        LEVEL_LOGO_NUMBER_BASELINE_Y,
        LEVEL_LOGO_NUMBER_FONT_SIZE,
        letters,
      ),
    ]
  }

  const digits = getLevelNumberDigits(level)
  const labelTransform = `translate(${LEVEL_LOGO_LABEL_X} ${LEVEL_LOGO_LABEL_BASELINE_Y})`
  const digitTransform = (x: number) =>
    `translate(${x} ${LEVEL_LOGO_NUMBER_BASELINE_Y})`
  const outlinedElements = [
    await getLogoTextOutline(
      LEVEL_LOGO_LABEL_PATH,
      labelTransform,
      LEVEL_LOGO_LABEL_STROKE_WIDTH / 2,
    ),
    ...(await Promise.all(
      digits.map((digit) =>
        getLogoTextOutline(
          digit.d,
          digitTransform(digit.x),
          LEVEL_LOGO_NUMBER_STROKE_WIDTH / 2,
        ),
      ),
    )),
  ]
  return [
    ...outlinedElements,
    getLogoTextFill(LEVEL_LOGO_LABEL_PATH, labelTransform),
    ...digits.map((digit) => getLogoTextFill(digit.d, digitTransform(digit.x))),
  ]
}

/**
 * Plain text heading fallback for half-levels (fluid stacked on fluid): the numeral
 * plaque graphic only supports whole numbers, so this draws "Level: 1.5" instead,
 * sized/centered to occupy the same reserved header band as the plaque would.
 */
/**
 * Draws the level plaque above the map in the exported SVG only. The viewBox is
 * grown upwards so the logo never overlaps the map itself.
 */
async function prependLevelLogo(
  clonedSvg: SVGSVGElement,
  level: number,
  levelLogoAsLiveText: boolean,
) {
  const [viewBoxX, viewBoxY, viewBoxWidth, viewBoxHeight] = (
    clonedSvg.getAttribute('viewBox') ?? ''
  )
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  if (
    ![viewBoxX, viewBoxY, viewBoxWidth, viewBoxHeight].every(Number.isFinite) ||
    !viewBoxWidth ||
    !viewBoxHeight
  ) {
    return
  }

  const logoWidth = viewBoxWidth * LEVEL_LOGO_WIDTH_RATIO
  const logoHeight = logoWidth / LEVEL_LOGO_ASPECT_RATIO
  const scale = logoWidth / LEVEL_LOGO_WIDTH

  clonedSvg.setAttribute(
    'viewBox',
    `${viewBoxX} ${viewBoxY - logoHeight} ${viewBoxWidth} ${viewBoxHeight + logoHeight}`,
  )

  const logoGroup = document.createElementNS(SVG_NS, 'g')
  logoGroup.setAttribute(
    'transform',
    `translate(${viewBoxX} ${viewBoxY - logoHeight}) scale(${scale})`,
  )

  const artGroup = document.createElementNS(SVG_NS, 'g')
  artGroup.setAttribute(
    'transform',
    `translate(0 ${LEVEL_LOGO_TEXT_BLOCK_HEIGHT})`,
  )
  for (const shape of levelLogoShapes) {
    const pathNode = document.createElementNS(SVG_NS, 'path')
    pathNode.setAttribute('d', shape.d)
    pathNode.setAttribute('fill', shape.fill)
    artGroup.appendChild(pathNode)
  }
  logoGroup.appendChild(artGroup)

  const textElements = await getLevelLogoTextElements(
    level,
    levelLogoAsLiveText,
  )
  for (const textElement of textElements) {
    const node = document.createElementNS(SVG_NS, textElement.tagName)
    for (const [attribute, value] of Object.entries(textElement.attributes)) {
      node.setAttribute(attribute, value)
    }
    if (textElement.textContent) node.textContent = textElement.textContent
    logoGroup.appendChild(node)
  }

  clonedSvg.appendChild(logoGroup)
}

export type SvgSerializationOptions = {
  levelLogoAsLiveText?: boolean
}

export async function serializeSvgWithEmbeddedFont(
  svgElement: SVGSVGElement,
  levelLogoLevel?: number,
  options: SvgSerializationOptions = {},
): Promise<string> {
  const sourceSvg = svgElement
  const clonedSvg = sourceSvg.cloneNode(true) as SVGSVGElement

  await replaceStrokesWithPaths(sourceSvg, clonedSvg)
  await replaceTextNodesWithPaths(sourceSvg, clonedSvg)

  if (levelLogoLevel !== undefined) {
    await prependLevelLogo(
      clonedSvg,
      levelLogoLevel,
      options.levelLogoAsLiveText ?? false,
    )
  }

  const viewBox = clonedSvg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)
  if (viewBox?.length === 4 && viewBox.every(Number.isFinite)) {
    clonedSvg.setAttribute('width', String(viewBox[2]))
    clonedSvg.setAttribute('height', String(viewBox[3]))
  }
  clonedSvg.removeAttribute('style')

  if (!clonedSvg.getAttribute('xmlns')) {
    clonedSvg.setAttribute('xmlns', SVG_NS)
  }

  const serializer = new XMLSerializer()
  return serializer.serializeToString(clonedSvg)
}

export function downloadSvgString(filename: string, svgContent: string) {
  downloadBlob(
    filename,
    new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' }),
  )
}

export function downloadBlob(filename: string, blob: Blob) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 0)
}
