const KEY = 'quorum.wiki.missed'

export type Missed = Readonly<{ path: string; question: string }>

export const readMissed = (): ReadonlyArray<Missed> => {
  try {
    const stored: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]')
    return Array.isArray(stored)
      ? stored.filter(
          (entry): entry is Missed =>
            typeof entry?.path === 'string' && typeof entry?.question === 'string',
        )
      : []
  } catch {
    return []
  }
}

/** A wrong answer joins the review list; a right one takes the question off it. */
export const recordAnswer = (question: string, right: boolean): void => {
  const rest = readMissed().filter((entry) => entry.question !== question)
  const next = right ? rest : [...rest, { path: location.pathname, question }]
  globalThis.localStorage?.setItem(KEY, JSON.stringify(next))
}
