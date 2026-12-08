// Settings, About: the program's version, its licence (AGPL-3.0, in full),
// and the third-party components with theirs.
// The licence texts are loaded when the tab is shown (shared/licenses), so
// neither the app's start nor the settings dialog carries them. It holds
// no settings, so it has no "Restore defaults".
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BRAND } from '../../shared/brand'
import type { Api } from '../../shared/ipc'
import { loadLicenses, type AppLicenses } from '../../shared/licenses'
import { AboutPanel } from '../../shared/ui/AboutPanel'

/** What was loaded; null for a part that could not be. */
interface Loaded {
  version: string | null
  licenses: AppLicenses | null
}

export function AboutTab({ api }: { api: Pick<Api, 'getVersion'> }): React.JSX.Element {
  const { t } = useTranslation()
  const [about, setAbout] = useState<Loaded | null>(null)

  useEffect(() => {
    let live = true
    void Promise.allSettled([api.getVersion(), loadLicenses()]).then(([version, licenses]) => {
      for (const part of [version, licenses]) {
        if (part.status === 'rejected') console.error('The About page could not be loaded:', part.reason)
      }
      if (!live) return
      setAbout({
        version: version.status === 'fulfilled' ? version.value : null,
        licenses: licenses.status === 'fulfilled' ? licenses.value : null
      })
    })
    return () => {
      live = false
    }
  }, [api])

  if (!about) return <div className="settings-tab" aria-busy="true" />
  if (about.version === null || about.licenses === null) {
    // The version alone when only the licence texts failed; one line saying what failed.
    return (
      <div className="ui-about">
        {about.version !== null && (
          <>
            <h3 className="ui-about-name">{BRAND.productName}</h3>
            <p className="ui-about-version">
              {t('about.version')} {about.version}
            </p>
          </>
        )}
        <p className="page-dialog-problem" role="alert">
          {t(about.version === null ? 'about.loadFailed' : 'about.licensesFailed')}
        </p>
      </div>
    )
  }
  return (
    <AboutPanel
      name={BRAND.productName}
      version={about.version}
      license={about.licenses.program.text}
      components={about.licenses.components}
      labels={{
        version: t('about.version'),
        license: t('about.license', { license: about.licenses.program.license }),
        sourceCode: t('about.sourceCode'),
        components: t('about.components'),
        componentLicense: t('about.componentLicense'),
        website: t('about.website'),
        licenseText: (name) => t('about.licenseText', { name }),
        noText: t('about.noText')
      }}
    />
  )
}
