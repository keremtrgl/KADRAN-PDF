// The module scripts/main-texts.mjs serves as the main process is built.
declare module 'virtual:main-texts' {
  type Locale = typeof import('../shared/i18n/locales/en.json')
  export type MainTexts = Record<
    import('../shared/lang').Lang,
    {
      unsaved: Pick<Locale['unsaved'], 'notAnswering'>
      export: Pick<Locale['export'], 'splitOverwrite'>
      print: Pick<Locale['print'], 'fileName'>
      pages: Pick<Locale['pages'], 'saveError'>
      uninstall: Pick<Locale['uninstall'], 'notStarted'>
    }
  >
  const texts: MainTexts
  export default texts
}
