// Settings, Keyboard shortcuts: every command and the keys that run it,
// group by group, with the keys named as the user's language names them.
// Only shown: the keys cannot be changed, so there is nothing to reset.
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { SHORTCUT_GROUPS, SHORTCUTS, shortcutLabel } from '../shortcuts'

export function ShortcutsTab(): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="settings-tab">
      {SHORTCUT_GROUPS.map((group) => (
        <section key={group.id} className="settings-shortcuts">
          <h3 className="settings-heading">{t(`settings.shortcuts.groups.${group.id}`)}</h3>
          <table className="settings-shortcuts-table">
            <tbody>
              {group.commands.map((command) => (
                <tr key={command}>
                  <th scope="row">{t(`settings.shortcuts.commands.${command}`)}</th>
                  <td>
                    <ul className="settings-bindings">
                      {SHORTCUTS[command].map((binding) => (
                        <li key={binding}>
                          <kbd>
                            {shortcutLabel(binding, t).map((key, i) => (
                              <Fragment key={i}>
                                {i > 0 && '+'}
                                <kbd>{key}</kbd>
                              </Fragment>
                            ))}
                          </kbd>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}
