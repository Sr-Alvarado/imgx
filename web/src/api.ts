export interface ApiFailure {
  code: string
  message: string
  fields?: Array<{ path: string; message: string }>
}

export class ApiError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
  }
}

export interface TemplateSummary {
  name: string
  title: string
  description: string
  /** The person can change it and share it. */
  owned: boolean
  /** It comes from Canva, not from the engine. */
  imported: boolean
  /** Everybody can use it. */
  public: boolean
  carousel: boolean
  archived: boolean
  sharedWith: number
}

const API = import.meta.env.PUBLIC_API_URL

export async function fetchEmoji(code: string): Promise<Uint8Array | undefined> {
  const response = await fetch(`${API}/emojis/${code}`)
  return response.ok ? response.bytes() : undefined
}

export async function request(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${API}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
  if (response.ok) return response
  const { code, detail }: { code: string; detail: string } = await response.json()
  throw new ApiError(code, detail)
}
