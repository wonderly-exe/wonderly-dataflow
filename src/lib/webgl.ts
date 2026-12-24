/** Checked once. Without WebGL 2 the 2D view takes the place of the scene. */
export const hasWebGL: boolean = (() => {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
})()
