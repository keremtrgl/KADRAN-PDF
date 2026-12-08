// The first screen: what is about to happen, by the mode the setup found.
import { useTranslation } from 'react-i18next'
import type { InstalledInfo, ProductInfo, SetupMode } from '../api'
import { Heading } from '../parts'

export interface WelcomeProps {
  mode: SetupMode
  product: ProductInfo
  installed: InstalledInfo | null
}

export function Welcome({ mode, product, installed }: WelcomeProps): React.JSX.Element {
  const { t } = useTranslation()
  const text = mode === 'update' || mode === 'reinstall' || mode === 'downgrade' ? mode : 'install'
  return (
    <>
      <Heading>{t('installer.welcome.title')}</Heading>
      <p className="setup-text">
        {t(`installer.welcome.${text}`, { version: product.version, old: installed?.version ?? '', new: product.version })}
      </p>
    </>
  )
}
