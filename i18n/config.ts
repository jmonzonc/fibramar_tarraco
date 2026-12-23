export const locales = ['es', 'ca', 'en', 'ru', 'ar'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'es';

export const localeNames: Record<Locale, string> = {
  es: 'Español',
  ca: 'Català',
  en: 'English',
  ru: 'Русский',
  ar: 'العربية',
};

export const dirOf = (locale: string) => (locale === 'ar' ? 'rtl' : 'ltr');
