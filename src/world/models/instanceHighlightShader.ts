/**
 * R3F Instances encode hover/selection highlight colors in the instance color.
 * Preserve the shared lit material for the physical piece, but write the
 * designated yellow highlight after lighting so it stays legible in shadows.
 */
export function applyUnlitInstanceHighlight(
  shader: { fragmentShader: string },
) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float unlitYellowInstance = step(0.999, vColor.r) *
      step(0.999, vColor.g) * (1.0 - step(0.001, vColor.b));
    outgoingLight = mix(
      outgoingLight,
      vec3(1.0, 1.0, 0.0),
      unlitYellowInstance
    );
    #include <opaque_fragment>`,
  )
}
