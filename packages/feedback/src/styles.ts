import type { FeedbackTheme } from './types'

const LIGHT = {
  accent: '#171717',
  accentText: '#fafafa',
  background: '#ffffff',
  text: '#171717',
  muted: '#525252',
  border: '#d4d4d4',
  pen: '#e11d48',
}

const DARK = {
  accent: '#fafafa',
  accentText: '#171717',
  background: '#171717',
  text: '#fafafa',
  muted: '#a3a3a3',
  border: '#404040',
  pen: '#fb7185',
}

const vars = (colours: typeof LIGHT) =>
  Object.entries(colours)
    .map(([key, value]) => `--fb-${key}: ${value};`)
    .join(' ')

/** The theme a site passed, as CSS custom properties on the widget's root. */
export function themeStyle(
  theme: FeedbackTheme | undefined
): Record<string, string> | undefined {
  if (!theme) return undefined
  return Object.fromEntries(
    Object.entries(theme)
      .filter(([, value]) => typeof value === 'string' && value.length > 0)
      .map(([key, value]) => [`--fb-${key}`, String(value)])
  )
}

/**
 * The widget's own styles. It lives in a shadow root, so the page's CSS
 * can't reach in and these can't leak out.
 */
export const WIDGET_CSS = `
:host { all: initial; }
.root {
  ${vars(LIGHT)}
  --fb-radius: 10px;
  --fb-font: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  font-family: var(--fb-font);
  font-size: 14px;
  line-height: 1.45;
  color: var(--fb-text);
  -webkit-font-smoothing: antialiased;
}
.root[data-scheme='dark'] { ${vars(DARK)} }
@media (prefers-color-scheme: dark) {
  .root[data-scheme='auto'] { ${vars(DARK)} }
}
.root *, .root *::before, .root *::after { box-sizing: border-box; }
.root[data-hidden] { visibility: hidden; }
.layer {
  position: fixed; inset: 0; width: 100%; height: 100%;
  max-width: none; max-height: none; margin: 0; padding: 0; border: 0;
  background: transparent; color: inherit; overflow: visible;
}
.layer::backdrop { background: transparent; }

button { font: inherit; color: inherit; cursor: pointer; }
button:disabled { cursor: default; opacity: 0.55; }
:focus-visible { outline: 2px solid var(--fb-accent); outline-offset: 2px; }

.trigger {
  position: fixed; bottom: 20px; z-index: 2147483000;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 16px; border: 0; border-radius: 999px;
  background: var(--fb-accent); color: var(--fb-accentText);
  font-weight: 600; box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
}
.trigger[data-side='right'], .panel[data-side='right'] { right: 20px; }
.trigger[data-side='left'], .panel[data-side='left'] { left: 20px; }

.panel {
  position: fixed; bottom: 20px; z-index: 2147483001;
  width: min(380px, calc(100vw - 32px));
  max-height: calc(100vh - 40px); overflow-y: auto;
  display: flex; flex-direction: column; gap: 16px; padding: 20px;
  background: var(--fb-background); border: 1px solid var(--fb-border);
  border-radius: var(--fb-radius); box-shadow: 0 16px 48px rgb(0 0 0 / 0.24);
}
@media (max-width: 480px) {
  .panel { left: 16px; right: 16px; bottom: 16px; width: auto; }
}
.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.title { margin: 0; font-size: 16px; font-weight: 600; }
.icon-button {
  display: inline-grid; place-items: center; width: 32px; height: 32px;
  border: 0; border-radius: 8px; background: transparent; color: var(--fb-muted);
}
.icon-button:hover { color: var(--fb-text); background: color-mix(in srgb, var(--fb-text) 8%, transparent); }

.types { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.type {
  padding: 8px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius);
  background: transparent; font-weight: 500;
}
.type[aria-pressed='true'] {
  background: var(--fb-accent); color: var(--fb-accentText); border-color: var(--fb-accent);
}

.field { display: flex; flex-direction: column; gap: 6px; }
.label { font-weight: 500; }
.optional { color: var(--fb-muted); font-weight: 400; }
.input, .textarea {
  width: 100%; padding: 9px 11px; font: inherit; color: var(--fb-text);
  background: var(--fb-background); border: 1px solid var(--fb-border);
  border-radius: var(--fb-radius);
}
.textarea { min-height: 96px; resize: vertical; }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.honeypot { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }

.shot { display: flex; flex-direction: column; gap: 8px; }
.thumb {
  display: block; width: 100%; padding: 0; overflow: hidden;
  border: 1px solid var(--fb-border); border-radius: var(--fb-radius); background: transparent;
}
.thumb img { display: block; width: 100%; height: auto; }
.links { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.link {
  padding: 0; border: 0; background: transparent; color: var(--fb-text);
  text-decoration: underline; text-underline-offset: 3px;
}
.hint { margin: 0; color: var(--fb-muted); font-size: 13px; }
.error { margin: 0; color: var(--fb-pen); font-size: 13px; }

.primary, .secondary {
  padding: 10px 16px; border-radius: var(--fb-radius); font-weight: 600;
}
.primary { border: 0; background: var(--fb-accent); color: var(--fb-accentText); }
.secondary { border: 1px solid var(--fb-border); background: transparent; }
.actions { display: flex; justify-content: flex-end; gap: 8px; }

.editor {
  position: fixed; inset: 0; z-index: 2147483002;
  display: flex; flex-direction: column;
  background: rgb(0 0 0 / 0.82);
}
.toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  padding: 10px 16px; background: var(--fb-background);
  border-bottom: 1px solid var(--fb-border);
}
.tool {
  display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px;
  border: 1px solid var(--fb-border); border-radius: var(--fb-radius); background: transparent;
}
.tool[aria-pressed='true'] { background: var(--fb-accent); color: var(--fb-accentText); border-color: var(--fb-accent); }
.spacer { flex: 1; }
.stage { position: relative; flex: 1; display: grid; place-items: center; padding: 16px; overflow: hidden; }
.canvas-wrap { position: relative; line-height: 0; }
.canvas-wrap canvas { max-width: 100%; max-height: 100%; touch-action: none; cursor: crosshair; }
.note-input {
  position: absolute; min-width: 160px; padding: 6px 8px; font: inherit;
  color: #fff; background: var(--fb-pen); border: 0; border-radius: 6px;
}
.thanks { display: flex; flex-direction: column; gap: 8px; }
`
