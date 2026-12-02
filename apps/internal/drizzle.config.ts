import { existsSync } from 'node:fs'

import type { Config } from 'drizzle-kit'

// .env.local first; a variable already set (by the shell or an earlier file)
// is never overwritten.
for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file)
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set')
}

export default {
  schema: '../../packages/db/src/schema.ts',
  out: '../../packages/db/drizzle/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
} satisfies Config
