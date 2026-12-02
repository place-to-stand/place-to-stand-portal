/**
 * `npm run dev:prod`: the dev server against production settings.
 * .env.prod wins over .env.local, and both win over the shell, so a variable
 * exported in your terminal can't quietly mix local values into a "prod" run
 * (Node's --env-file would let the shell win). Fails if .env.prod is missing.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parseEnv } from 'node:util'

if (!existsSync('.env.prod')) {
  console.error('.env.prod not found in apps/internal.')
  process.exit(1)
}

const read = file =>
  existsSync(file)
    ? parseEnv(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    : {}
const env = { ...process.env, ...read('.env.local'), ...read('.env.prod') }

const next = createRequire(import.meta.url).resolve('next/dist/bin/next')
const child = spawn(process.execPath, [next, 'dev', '--turbopack'], {
  env,
  stdio: 'inherit',
})
child.on('exit', code => process.exit(code ?? 1))
