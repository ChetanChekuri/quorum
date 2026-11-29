import { DOMAdapter, Text } from 'pixi.js'

export const MONO = '"Geist Mono", ui-monospace, monospace'
export const SANS = '"Geist", ui-sans-serif, system-ui, sans-serif'

const fontOf = new WeakMap<Text, string>()

/* Widths come from a 2D context of our own: reading a label's width back from
   Pixi rebuilds its texture, which is slow on a crowded board. */
let measurer: CanvasRenderingContext2D | null = null
const widths = new Map<string, number>()

const widthOf = (text: string, font: string): number => {
  const key = `${font}\n${text}`
  const known = widths.get(key)
  if (known !== undefined) return known
  measurer ??= DOMAdapter.get().createCanvas(1, 1).getContext('2d') as CanvasRenderingContext2D
  measurer.font = font
  const width = measurer.measureText(text).width
  widths.set(key, width)
  return width
}

/* A label is cut where a line could break: around a run of spaces other than
   no-break ones, after a hyphen, or between two CJK characters. */
const SPACE = '[^\\S\\u00a0\\u202f]'
const CJK =
  '\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\p{scx=Hangul}\\u3000-\\u303f\\uff00-\\uffef'
const WORD = `[^\\s${CJK}]|[\\u00a0\\u202f]`
const BREAKS = new RegExp(`${SPACE}+|[${CJK}]|(?:(?!-)(?:${WORD}))*-+|(?:${WORD})+`, 'gu')

const shapes = new WeakMap<
  Text,
  Readonly<{
    text: string
    font: string
    width: number
    segments: readonly string[]
    widths: readonly number[]
  }>
>()

const shapeOf = (view: Text, text: string) => {
  const font = fontOf.get(view) ?? `500 12px ${SANS}`
  const known = shapes.get(view)
  if (known && known.text === text && known.font === font) return known
  const segments = text.trimStart().match(BREAKS) ?? []
  const shape = {
    text,
    font,
    segments,
    widths: segments.map((segment) => widthOf(segment, font)),
    width: widthOf(text, font),
  }
  shapes.set(view, shape)
  return shape
}

const fits = new WeakMap<
  Text,
  Readonly<{ text: string; room: number; fit: string; scale: number }>
>()

const MIN_LABEL_SCALE = 0.72
const LABEL_RESOLUTION = 2

export const fitText = (view: Text, text: string, room: number): void => {
  const last = fits.get(view)
  if (last?.text === text && last.room === room) {
    view.text = last.fit
    if (view.scale.x !== last.scale) view.scale.set(last.scale)
    return
  }
  const shape = shapeOf(view, text)
  const scale = shape.width > room ? Math.max(MIN_LABEL_SCALE, room / shape.width) : 1
  const budget = room / scale
  let fit = shape.text
  if (shape.width > budget) {
    const tail = widthOf('…', shape.font)
    let used = 0
    let kept = ''
    for (let index = 0; index < shape.segments.length; index += 1) {
      const width = shape.widths[index] ?? 0
      if (used + width + tail > budget) break
      used += width
      kept += shape.segments[index]
    }
    fit = budget > tail ? `${kept.trimEnd()}…` : ''
  }
  view.text = fit
  view.scale.set(scale)
  fits.set(view, { text, room, fit, scale })
}

export const label = (
  size: number,
  family: string,
  weight: '400' | '500' | '600' | '700' = '500',
) => {
  const view = new Text({
    text: '',
    style: { fontFamily: family, fontSize: size, fontWeight: weight, fill: 0x16233d },
    resolution: LABEL_RESOLUTION,
  })
  fontOf.set(view, `${weight} ${size}px ${family}`)
  return view
}
