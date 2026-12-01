import { createAuthClient } from 'better-auth/react'

// No baseURL: the client uses the current page's origin, so the app works on
// both the internal and the public (Cloudflare tunnel) hostname.
export const authClient = createAuthClient()
