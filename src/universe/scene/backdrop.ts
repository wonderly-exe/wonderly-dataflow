import { CanvasTexture, SRGBColorSpace } from 'three'
import { seeded } from '../model/layouts'

/** Deep space with a faint horizon. A small dithered texture, so there is no banding and no shader cost. */
export function createBackdrop(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 400
  const c = canvas.getContext('2d')!
  c.fillStyle = '#040712'
  c.fillRect(0, 0, 640, 400)
  const glow = (x: number, y: number, r: number, color: string): void => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(4,7,18,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 640, 400)
  }
  glow(420, 250, 420, 'rgba(22,42,104,0.62)')
  glow(560, 80, 300, 'rgba(58,40,128,0.34)')
  glow(180, 420, 300, 'rgba(10,64,98,0.36)')
  const image = c.getImageData(0, 0, 640, 400)
  const random = seeded(3)
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (random() - 0.5) * 2
    for (let k = 0; k < 3; k++) image.data[i + k] = image.data[i + k]! + n
  }
  c.putImageData(image, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}
