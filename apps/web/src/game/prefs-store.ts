import { Option, Schema } from 'effect'
import { parsePrefs, Prefs } from './prefs-schema.ts'
import { PREFS_KEY, readStored } from './storage.ts'

/* The splash reads this before the title page loads, so it keeps the save index,
   the founder, and the session machines out of the first load. */
export const loadPrefs = (): Prefs => {
  const stored = readStored(PREFS_KEY)
  const fallback = () => Schema.decodeSync(Prefs)({})
  return stored === null ? fallback() : Option.getOrElse(parsePrefs(stored), fallback)
}
