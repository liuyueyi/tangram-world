import { useMemo } from 'react'
import {
  fitLayout,
  getPiecePolygon,
  multiPolygonToPath,
  pointsToSvg,
  unionPieces,
} from '../engine/geometry'
import type { PiecePlacement } from '../engine/types'
import { cn } from '../utils/format'

interface SilhouetteProps {
  pieces: PiecePlacement[]
  mode?: 'silhouette' | 'color'
  className?: string
  padding?: number
  fill?: string
  strokeColor?: string
  strokeWidth?: number
}

/** Render any tangram layout inside a 120×120 viewBox, fitted and centred. */
export function Silhouette({
  pieces,
  mode = 'silhouette',
  className,
  padding = 6,
  fill = '#20242E',
  strokeColor = '#FFFFFF',
  strokeWidth = 1.4,
}: SilhouetteProps) {
  const { path, colored } = useMemo(() => {
    const max = 112 - padding * 2
    const fitted = fitLayout(pieces, 60, 60, max, max)
    return {
      path: multiPolygonToPath(unionPieces(fitted)),
      colored: fitted.map((p) => ({
        id: p.id,
        color: p.color,
        points: pointsToSvg(getPiecePolygon(p)),
      })),
    }
  }, [pieces, padding])

  return (
    <svg viewBox="0 0 120 120" className={cn('h-full w-full', className)} aria-hidden="true">
      {mode === 'silhouette' ? (
        <path d={path} fill={fill} fillRule="evenodd" />
      ) : (
        colored.map((p) => (
          <polygon
            key={p.id}
            points={p.points}
            fill={p.color}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        ))
      )}
    </svg>
  )
}
