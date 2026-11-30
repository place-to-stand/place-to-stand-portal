import base from './playwright.config'
const strip = (u: any) => {
  const { channel, ...rest } = u ?? {}
  return {
    ...rest,
    launchOptions: { executablePath: '/opt/pw-browsers/chromium' },
  }
}
export default {
  ...base,
  use: strip(base.use),
  projects: base.projects!.map(p => ({ ...p, use: strip(p.use) })),
}
