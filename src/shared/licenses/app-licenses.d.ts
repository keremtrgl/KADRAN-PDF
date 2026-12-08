// The module scripts/collect-app-licenses.mjs serves as the renderer is built.
declare module 'virtual:app-licenses' {
  const licenses: import('./index').AppLicenses
  export default licenses
}
