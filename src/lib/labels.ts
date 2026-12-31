export type LabelBox = { id: string; x: number; y: number; width: number; height: number; gap: number }
type Area = { l: number; t: number; r: number; b: number }
export type Placed = { left: number; top: number }

/**
 * Place labels beside their anchors without covering each other or leaving the frame.
 * Earlier labels win, and `blocked` areas (the zoom buttons) stay clear. A label with no free spot is left out.
 */
export function placeLabels(boxes: readonly LabelBox[], width: number, height: number, blocked: readonly Area[] = [], margin = 6) {
  const placed = new Map<string, Placed>()
  const taken: Area[] = [...blocked]
  for (const b of boxes) {
    if (b.x < 0 || b.y < 0 || b.x > width || b.y > height) continue
    const spots: [number, number][] = [
      [b.x + b.gap, b.y - b.height / 2],
      [b.x - b.gap - b.width, b.y - b.height / 2],
      [b.x - b.width / 2, b.y - b.gap - b.height],
      [b.x - b.width / 2, b.y + b.gap],
    ]
    for (const [l, t] of spots) {
      const r = l + b.width
      const bottom = t + b.height
      if (l < margin || t < margin || r > width - margin || bottom > height - margin) continue
      if (taken.some((o) => l < o.r + 4 && r > o.l - 4 && t < o.b + 2 && bottom > o.t - 2)) continue
      placed.set(b.id, { left: l, top: t })
      taken.push({ l, t, r, b: bottom })
      break
    }
  }
  return placed
}
