import { beforeAll, describe, expect, test } from 'vitest'
import { CHALLENGES } from '@quorum/simulation/challenges'
import { GLOSSARY, RESEARCH } from '@quorum/simulation/catalog'
import { componentUrl, glossaryUrl } from '../platform/analytics.ts'
import { copyIn, loadLocale } from './messages.ts'
import { changeIn, nameIn } from './refusal.ts'
import { supportedLocales } from './index.ts'

beforeAll(async () => {
  await Promise.all(supportedLocales.map(({ value }) => loadLocale(value)))
})

describe('typed copy', () => {
  test('English catalog copy is the Simulation table text, not a second copy', () => {
    const english = copyIn('en').catalog
    expect(english.research.stripe.name).toBe(RESEARCH.stripe.name)
    expect(english.glossary['annotation']!.term).toBe(
      GLOSSARY.find(({ id }) => id === 'annotation')!.term,
    )
  })

  test.each(supportedLocales.map(({ value }) => value))(
    'every Glossary entry and Challenge has %s copy',
    (locale) => {
      const { catalog } = copyIn(locale)
      for (const { id } of GLOSSARY)
        expect(catalog.glossary[id]?.term, `glossary ${id}`).toBeTruthy()
      for (const { id } of CHALLENGES)
        expect(catalog.challenges[id]?.name, `challenge ${id}`).toBeTruthy()
    },
  )

  test('a parameterised message fills its values in each language', () => {
    expect(copyIn('en').hud.roundAtUsers('Seed', '5.00k')).toBe('Seed round at 5.00k users')
    expect(copyIn('fr').hud.roundAtUsers('Seed', '5.00k')).toContain('5.00k')
    expect(copyIn('zh-CN').hud.roundAtUsers('Seed', '5.00k')).toContain('5.00k')
  })
})

describe('Design change labels', () => {
  const english = copyIn('en').changes

  test('a stored English label reads in Spanish and French, with its names translated', () => {
    const lever = english.leverRaised(copyIn('en').catalog.kinds.search.label)
    expect(changeIn(copyIn('es'), lever)).toBe(
      `Subiste la palanca ${copyIn('es').catalog.kinds.search.label}`,
    )
    expect(changeIn(copyIn('fr'), lever)).toBe(
      `Levier ${copyIn('fr').catalog.kinds.search.label} augmenté`,
    )
    expect(changeIn(copyIn('es'), english.policyCleared(english.policies.hire))).toBe(
      'Desactivaste la política contratación',
    )
    expect(
      changeIn(copyIn('es'), english.topology(copyIn('en').inspectorDatabase.singlePrimary)),
    ).toBe('Topología: Primario único')
    expect(changeIn(copyIn('es'), english.toggles.stickyOn)).toBe('Sesiones sticky activadas')
    expect(changeIn(copyIn('fr'), english.toggles.stickyOn)).toBe('Sessions persistantes activées')
  })

  test('English, and a label the table does not know, stay as written', () => {
    expect(changeIn(copyIn('en'), english.toggles.gzipOn)).toBe('Gzip on')
    expect(changeIn(copyIn('es'), 'Reordered the backlog')).toBe('Reordered the backlog')
  })

  test.each(supportedLocales.map(({ value }) => value))(
    'every toggle label has %s copy',
    (locale) => {
      const t = copyIn(locale)
      for (const [id, text] of Object.entries(english.toggles)) {
        const shown = changeIn(t, text)
        expect(shown, id).toBe((t.changes.toggles as Record<string, string>)[id])
        if (locale !== 'en') expect(shown, id).not.toBe(text)
      }
    },
  )
})

describe('board card text', () => {
  test('a card row name and a fixed row value read in the chosen language', () => {
    expect(nameIn(copyIn('ja'), 'Inbound')).toBe('流入')
    expect(nameIn(copyIn('fr'), 'under attack')).toBe('attaqué')
    expect(nameIn(copyIn('es'), 'Users')).toBe(copyIn('es').catalog.components.users.name)
  })
})

describe('wiki links', () => {
  test('a translated game opens the wiki page in its language, and every other language the English one', () => {
    expect(glossaryUrl('apdex', 'es')).toBe('https://wiki.playquorum.dev/es/glossary/apdex')
    expect(glossaryUrl('apdex', 'ja')).toBe('https://wiki.playquorum.dev/ja/glossary/apdex')
    expect(glossaryUrl('apdex', 'en')).toBe('https://wiki.playquorum.dev/glossary/apdex')
    expect(glossaryUrl('apdex', 'fr')).toBe('https://wiki.playquorum.dev/glossary/apdex')
    expect(glossaryUrl('apdex')).toBe('https://wiki.playquorum.dev/glossary/apdex')
  })

  test('a component opens the wiki page in the game language, and every other language the English one', () => {
    expect(componentUrl('cache', 'es')).toBe('https://wiki.playquorum.dev/es/components/cache')
    expect(componentUrl('cache', 'ja')).toBe('https://wiki.playquorum.dev/ja/components/cache')
    expect(componentUrl('cache', 'en')).toBe('https://wiki.playquorum.dev/components/cache')
    expect(componentUrl('cache', 'fr')).toBe('https://wiki.playquorum.dev/components/cache')
    expect(componentUrl('cache', 'zh-CN')).toBe('https://wiki.playquorum.dev/components/cache')
  })
})
