import type { CaptureResult } from 'posthog-js'

const TOKEN = import.meta.env.VITE_POSTHOG_KEY
const FORCED =
  typeof window === 'undefined'
    ? null
    : new URLSearchParams(window.location.search).get('analytics')

const MAX_EVENTS = 300
let sent = 0

const beforeSend = (event: CaptureResult | null): CaptureResult | null => {
  if (event === null || FORCED === 'off') return null
  if (!import.meta.env.PROD && FORCED === null) return null
  if (sent >= MAX_EVENTS) return null
  sent += 1
  return { ...event, properties: { ...event.properties, app_surface: 'wiki' } }
}

export const startAnalytics = (): void => {
  if (TOKEN === undefined || TOKEN === '' || typeof window === 'undefined') return
  void import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(TOKEN, {
        api_host: 'https://us.i.posthog.com',
        ui_host: 'https://us.posthog.com',
        defaults: '2026-08-30',
        autocapture: false,
        capture_pageview: 'history_change',
        capture_pageleave: true,
        person_profiles: 'identified_only',
        persistence: 'localStorage',
        opt_out_useragent_filter: !import.meta.env.PROD,
        respect_dnt: true,
        disable_session_recording: true,
        advanced_disable_flags: true,
        before_send: beforeSend,
      })
      posthog.register({ app_surface: 'wiki' })
    })
    .catch(() => {})
}

export const captureFeedback = (path: string, helpful: boolean): void => {
  if (TOKEN === undefined || TOKEN === '' || typeof window === 'undefined') return
  void import('posthog-js')
    .then(({ default: posthog }) => posthog.capture('wiki_page_feedback', { path, helpful }))
    .catch(() => {})
}
