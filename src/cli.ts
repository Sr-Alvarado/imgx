#!/usr/bin/env node

import { defineCommand, runMain } from 'citty'
import pc from 'picocolors'
import { bootstrap } from './core/bootstrap.js'

process.on('SIGINT', () => {
  console.log('')
  console.log(pc.yellow('Interrupted'))
  process.exit(130)
})

process.on('SIGTERM', () => {
  console.log(pc.yellow('Terminated'))
  process.exit(143)
})

const main = defineCommand({
  meta: {
    name: 'imgx',
    version: '1.0.0',
    description: 'Programmatic image generation from JSX templates',
  },
  subCommands: {
    render: () => import('./commands/render.js').then(m => m.default),
    list: () => import('./commands/list.js').then(m => m.default),
    info: () => import('./commands/info.js').then(m => m.default),
    validate: () => import('./commands/validate.js').then(m => m.default),
    canva: () => import('./commands/canva.js').then(m => m.default),
    completion: () => import('./commands/completion.js').then(m => m.default),
  },
})

await bootstrap()
await runMain(main)
