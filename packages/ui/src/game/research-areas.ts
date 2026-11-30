import {
  RESEARCH,
  RESEARCH_TRACKS,
  researchList,
  type ResearchDef,
  type ResearchId,
  type ResearchTrack,
} from '@quorum/simulation/catalog'

/* The Research tree as areas: the view shows one track at a time, as a rounded area that reads from
   left to right. Columns are Eras, an item is an icon in a cell, and a line joins an item to the
   item it hangs under. Lines to any other prerequisite show for the focused item only. */

export type Spot = Readonly<{
  entry: ResearchDef
  col: number
  row: number
  /* The centre of the icon. */
  x: number
  y: number
}>

export type Rail = Readonly<{ key: string; d: string; from: ResearchId; to: ResearchId }>

export type Link = Readonly<{ key: string; d: string; head: string }>

export type Column = Readonly<{ era: number; x: number; w: number }>

export type AreasInput = Readonly<{ track: ResearchTrack; compact: boolean; scale: number }>

export type Areas = Readonly<{
  track: ResearchTrack
  width: number
  height: number
  cell: Readonly<{ w: number; h: number }>
  icon: number
  /* The space above the panel. */
  head: number
  /* How far the panel sits from the left and right edges. */
  edge: number
  columns: ReadonlyArray<Column>
  spots: ReadonlyMap<ResearchId, Spot>
  rails: ReadonlyArray<Rail>
}>

const TRACKS: ReadonlyArray<ResearchTrack> = RESEARCH_TRACKS.map((track) => track.key).filter(
  (track) => researchList.some((entry) => entry.track === track),
)
const ERAS = [...new Set(researchList.map((entry) => entry.era))].toSorted((a, b) => a - b)
const INDEX = new Map(researchList.map((entry, index) => [entry.id, index]))

/* An item hangs under its first prerequisite in its own track. Every other prerequisite is a link. */
export const parentOf = (id: ResearchId): ResearchId | null =>
  RESEARCH[id].requires.find((need) => RESEARCH[need].track === RESEARCH[id].track) ?? null

const LEADS = new Map<ResearchId, Array<ResearchId>>()
const KIDS = new Map<ResearchId, Array<ResearchId>>()
for (const entry of researchList) {
  for (const need of entry.requires) LEADS.set(need, [...(LEADS.get(need) ?? []), entry.id])
  const parent = parentOf(entry.id)
  if (parent) KIDS.set(parent, [...(KIDS.get(parent) ?? []), entry.id])
}

const longest = (next: (id: ResearchId) => ReadonlyArray<ResearchId>) => {
  const kept = new Map<ResearchId, number>()
  const walk = (id: ResearchId): number => {
    const made = kept.get(id)
    if (made !== undefined) return made
    const era = RESEARCH[id].era
    const steps = Math.max(
      0,
      ...next(id)
        .filter((other) => RESEARCH[other].era === era)
        .map((other) => walk(other) + 1),
    )
    kept.set(id, steps)
    return steps
  }
  return walk
}
/* How many items of the same Era an item needs in a row, in any track. An item steps that many
   cells right inside its Era, so every prerequisite sits in a column to its left. */
const stepOf = longest((id) => RESEARCH[id].requires)
const tailOf = longest((id) => LEADS.get(id) ?? [])

const SPAN = ERAS.map((era) =>
  Math.max(
    1,
    ...researchList.filter((entry) => entry.era === era).map((entry) => stepOf(entry.id) + 1),
  ),
)
const BASE = SPAN.map((_, index) => SPAN.slice(0, index).reduce((sum, span) => sum + span, 0))
const eraIndex = (id: ResearchId): number => ERAS.indexOf(RESEARCH[id].era)
const firstCol = (id: ResearchId): number => BASE[eraIndex(id)]! + stepOf(id)
const lastCol = (id: ResearchId): number => BASE[eraIndex(id)]! + SPAN[eraIndex(id)]! - 1

type Span = readonly [number, number]
type Cell = Readonly<{ col: number; row: number }>

const CELLS = new Map<ResearchId, Cell>()
const ROWS = new Map<ResearchTrack, number>()

for (const track of TRACKS) {
  const taken = new Map<number, Array<Span>>()
  const clear = (row: number, [from, to]: Span): boolean =>
    (taken.get(row) ?? []).every(([a, b]) => to < a || b < from)
  const take = (row: number, span: Span): void => {
    taken.set(row, [...(taken.get(row) ?? []), span])
  }
  const order = (a: ResearchId, b: ResearchId): number =>
    firstCol(a) - firstCol(b) || INDEX.get(a)! - INDEX.get(b)!
  const roots = researchList
    .filter((entry) => entry.track === track && parentOf(entry.id) === null)
    .map((entry) => entry.id)
    .toSorted(order)

  /* A tree keeps its shape: the first item an item leads to continues its row, and each other one
     drops to a row of its own. The spans are the cells its icons and lines use on each row. */
  const shapeOf = (root: ResearchId) => {
    const rows = new Map<ResearchId, number>()
    const spans: Array<readonly [number, Span]> = []
    const place = (id: ResearchId, row: number): number => {
      rows.set(id, row)
      const col = firstCol(id)
      spans.push([row, [col, col]])
      let next = row
      for (const [index, kid] of (KIDS.get(id) ?? []).toSorted(order).entries()) {
        const at = index === 0 ? row : next
        for (let line = row + 1; line < at; line++) spans.push([line, [col + 0.5, col + 0.5]])
        spans.push([at, [index === 0 ? col : col + 0.5, firstCol(kid)]])
        next = place(kid, at)
      }
      return Math.max(next, row + 1)
    }
    return { rows, spans, height: place(root, 0) }
  }

  const trees = roots.filter((id) => KIDS.has(id))
  const loose = roots.filter((id) => !KIDS.has(id))
  for (const root of trees) {
    const shape = shapeOf(root)
    let top = 0
    while (!shape.spans.every(([row, span]) => clear(top + row, span))) top++
    for (const [row, span] of shape.spans) take(top + row, span)
    for (const [id, row] of shape.rows) CELLS.set(id, { col: firstCol(id), row: top + row })
  }
  /* An item with no line in its track takes the first free cell of its Era, top row first. An item
     that another item of its Era needs stays in its own column, so that item stays right of it. */
  for (const id of loose) {
    const from = firstCol(id)
    const to = tailOf(id) > 0 ? from : lastCol(id)
    let cell: Cell | null = null
    for (let row = 0; cell === null; row++)
      for (let col = from; col <= to && cell === null; col++)
        if (clear(row, [col, col])) cell = { col, row }
    take(cell.row, [cell.col, cell.col])
    CELLS.set(id, cell)
  }
  ROWS.set(track, Math.max(1, ...[...taken.keys()].map((row) => row + 1)))
}

/* A track shows only the columns it uses, so no line crosses an empty Era. */
const DENSE = new Map<ResearchTrack, ReadonlyMap<number, number>>()
for (const track of TRACKS) {
  const used = new Set(
    researchList.filter((entry) => entry.track === track).map((entry) => CELLS.get(entry.id)!.col),
  )
  DENSE.set(track, new Map([...used].toSorted((a, b) => a - b).map((col, index) => [col, index])))
}

export const areaTracks = TRACKS

/* Every item in reading order: by track, then by row, then by column. */
export const areaOrder: ReadonlyArray<ResearchId> = TRACKS.flatMap((track) =>
  researchList
    .filter((entry) => entry.track === track)
    .map((entry) => entry.id)
    .toSorted(
      (a, b) => CELLS.get(a)!.row - CELLS.get(b)!.row || CELLS.get(a)!.col - CELLS.get(b)!.col,
    ),
)

export const cellOf = (id: ResearchId): Cell => CELLS.get(id)!

const chains = new Map<ResearchId, ReadonlySet<ResearchId>>()
/* The focused item's chain: everything it needs, however far back, and what it leads to next. */
export const chainOf = (focus: ResearchId): ReadonlySet<ResearchId> => {
  const made = chains.get(focus)
  if (made) return made
  const chain = new Set<ResearchId>([focus])
  const back = (id: ResearchId): void => {
    for (const need of RESEARCH[id].requires)
      if (!chain.has(need)) {
        chain.add(need)
        back(need)
      }
  }
  back(focus)
  for (const next of LEADS.get(focus) ?? []) chain.add(next)
  chains.set(focus, chain)
  return chain
}

/* The lines of the focused item's chain, as `from>to` keys. */
export const chainEdges = (focus: ResearchId): ReadonlySet<string> => {
  const edges = new Set<string>()
  const chain = chainOf(focus)
  for (const id of chain) {
    if (LEADS.get(focus)?.includes(id)) {
      edges.add(`${focus}>${id}`)
      continue
    }
    for (const need of RESEARCH[id].requires) edges.add(`${need}>${id}`)
  }
  return edges
}

type Point = readonly [number, number]

/* A line of straight runs with rounded corners. */
const routed = (points: ReadonlyArray<Point>, radius: number): string => {
  const path = points.filter(
    (point, index) =>
      index === 0 || point[0] !== points[index - 1]![0] || point[1] !== points[index - 1]![1],
  )
  let d = `M${path[0]![0]} ${path[0]![1]}`
  for (let index = 1; index < path.length; index++) {
    const [x, y] = path[index]!
    const next = path[index + 1]
    if (!next) {
      d += ` L${x} ${y}`
      continue
    }
    const [px, py] = path[index - 1]!
    const r = Math.min(
      radius,
      Math.hypot(x - px, y - py) / 2,
      Math.hypot(next[0] - x, next[1] - y) / 2,
    )
    const ax = x - Math.sign(x - px) * r
    const ay = y - Math.sign(y - py) * r
    const bx = x + Math.sign(next[0] - x) * r
    const by = y + Math.sign(next[1] - y) * r
    d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`
  }
  return d
}

/* A cell is wide enough for the longest word of a name in every locale, so no name breaks inside a
   word. The name is 20 narrower than its cell, which keeps it clear of the lines between cells. */
const SIZES = {
  wide: { cellW: 124, cellH: 78, head: 14, padX: 12, padBottom: 14, edge: 12, lane: 7 },
  compact: { cellW: 112, cellH: 74, head: 10, padX: 6, padBottom: 10, edge: 8, lane: 5 },
}
/* The icon keeps its size when the text grows. */
const ICON = 30

/* A track taller than this many rows wraps onto a second shelf to the right of the first, with
   its own Eras, so the tree grows sideways and stays as tall as the window. */
const SHELF_ROWS = 10
const SHELF_GAP = 24

/* The row a track wraps at: a row no line crosses, as near the middle as it can be. */
const wrapOf = (track: ResearchTrack): number | null => {
  const rows = ROWS.get(track)!
  if (rows <= SHELF_ROWS) return null
  const ids = researchList.filter((entry) => entry.track === track).map((entry) => entry.id)
  const clean = (row: number): boolean =>
    ids.every((id) => {
      const parent = parentOf(id)
      return parent === null || cellOf(id).row < row || cellOf(parent).row >= row
    })
  const cuts = Array.from({ length: rows - 1 }, (_, index) => index + 1).filter(clean)
  return cuts.toSorted((a, b) => Math.max(a, rows - a) - Math.max(b, rows - b))[0] ?? null
}

const build = ({ track, compact, scale }: AreasInput): Areas => {
  const size = compact ? SIZES.compact : SIZES.wide
  const cellW = size.cellW * scale
  const cellH = size.cellH * scale
  const head = size.head * scale
  const dense = DENSE.get(track)!
  const left = size.edge + size.padX
  const wrap = compact ? null : wrapOf(track)
  const shelfOf = (id: ResearchId): number => (wrap !== null && cellOf(id).row >= wrap ? 1 : 0)
  const shelves = wrap === null ? 1 : 2
  const ids = researchList.filter((entry) => entry.track === track).map((entry) => entry.id)
  /* Each shelf shows only the columns its own items use, so the second one does not start with an
     empty Era. */
  const shelfCols = Array.from({ length: shelves }, (_, shelf) =>
    wrap === null
      ? dense
      : new Map(
          [...new Set(ids.filter((id) => shelfOf(id) === shelf).map((id) => cellOf(id).col))]
            .toSorted((a, b) => a - b)
            .map((col, index) => [col, index] as const),
        ),
  )
  const shelfX = shelfCols.map((_, shelf) =>
    shelfCols
      .slice(0, shelf)
      .reduce((sum, cols) => sum + cols.size * cellW + SHELF_GAP * scale, left),
  )
  const spots = new Map<ResearchId, Spot>()
  for (const id of ids) {
    const cell = cellOf(id)
    const shelf = shelfOf(id)
    const col = shelfCols[shelf]!.get(cell.col)!
    const row = cell.row - shelf * (wrap ?? 0)
    spots.set(id, {
      entry: RESEARCH[id],
      col,
      row,
      x: shelfX[shelf]! + col * cellW + cellW / 2,
      y: head + row * cellH + ICON / 2 + 4 * scale,
    })
  }
  const rows = wrap === null ? ROWS.get(track)! : Math.max(wrap, ROWS.get(track)! - wrap)
  const reach = ICON / 2 + 5
  const rails: Array<Rail> = []
  for (const [id, to] of spots) {
    const parent = parentOf(id)
    if (!parent) continue
    const from = spots.get(parent)!
    /* The line down to the items below the first one runs left of the middle of the gap, so a
       link, which runs right of it, never lies on top of it. */
    const bus = from.x + cellW / 2 - size.lane * scale
    rails.push({
      key: `${parent}>${id}`,
      from: parent,
      to: id,
      d: routed(
        [
          [from.x + reach, from.y],
          [bus, from.y],
          [bus, to.y],
          [to.x - reach, to.y],
        ],
        8 * scale,
      ),
    })
  }
  return {
    track,
    width: shelfX[shelves - 1]! + shelfCols[shelves - 1]!.size * cellW + left,
    height: head + rows * cellH + size.padBottom,
    cell: { w: cellW, h: cellH },
    icon: ICON,
    head,
    edge: size.edge,
    columns: shelfCols.flatMap((dense, shelf) =>
      ERAS.flatMap((era, index) => {
        const cols = [...dense]
          .filter(([col]) => col >= BASE[index]! && col < BASE[index]! + SPAN[index]!)
          .map(([, at]) => at)
        return cols.length === 0
          ? []
          : [{ era, x: shelfX[shelf]! + Math.min(...cols) * cellW, w: cols.length * cellW }]
      }),
    ),
    spots,
    rails,
  }
}

const built = new Map<string, Areas>()
export const researchAreas = (input: AreasInput): Areas => {
  const key = `${input.track}:${input.compact}:${input.scale}`
  const made = built.get(key)
  if (made) return made
  const layout = build(input)
  built.set(key, layout)
  return layout
}

const linked = new Map<string, ReadonlyArray<Link>>()
/* The focused chain's lines in this track that are not rails: a second prerequisite in the same
   track. A link leaves its item to the right, runs in the gaps between cells, and
   enters the item that needs it from the left. */
export const researchLinks = (input: AreasInput, focus: ResearchId): ReadonlyArray<Link> => {
  const key = `${input.track}:${input.compact}:${input.scale}:${focus}`
  const made = linked.get(key)
  if (made) return made
  const { spots, cell, icon } = researchAreas(input)
  const { scale } = input
  const side = (input.compact ? SIZES.compact : SIZES.wide).lane * scale
  const reach = icon / 2 + 5
  const links: Array<Link> = []
  for (const edge of chainEdges(focus)) {
    const [need, id] = edge.split('>') as [ResearchId, ResearchId]
    if (parentOf(id) === need) continue
    const from = spots.get(need)
    const to = spots.get(id)
    if (!from || !to) continue
    const out = from.x + cell.w / 2 + side
    const into = to.x - cell.w / 2 + side
    /* The free strip above the item's row, or below it when the link comes from below. */
    const above = to.y - icon / 2 - 6 * scale
    const lane = from.y <= to.y ? above : above + cell.h
    const tip = to.x - reach
    links.push({
      key: edge,
      d: routed(
        out === into
          ? [
              [from.x + reach, from.y],
              [out, from.y],
              [out, to.y],
              [tip - 4 * scale, to.y],
            ]
          : [
              [from.x + reach, from.y],
              [out, from.y],
              [out, lane],
              [into, lane],
              [into, to.y],
              [tip - 4 * scale, to.y],
            ],
        8 * scale,
      ),
      head: `M${tip + 1} ${to.y} l${-7 * scale} ${-4 * scale} v${8 * scale} Z`,
    })
  }
  linked.set(key, links)
  return links
}
