/**
 * Runtime translation for UI copy.
 *
 * The Arabic source text is the key: `tx('حفظ')` returns "Save" in English,
 * "Enregistrer" in French, "سجّل" in Tunisian derja, and the Arabic itself for
 * standard Arabic. Positional
 * placeholders `{0}`, `{1}` … are filled from the extra arguments, so word
 * order can differ between languages.
 *
 * Server messages (which are Arabic) are passed through `tx()` by the API
 * client, so they appear in the selected language too.
 *
 * Switching language re-mounts the routed UI (see App.tsx), so every `tx()`
 * call is re-evaluated, including toasts and lists built from constants.
 */
import en from './en.json'
import fr from './fr.json'
import tn from './tn.json'

export type I18nLocale = 'ar' | 'ar-TN' | 'en' | 'fr'

const dictionaries: Partial<Record<I18nLocale, Record<string, string>>> = {
  en: en as Record<string, string>,
  fr: fr as Record<string, string>,
  // Tunisian derja (ar-TN): same Arabic source keys, translated to everyday Tunisian
  'ar-TN': tn as Record<string, string>,
}

let current: I18nLocale = (() => {
  try {
    const stored = localStorage.getItem('ajjem_locale') as I18nLocale | null
    return stored && ['ar', 'ar-TN', 'en', 'fr'].includes(stored) ? stored : 'ar'
  } catch {
    return 'ar'
  }
})()

const missing = new Set<string>()

export function setI18nLocale(locale: I18nLocale) {
  current = locale
}

export function getI18nLocale(): I18nLocale {
  return current
}

function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

function fill(template: string, args: unknown[]) {
  if (!args.length) return template
  return template.replace(/\{(\d+)\}/g, (_m, i) => {
    const value = args[Number(i)]
    return value === undefined || value === null ? '' : String(value)
  })
}

/** Translate Arabic source text into the active locale. */
export function tx(source: string, ...args: unknown[]): string {
  if (typeof source !== 'string') return source as unknown as string
  const dict = dictionaries[current]
  if (!dict) return fill(source, args)

  const hit = dict[source] ?? dict[normalize(source)]
  if (hit !== undefined) return fill(hit, args)

  if (import.meta.env.DEV && /[؀-ۿ]/.test(source) && !missing.has(source)) {
    missing.add(source)
    console.debug(`[i18n:${current}] missing translation:`, source)
  }
  return fill(source, args)
}

/**
 * Translate a free-form server message. Tries the whole message first, then
 * the part before a colon (server errors sometimes append details).
 */
export function txServer(message: string): string {
  if (!message || current === 'ar') return message
  const whole = tx(message)
  if (whole !== message) return whole
  const idx = message.indexOf(':')
  if (idx > 0) {
    const head = tx(message.slice(0, idx).trim())
    if (head !== message.slice(0, idx).trim()) return `${head}: ${message.slice(idx + 1).trim()}`
  }
  return message
}
