import { useMemo } from 'react'
import { useTranslation as useReactI18nextTranslation } from 'react-i18next'

export type SimpleTFunction = (key: string | string[], options?: Record<string, unknown>) => string

interface I18nService {
  t: SimpleTFunction
  changeLanguage: (lang: string) => Promise<void>
  language: string
}

export function useTranslation(): I18nService {
  const { t, i18n } = useReactI18nextTranslation()

  // Stable until the language changes: consumers use `t` in memo/effect dependencies.
  return useMemo(
    () => ({
      t: (key, options) => t(key, options),
      changeLanguage: async (lang: string) => {
        if (i18n.language !== lang) {
          await i18n.changeLanguage(lang)
        }
      },
      language: i18n.language,
    }),
    [t, i18n, i18n.language]
  )
}
