import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'

/** Loaded only at high quality. The scene is lit to look complete without it. */
export default function Effects() {
  return (
    <EffectComposer multisampling={4}>
      <Bloom intensity={0.75} luminanceThreshold={0.32} luminanceSmoothing={0.4} mipmapBlur />
      <Vignette offset={0.25} darkness={0.55} />
    </EffectComposer>
  )
}
