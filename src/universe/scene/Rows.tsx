import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Sphere, Vector2, Vector3 } from 'three'
import type { PointBuffers } from '../model/points'
import { morph } from './morph'

const vertexShader = /* glsl */ `
  attribute vec3 aConstellation;
  attribute vec3 aTimeline;
  attribute vec3 aFlowA;
  attribute vec3 aFlowB;
  attribute vec3 aFlowC;
  attribute vec4 aInfo;
  attribute vec3 aColor;
  uniform vec4 uWeights;
  uniform float uTime;
  uniform float uPixels;
  uniform float uFocus;
  uniform vec2 uRange;
  varying vec3 vColor;

  vec3 alongFlow(float t) {
    float leg = step(0.5, t);
    float u = fract(t * 2.0 * 0.99999);
    vec3 from = mix(aFlowA, aFlowB, leg);
    vec3 to = mix(aFlowB, aFlowC, leg);
    float eased = smoothstep(0.0, 1.0, u);
    return vec3(mix(from.x, to.x, u), mix(from.yz, to.yz, eased));
  }

  void main() {
    float phase = aInfo.y;
    // Rows leave at slightly different times, so a morph reads as a flock and not as a cut.
    float delay = phase * 0.4;
    vec4 w = smoothstep(vec4(delay), vec4(delay + 0.6), uWeights) + uWeights * 0.001;
    w /= w.x + w.y + w.z + w.w;

    float travel = fract(phase + uTime * (0.028 + 0.014 * fract(phase * 91.7)));
    vec3 p = position * w.x + aConstellation * w.y + aTimeline * w.z + alongFlow(travel) * w.w;

    float between = 1.0 - max(max(w.x, w.y), max(w.z, w.w));
    float a = phase * 40.0 + p.x * 0.25;
    p += between * vec3(sin(a), 1.4 + cos(a * 1.3), cos(a)) * 1.5;

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;

    float strength = aInfo.x;
    float light = mix(0.2 + 0.8 * strength, 0.55 + 0.9 * strength, w.x);
    light *= clamp(1.4 + view.z * 0.0115, 0.35, 1.0);
    light *= mix(1.0, sin(travel * 3.14159) * 2.0 + 0.1, w.w);
    if (uFocus >= 0.0) {
      bool mine = abs(aInfo.z - uFocus) < 0.5;
      light *= mine ? 1.15 : 0.1;
      if (mine && (aInfo.w < uRange.x || aInfo.w > uRange.y)) light *= 0.12;
    }
    vColor = aColor * light;
    gl_PointSize = clamp(uPixels * (0.05 + 0.11 * strength) * (1.0 + 0.5 * w.w + 0.7 * w.x) / -view.z, 1.2, 22.0);
  }
`

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float glow = 1.0 - smoothstep(0.0, 1.0, d);
    gl_FragColor = vec4(vColor * glow * glow * 1.5, 1.0);
    #include <colorspace_fragment>
  }
`

interface RowsProps {
  points: PointBuffers
  focus: number
  range: { from: number; to: number } | null
  still: boolean
}

/** Every row of every dataset, as one draw call. */
export function Rows({ points, focus, range, still }: RowsProps) {
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)

  const geometry = useMemo(() => {
    const g = new BufferGeometry()
    const add = (name: string, array: Float32Array, size: number) => g.setAttribute(name, new BufferAttribute(array, size))
    add('position', points.table, 3)
    add('aConstellation', points.constellation, 3)
    add('aTimeline', points.timeline, 3)
    add('aFlowA', points.flowA, 3)
    add('aFlowB', points.flowB, 3)
    add('aFlowC', points.flowC, 3)
    add('aInfo', points.info, 4)
    add('aColor', points.color, 3)
    // The shader moves the points, so the real bounds are not in the attributes.
    g.boundingSphere = new Sphere(new Vector3(), 1e4)
    return g
  }, [points])

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
        uniforms: {
          uWeights: { value: morph.raw },
          uTime: { value: 0 },
          uPixels: { value: 1000 },
          uFocus: { value: -1 },
          uRange: { value: new Vector2(-1e9, 1e9) },
        },
      }),
    [],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  useFrame((_, delta) => {
    const u = material.uniforms
    if (!still) u.uTime!.value += Math.min(delta, 0.05)
    u.uPixels!.value = size.height * dpr
    u.uFocus!.value = focus
    ;(u.uRange!.value as Vector2).set(range ? range.from / 86_400_000 : -1e9, range ? range.to / 86_400_000 : 1e9)
  })

  return <points geometry={geometry} material={material} raycast={() => null} />
}
