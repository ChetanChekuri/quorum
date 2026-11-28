import { expect, test } from 'vitest'
import { RESEARCH, researchList } from '@quorum/simulation/catalog'
import { areaTracks, cellOf, parentOf, researchAreas } from './research-areas.ts'

const views = areaTracks.flatMap((track) => [
  researchAreas({ track, compact: false, scale: 1 }),
  researchAreas({ track, compact: true, scale: 1.5 }),
])

test('every item has a cell of its own in its track', () => {
  const seen = new Set<string>()
  for (const layout of views.filter((view) => view.cell.w === 124)) {
    for (const spot of layout.spots.values()) {
      const cell = `${layout.track}:${spot.col}:${spot.row}`
      expect(seen.has(cell), cell).toBe(false)
      seen.add(cell)
      expect(spot.x + layout.cell.w / 2).toBeLessThanOrEqual(layout.width)
      expect(spot.y + layout.icon / 2).toBeLessThan(layout.height)
    }
  }
  expect(seen.size).toBe(researchList.length)
})

test('an item sits right of everything it needs, in its own track and in any other', () => {
  for (const entry of researchList)
    for (const need of entry.requires)
      expect(cellOf(entry.id).col, `${need} > ${entry.id}`).toBeGreaterThan(cellOf(need).col)
  for (const layout of views)
    for (const [id, spot] of layout.spots)
      for (const need of RESEARCH[id].requires.filter((other) => layout.spots.has(other)))
        expect(spot.x, `${need} > ${id}`).toBeGreaterThan(layout.spots.get(need)!.x)
})

test('no line to the item an item hangs under runs through another icon', () => {
  for (const layout of views)
    for (const [id, to] of layout.spots) {
      const parent = parentOf(id)
      if (!parent) continue
      const from = layout.spots.get(parent)!
      expect(to.y, id).toBeGreaterThanOrEqual(from.y)
      for (const [other, spot] of layout.spots)
        if (other !== id && spot.y === to.y)
          expect(spot.x > from.x && spot.x < to.x, `${parent} > ${id} over ${other}`).toBe(false)
    }
})
