import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { db } from '@/db'
import { users, sessions, accounts, verifications } from '@/db/schema'

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'sqlite',
    schema: { user: users, session: sessions, account: accounts, verification: verifications },
  }),
  emailAndPassword: { enabled: true, disableSignUp: true },
  session: { expiresIn: 60 * 60 * 24 * 30 }, // 30 days
  advanced: {
    ipAddress: {
      // Cloudflare sets cf-connecting-ip on tunnel traffic, where x-forwarded-for
      // lists several hops. Internal traffic falls back to Traefik's x-forwarded-for.
      ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'],
    },
  },
})

export type Session = typeof auth.$Infer.Session
export type User = typeof auth.$Infer.Session.user
