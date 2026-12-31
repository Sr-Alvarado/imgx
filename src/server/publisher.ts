export interface Account {
  id: string
  username: string
}

export interface PostContent {
  kind: 'feed' | 'story'
  caption: string
  firstComment: string
  collaborators: string[]
  altText: string
}

export interface Delivery {
  post: string
  attempt: string
  account: string
  content: PostContent
  images: Uint8Array[]
}

export type Outcome = { post: string } & ({ status: 'published'; url: string | null } | { status: 'failed'; error: string })

export interface Publisher {
  subscribe(key: string, callback: string): Promise<{ secret: string }>
  unsubscribe(key: string, callback: string): Promise<void>
  connect(key: string, returnTo: string): Promise<string>
  accounts(key: string): Promise<Account[]>
  publish(key: string, delivery: Delivery): Promise<void>
  outcome(event: string, headers: Record<string, string>, secret: string): Outcome | undefined
}

export class PublisherError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}
