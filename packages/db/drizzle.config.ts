import { existsSync } from 'node:fs'

import type { Config } from 'drizzle-kit'

// Load env from the internal app's .env files (shared DATABASE_URL). A
// variable already set (by the shell or an earlier file) is never overwritten.
for (const file of [
  '../../apps/internal/.env.local',
  '../../apps/internal/.env',
]) {
  if (existsSync(file)) process.loadEnvFile(file)
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set')
}

export default {
  schema: './src/schema.ts',
  out: './drizzle/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
} satisfies Config
