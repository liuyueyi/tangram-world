import {
  fitLayout,
  getPiecePolygon,
  multiPolygonToPath,
  pointsToSvg,
  unionPieces,
} from '../engine/geometry'
import type { PiecePlacement } from '../engine/types'

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Build a standalone SVG string for a work (used for PNG export and previews). */
export function buildWorkSvg(
  pieces: PiecePlacement[],
  title: string,
  mode: 'color' | 'silhouette' = 'color',
  width = 1200,
  height = 800,
): string {
  const fitted = fitLayout(pieces, width / 2, height / 2 - 30, width * 0.62, height * 0.62)
  let art = ''
  if (mode === 'silhouette') {
    const path = multiPolygonToPath(unionPieces(fitted))
    art = `<path d="${path}" fill="#20242E" fill-rule="evenodd"/>`
  } else {
    art = fitted
      .map(
        (p) =>
          `<polygon points="${pointsToSvg(getPiecePolygon(p))}" fill="${p.color}" stroke="#FBFAF7" stroke-width="5" stroke-linejoin="round"/>`,
      )
      .join('\n')
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" rx="0" fill="#FBFAF7"/>
  <circle cx="${width - 120}" cy="120" r="180" fill="#F3F1EA" opacity="0.75"/>
  ${art}
  <text x="56" y="${height - 48}" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="34" font-weight="700" fill="#20242E">${escapeXml(title || '七巧作品')}</text>
  <text x="${width - 56}" y="${height - 48}" text-anchor="end" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="22" font-weight="600" fill="#9AA0AD">七巧世界 · TANGRAM WORLD</text>
</svg>`
}

export async function exportPiecesAsPng(
  pieces: PiecePlacement[],
  title: string,
  mode: 'color' | 'silhouette' = 'color',
): Promise<void> {
  const width = 1200
  const height = 800
  const svg = buildWorkSvg(pieces, title, mode, width, height)
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('无法渲染导出图像'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器不支持 Canvas 导出')
    ctx.drawImage(img, 0, 0, width, height)
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!pngBlob) throw new Error('导出 PNG 失败')
    const pngUrl = URL.createObjectURL(pngBlob)
    const a = document.createElement('a')
    a.href = pngUrl
    a.download = `${(title || '七巧作品').replace(/[\\/:*?"<>|]/g, '_')}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(pngUrl), 2000)
  } finally {
    URL.revokeObjectURL(url)
  }
}
