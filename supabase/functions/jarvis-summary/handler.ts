// The request rules for `jarvis-summary`, kept apart from Supabase so they can be tested on their own.
export interface Deps {
  /** The person whose key has this SHA-256 hash, or null if there is none (never made, or revoked). */
  ownerOf(keyHash: string): Promise<string | null>
  summaryFor(userId: string): Promise<unknown>
}

const KEY = /^tly_[A-Za-z0-9_-]{43}$/ // 32 random bytes, base64url

export async function sha256Hex(text: string) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...h].map(b => b.toString(16).padStart(2, '0')).join('')
}

// No CORS headers on purpose: web pages have no business calling this.
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } })

export const handler = (deps: Deps) => async (req: Request): Promise<Response> => {
  if (req.method !== 'GET') return json({ error: 'Only GET is allowed' }, 405, { Allow: 'GET' })
  try {
    const key = req.headers.get('x-jarvis-key') ?? ''
    const userId = KEY.test(key) ? await deps.ownerOf(await sha256Hex(key)) : null
    if (!userId) return json({ error: 'Key missing, wrong or revoked' }, 401)
    return json(await deps.summaryFor(userId))
  } catch {
    return json({ error: 'The summary could not be worked out' }, 500) // no detail: it could name tables or figures
  }
}
