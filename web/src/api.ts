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
  own: boolean
  private: boolean
}

export async function request(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${import.meta.env.PUBLIC_API_URL}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
  if (response.ok) return response
  const { error }: { error: ApiFailure } = await response.json()
  throw new ApiError(error.code, error.message)
}
