import { splash as en } from './en.ts'
import { splash as es } from './es.ts'
import { splash as fr } from './fr.ts'
import { splash as ja } from './ja.ts'
import { splash as zhCN } from './zh-CN.ts'
import type { Locale } from '../index.ts'

/* The badge splash paints before the game's copy loads. Its own five words keep
   the catalog and the message tree off the first load. */
const words: Record<Locale, typeof en> = { en, es, fr, ja, 'zh-CN': zhCN }

export const splashWords = (locale: Locale): typeof en => words[locale] ?? en
