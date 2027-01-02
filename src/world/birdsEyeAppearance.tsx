import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import {
  Color,
  Group,
  Material,
  Line,
  Mesh,
  type Object3D,
  type Object3DEventMap,
} from 'three'
import type { PropsWithChildren } from 'react'
import {
  getBirdsEyeGhostOpacity,
  type BirdsEyeVisibility,
} from '../data/birdsEyeVisibility'
import { useSceneColors } from '../hooks/useSceneColors'

type MaterialState = {
  source: Material | Material[]
  faded: Material | Material[]
  sourceList: Material[]
  fadedList: Material[]
  owned: Material[]
  versions: number[]
}

type MaterialObject = Object3D & {
  material: Material | Material[]
}

const COLOR_KEYS = ['color', 'emissive'] as const

function hasMaterial(object: Object3D): object is MaterialObject {
  const value: unknown = Reflect.get(object, 'material')
  return (
    value instanceof Material ||
    (Array.isArray(value) && value.every((item) => item instanceof Material))
  )
}

function materials(value: Material | Material[]) {
  return Array.isArray(value) ? value : [value]
}

export function mixBirdsEyeColor(
  color: Color,
  tableColor: Color,
  opacity: number,
) {
  return color.clone().lerp(tableColor, 1 - opacity)
}

function glslColor(color: Color) {
  return `vec3(${color.r.toFixed(5)}, ${color.g.toFixed(5)}, ${color.b.toFixed(5)})`
}

function fadeMaterial(
  source: Material,
  opacity: number,
  hitTestOnly: boolean,
  fadeToColor?: Color,
) {
  const faded = source.clone()
  // A nearly black material turns plain gray at the usual strength.
  const lowerOpacity: unknown = source.userData.lowerLevelOpacity
  const colorOpacity = typeof lowerOpacity === 'number' ? lowerOpacity : opacity
  // A cutout, such as a label, is see-through around what it draws. Forcing it
  // opaque would paint its whole rectangle.
  const keepsAlpha = source.userData.keepsAlpha === true
  if (
    Reflect.get(source, 'isDerivedMaterial') !== true &&
    faded.onBeforeCompile !== source.onBeforeCompile
  ) {
    faded.onBeforeCompile = source.onBeforeCompile
  }
  if (fadeToColor && !hitTestOnly) {
    const compile = faded.onBeforeCompile
    const fadeColor = fadeToColor.clone()
    faded.onBeforeCompile = (shader, renderer) => {
      compile.call(faded, shader, renderer)
      const toneMappingFragment = '#include <tonemapping_fragment>'
      if (shader.fragmentShader.includes(toneMappingFragment)) {
        shader.fragmentShader = shader.fragmentShader.replace(
          toneMappingFragment,
          `${keepsAlpha ? '' : 'gl_FragColor.a = 1.0;\n'}gl_FragColor.rgb = mix(${glslColor(fadeColor)}, gl_FragColor.rgb, ${colorOpacity.toFixed(5)});\n${toneMappingFragment}`,
        )
      }
    }
    faded.customProgramCacheKey = () =>
      `${source.customProgramCacheKey()}|birdsEyeLower:${keepsAlpha}:${colorOpacity}:${fadeColor.r}:${fadeColor.g}:${fadeColor.b}`
  } else if (faded.customProgramCacheKey() !== source.customProgramCacheKey()) {
    faded.customProgramCacheKey = () => source.customProgramCacheKey()
  }
  faded.opacity = hitTestOnly
    ? source.opacity
    : fadeToColor
      ? 1
      : source.opacity * opacity
  faded.transparent =
    hitTestOnly || keepsAlpha ? source.transparent : !fadeToColor
  faded.colorWrite = hitTestOnly ? false : source.colorWrite
  // Invisible touch padding must not occlude artwork in the lower group.
  faded.depthWrite = hitTestOnly
    ? false
    : keepsAlpha ||
        !source.colorWrite ||
        source.userData.keepsDepthWrite === true
      ? source.depthWrite
      : !!fadeToColor
  faded.visible = hitTestOnly ? false : source.visible
  faded.needsUpdate = true
  return faded
}

function isTextMaterial(material: Material) {
  return Reflect.get(material, 'isTroikaTextMaterial') === true
}

function sameMaterials(
  first: Material | Material[],
  second: Material | Material[],
) {
  if (first === second) return true
  return (
    Array.isArray(first) &&
    Array.isArray(second) &&
    first.length === second.length &&
    first.every((material, index) => material === second[index])
  )
}

function assignMaterial(
  object: MaterialObject,
  material: Material | Material[],
) {
  if (
    Array.isArray(material) &&
    isTextMaterial(material[material.length - 1])
  ) {
    object.material = material[material.length - 1]
  } else {
    object.material = material
  }
}

function makeState(
  object: MaterialObject,
  source: Material | Material[],
  opacity: number,
  hitTestOnly: boolean,
  fadeToColor?: Color,
) {
  const sourceMaterials = materials(source)
  const textMaterial = sourceMaterials[sourceMaterials.length - 1]
  const isText = isTextMaterial(textMaterial)
  const sourceList = isText ? [textMaterial] : sourceMaterials
  const textBase: unknown = isText
    ? Reflect.get(textMaterial, 'baseMaterial')
    : undefined
  const owned =
    textBase instanceof Material
      ? [fadeMaterial(textBase, opacity, hitTestOnly, fadeToColor)]
      : sourceList.map((material) =>
          fadeMaterial(material, opacity, hitTestOnly, fadeToColor),
        )
  const assignment = Array.isArray(source) && !isText ? owned : owned[0]
  object.material = assignment
  const faded = object.material
  return {
    source,
    faded,
    sourceList,
    fadedList: owned,
    owned,
    versions: sourceList.map((material) => material.version),
  }
}

function disposeMaterial(material: Material | Material[]) {
  for (const item of materials(material)) {
    item.dispose()
  }
}

function syncMaterial(
  source: Material,
  faded: Material,
  opacity: number,
  fadeToColor?: Color,
) {
  faded.opacity = fadeToColor ? 1 : source.opacity * opacity
  for (const key of COLOR_KEYS) {
    const sourceColor: unknown = Reflect.get(source, key)
    const fadedColor: unknown = Reflect.get(faded, key)
    if (sourceColor instanceof Color && fadedColor instanceof Color)
      fadedColor.copy(sourceColor)
  }
}

/**
 * Keeps private faded materials on meshes without mutating shared GLTF or
 * instanced materials. Child events cover models that finish loading later.
 */
export function createBirdsEyeAppearance(
  root: Group,
  opacity: number,
  hitTestOnly = false,
  fadeLines = false,
  fadeToColor?: Color,
) {
  const meshes = new Map<MaterialObject, MaterialState>()
  const objects = new Set<Object3D>()
  const refresh = () => {
    for (const [object, state] of meshes) {
      const current = object.material
      let changed = !sameMaterials(current, state.faded)
      for (
        let index = 0;
        !changed && index < state.sourceList.length;
        index++
      ) {
        changed = state.sourceList[index].version !== state.versions[index]
      }
      if (!changed) {
        for (let index = 0; index < state.sourceList.length; index++) {
          syncMaterial(
            state.sourceList[index],
            state.fadedList[index],
            opacity,
            fadeToColor,
          )
        }
        continue
      }
      const source = sameMaterials(current, state.faded)
        ? state.source
        : current
      disposeMaterial(state.owned)
      meshes.set(
        object,
        makeState(object, source, opacity, hitTestOnly, fadeToColor),
      )
    }
  }
  const add = (object: Object3D) => {
    if (objects.has(object)) return
    objects.add(object)
    object.addEventListener('childadded', onChildAdded)
    object.addEventListener('childremoved', onChildRemoved)
    if (
      hasMaterial(object) &&
      (hitTestOnly ||
        object instanceof Mesh ||
        (fadeLines && object instanceof Line))
    ) {
      const source = object.material
      meshes.set(
        object,
        makeState(object, source, opacity, hitTestOnly, fadeToColor),
      )
    }
    for (const child of object.children) add(child)
  }
  const remove = (object: Object3D) => {
    for (const child of object.children) remove(child)
    const state = hasMaterial(object) ? meshes.get(object) : undefined
    if (state && hasMaterial(object)) {
      if (sameMaterials(object.material, state.faded)) {
        assignMaterial(object, state.source)
      }
      disposeMaterial(state.owned)
      meshes.delete(object)
    }
    object.removeEventListener('childadded', onChildAdded)
    object.removeEventListener('childremoved', onChildRemoved)
    objects.delete(object)
  }
  const onChildAdded = (event: Object3DEventMap['childadded']) =>
    add(event.child)
  const onChildRemoved = (event: Object3DEventMap['childremoved']) =>
    remove(event.child)

  add(root)
  return { refresh, dispose: () => remove(root) }
}

export function BirdsEyeHitTestOnly({ children }: PropsWithChildren) {
  const group = useRef<Group>(null)
  useLayoutEffect(() => {
    if (!group.current) return
    const manager = createBirdsEyeAppearance(group.current, 1, true)
    return () => manager.dispose()
  }, [])
  return (
    <group ref={group} userData={{ birdsEyeHitTestOnly: true }}>
      {children}
    </group>
  )
}

export function BirdsEyeAppearance({
  visibility,
  opacity,
  enabled = true,
  children,
}: PropsWithChildren<{
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
  opacity?: number
  enabled?: boolean
}>) {
  const group = useRef<Group>(null)
  const appearance = useRef<ReturnType<typeof createBirdsEyeAppearance>>()
  const resolvedOpacity =
    opacity ??
    (visibility === 'ghost'
      ? getBirdsEyeGhostOpacity(1)
      : visibility === 'lower'
        ? 0.45
        : 1)
  const { tableColor } = useSceneColors()
  const fadeToColor = visibility === 'lower' ? tableColor : undefined
  useLayoutEffect(() => {
    if (!group.current || visibility === 'current' || !enabled) return
    const manager = createBirdsEyeAppearance(
      group.current,
      resolvedOpacity,
      false,
      true,
      fadeToColor ? new Color(fadeToColor) : undefined,
    )
    appearance.current = manager
    return () => {
      appearance.current = undefined
      manager.dispose()
    }
  }, [visibility, enabled, resolvedOpacity, fadeToColor])
  useFrame(() => appearance.current?.refresh())
  return (
    <group
      ref={group}
      userData={{
        birdsEyeVisibility: visibility,
        birdsEyeOpacity: resolvedOpacity,
      }}
    >
      {children}
    </group>
  )
}
