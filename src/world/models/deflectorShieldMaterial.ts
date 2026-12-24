import * as THREE from 'three'
import { basicDoubleSideModelMaterial } from './materials'

export const SHIELD_GRID_COLOR = '#effcff'
export const SHIELD_GRID_STRENGTH = 0.9

const SHIELD_GRID_RADIUS = 0.36

const handleShieldGridBeforeCompile: THREE.Material['onBeforeCompile'] = (
  shader,
) => {
  shader.uniforms.shieldGridColor = {
    value: new THREE.Color(SHIELD_GRID_COLOR),
  }
  shader.uniforms.shieldGridStrength = {
    value: SHIELD_GRID_STRENGTH,
  }
  shader.vertexShader = shader.vertexShader.replace(
    '#include <common>',
    `#include <common>
varying vec2 vShieldPosition;
varying float vShieldViewDistance;
varying float vShieldEdge;`,
  )
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `#include <project_vertex>
vShieldPosition = position.xy;
vShieldViewDistance = -mvPosition.z;
vShieldEdge = 1.0 - abs(normal.z);`,
  )
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <common>',
    `#include <common>
uniform vec3 shieldGridColor;
uniform float shieldGridStrength;
varying vec2 vShieldPosition;
varying float vShieldViewDistance;
varying float vShieldEdge;

// Distance to the nearest edge of the unit pointy-top hexagon under a point,
// as in InfiniteGrid.tsx.
float shieldGridDistance(vec2 point) {
  vec2 cell = vec2(1.7320508, 3.0);
  vec2 a = mod(point + 0.5 * cell, cell) - 0.5 * cell;
  vec2 b = mod(point, cell) - 0.5 * cell;
  vec2 local = abs(dot(a, a) < dot(b, b) ? a : b);
  return 0.8660254 - max(local.x, 0.5 * local.x + 0.8660254 * local.y);
}`,
  )
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float shieldDistance = shieldGridDistance(
  vShieldPosition / ${SHIELD_GRID_RADIUS.toFixed(2)}
);
float shieldAntialias = max(fwidth(shieldDistance), 0.001);
float shieldGridLine = 1.0 - smoothstep(
  0.11 - shieldAntialias,
  0.11 + shieldAntialias,
  shieldDistance
);
float shieldDistanceFade = 1.0 - smoothstep(
  24.0,
  70.0,
  vShieldViewDistance
);
float shieldPixelFootprint = max(
  fwidth(vShieldPosition.x),
  fwidth(vShieldPosition.y)
) / ${SHIELD_GRID_RADIUS.toFixed(2)};
float shieldResolutionFade = 1.0 - smoothstep(
  0.18,
  0.55,
  shieldPixelFootprint
);
float shieldLineStrength = shieldGridLine
  * shieldDistanceFade
  * shieldResolutionFade
  * shieldGridStrength;
float shieldRimStrength = clamp(vShieldEdge, 0.0, 1.0) * 0.2;
outgoingLight = mix(
  outgoingLight,
  shieldGridColor,
  max(shieldLineStrength, shieldRimStrength)
);
#include <opaque_fragment>`,
  )
}

export function deflectorShieldMaterial(
  color: string,
  isLightsAndShadowsRender: boolean,
  opacity: number,
) {
  const material = basicDoubleSideModelMaterial(
    color,
    isLightsAndShadowsRender,
    opacity,
    handleShieldGridBeforeCompile,
  )
  material.forceSinglePass = true
  return material
}
