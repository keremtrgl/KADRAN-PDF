// Opt-in permission denial: a session that asks for the camera, location,
// notifications, a USB device or anything else is told no. UDF and e-Belge
// call these; `crashReporter` and `autoUpdater` are simply never started.
// Kadran PDF calls denyAllPermissions too (src/main/offline.ts).
//
// This also refuses `clipboard-sanitized-write` and `fullscreen`, so
// `navigator.clipboard.writeText` and `requestFullscreen` fail in the
// renderer: copy through main's `clipboard` over IPC instead. Display capture
// (`setDisplayMediaRequestHandler`), Bluetooth pairing and the
// `select-*-device` events are left at Electron's defaults here, which pick
// the first device: an offline app cancels the `select-*` events itself
// (packages/README.md, "Add an app" step 9).
import type { Session } from 'electron'

/** Every permission request, permission check and device question answers false. */
export function denyAllPermissions(
  ses: Pick<
    Session,
    'setPermissionRequestHandler' | 'setPermissionCheckHandler' | 'setDevicePermissionHandler'
  >
): void {
  ses.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  ses.setPermissionCheckHandler(() => false)
  ses.setDevicePermissionHandler(() => false)
}
