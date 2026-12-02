/**
 * Installs the lefthook git hooks (lefthook.yml). Run by `npm install`
 * through the root `prepare` script; lefthook's own install script is off in
 * `allowScripts` so this is the one place that does it.
 *
 * Skipped in CI and outside a git checkout (Vercel builds have no .git).
 * Clones made while we used husky point git's core.hooksPath at .husky/_,
 * which lefthook refuses to install over, so that setting is cleared first.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const isOn = value => Boolean(value) && value !== '0' && value !== 'false'

if (isOn(process.env.CI) || !existsSync(join(root, '.git'))) process.exit(0)

const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })

if (git('config', '--get', 'core.hooksPath').stdout.trim() === '.husky/_') {
  git('config', '--unset', 'core.hooksPath')
  rmSync(join(root, '.husky'), { recursive: true, force: true })
}

// Through node, so it also works on Windows (.bin/lefthook is a shell script).
const lefthook = join(root, 'node_modules', 'lefthook', 'bin', 'index.js')
const result = existsSync(lefthook)
  ? spawnSync(process.execPath, [lefthook, 'install'], {
      cwd: root,
      stdio: 'inherit',
    })
  : { status: 1 }
if (result.status !== 0) {
  console.warn(
    'Could not install the git hooks. Run `npx lefthook install --reset-hooks-path`.'
  )
}
