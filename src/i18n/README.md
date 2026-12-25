# Translations

i18next with one folder per language in `src/i18n/locales`. English is the
source, ships inside the app and fills every gap. Every other language is its
own chunk, loaded when it is used.

- `config.js`: i18next and moment setup
- `resources.js`: loads the locale files
- `storedLanguage.js`: the language picked in Settings
- `STYLE_GUIDE.md`: voice, terms and rules for translators

## Writing strings

```jsx
const { t } = useTranslation('chores')

t('actions.bulk.movedMessage', { count, name })
```

- Add new text to `locales/en` only. Leave other languages alone: a missing key
  falls back to English and shows up as work to do, pasted English does not.
- Translate whole sentences. Never build one from pieces or add an "s": word
  order and endings differ per language.
- Anything with a number needs `_one` and `_other` in English, and `count`.
- If the meaning of a text changes, give it a new key so old translations of
  the old meaning are not shown.
- Show dates with `fmt` from `useLocalization()`, which follows the format picked
  in Settings. For a short "24 Dec" or "December 2026" use `formatIntl` from
  `src/utils/IntlFormat.js`. Never write a pattern such as `'MMM D'`: the order
  differs per language.
- Outside React use `i18n.t('namespace:key')`, and call it when the text is
  needed, not when the file loads.

## Translating

Translations live in Git and change through pull requests.

1. Read `STYLE_GUIDE.md`.
2. See what is missing: `node scripts/i18n/i18n-find-missing.mjs --lang=pl`.
   Half-translated plurals come first (`i18n-verify.mjs --lang=pl --plurals`),
   because they mix two languages in one list.
3. Edit `locales/pl/*.json`. To add many strings at once, put them in a file and
   run `node scripts/i18n/i18n-apply-translations.mjs file.json`, which keeps the
   key order.
4. Run `npm run dev`, switch the language in Settings and read your text on the
   screen where it appears.
5. Open a pull request for one language. A second fluent speaker approves it.
   Say so if a tool drafted any of it.

## Checks

| Command                                                 | What it does                                     |
| ------------------------------------------------------- | ------------------------------------------------ |
| `npm run lint:i18n`                                     | Missing keys, broken translations, coverage (CI) |
| `node scripts/i18n/i18n-verify.mjs --fix`               | Put keys back in English order                   |
| `node scripts/i18n/i18n-verify.mjs --lang=pl --plurals` | Plural forms a language still needs              |
| `node scripts/i18n/i18n-find-missing.mjs --lang=pl`     | What is left to translate                        |
| `node scripts/i18n/i18n-audit.mjs --orphans`            | English strings that may be unused               |
| `npm run audit:i18n:strings`                            | Text in components that skips translation        |

Pull requests also fail when they remove a translation, break a placeholder, or
leave a plural they touched incomplete.

## Adding a language

1. Add `locales/<code>` with the files you have translated.
2. Add it to `AVAILABLE_LANGUAGES` and `LANGUAGE_DEFAULTS` in
   `LocalizationContext.jsx`, and to `RTL_LANGUAGES` if it is right-to-left.
3. Import its moment locale in `config.js`.
