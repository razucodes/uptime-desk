import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  ADMIN_TOKEN: z.string().min(16, 'must be at least 16 characters'),
  PORT: z.coerce.number().int().default(3200),
  // Tests turn the background scheduler off so they control when checks run.
  SCHEDULER: z.enum(['on', 'off']).default('on'),
})

export type Config = z.infer<typeof schema>

/** Read settings from the environment and stop at startup if one is wrong. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env)
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
