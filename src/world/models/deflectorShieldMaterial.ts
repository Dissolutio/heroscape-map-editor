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

float shieldHexDistance(vec2 point) {
  vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  point = abs(point);
  point -= 2.0 * min(dot(k.xy, point), 0.0) * k.xy;
  point -= vec2(clamp(point.x, -k.z, k.z), 1.0);
  return length(point) * sign(point.y);
}

float shieldGridDistance(vec2 point) {
  const float SQRT3 = 1.732050808;
  float baseRow = floor(point.y / 1.5 + 0.5);
  float nearestEdge = 10.0;
  for (int offset = -1; offset <= 1; offset++) {
    float row = baseRow + float(offset);
    float rowShift = mod(row, 2.0) * 0.5 * SQRT3;
    float column = floor((point.x - rowShift) / SQRT3 + 0.5);
    vec2 center = vec2(column * SQRT3 + rowShift, row * 1.5);
    nearestEdge = min(nearestEdge, abs(shieldHexDistance(point - center)));
  }
  return nearestEdge;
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
