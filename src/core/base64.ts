export const dataUri = (mimeType: string, bytes: Uint8Array) => `data:${mimeType};base64,${bytes.toBase64()}`

export const dataUriBytes = (uri: string) => Uint8Array.fromBase64(uri.slice(uri.indexOf(',') + 1))
