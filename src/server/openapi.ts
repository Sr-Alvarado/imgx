import type { Hono } from 'hono'
import { describeRoute, openAPIRouteHandler, resolver } from 'hono-openapi'
import { z } from 'zod'
import type { Env } from './request.js'

type Content = NonNullable<Extract<NonNullable<Parameters<typeof describeRoute>[0]['requestBody']>, { content: unknown }>['content']>

interface Operation {
  tag: 'Images' | 'Templates' | 'Posts' | 'Publishing service'
  summary: string
  description?: string
  query?: z.ZodObject
  headers?: z.ZodObject
  body?: Content
  status?: number
  answer?: Content
}

const problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.int(),
  detail: z.string(),
  code: z.string().meta({ description: 'Never changes, so a program can compare it' }),
  errors: z.array(z.object({ pointer: z.string().meta({ description: 'JSON Pointer to the wrong field' }), detail: z.string() })).optional(),
}).meta({ ref: 'Problem' })

export const json = (schema: z.ZodType): Content => ({ 'application/json': { schema: resolver(schema) } })

export const file = (...types: string[]): Content => Object.fromEntries(types.map(type => [type, { schema: resolver(z.file()) }]))

function parameters(place: 'query' | 'header', schema: z.ZodObject) {
  const { properties = {}, required = [] } = z.toJSONSchema(schema, { io: 'input' })
  return Object.entries(properties).map(([name, property]) => ({ in: place, name, required: required.includes(name), schema: property as object }))
}

export const operation = ({ tag, summary, description, query, headers, body, status = 200, answer }: Operation) => describeRoute({
  tags: [tag],
  summary,
  description,
  parameters: [...query ? parameters('query', query) : [], ...headers ? parameters('header', headers) : []],
  requestBody: body && { required: true, content: body },
  responses: {
    [status]: { description: 'Done', content: answer },
    default: { description: 'It failed', content: { 'application/problem+json': { schema: resolver(problem) } } },
  },
})

export const openApi = (app: Hono<Env>, url: string) => openAPIRouteHandler(app, {
  documentation: {
    openapi: '3.1.0',
    info: { title: 'imgx', version: '1', description: 'Draws images from templates and publishes them on Instagram.' },
    servers: [{ url }],
    security: [{ apiKey: [] }],
    components: { securitySchemes: { apiKey: { type: 'http', scheme: 'bearer', description: 'An API key of your account' } } },
  },
})
