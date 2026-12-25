import { defineCommand } from 'citty'
import { open } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { loadTemplate } from '../core/template-loader.js'
import { validateData } from '../core/schema-validator.js'
import { loadFonts } from '../core/font-loader.js'
import { processImages } from '../core/image-processor.js'
import { render } from '../core/renderer.js'
import { writeOutput } from '../core/output-writer.js'
import { loadSlides, parseSlideNumbers, slideOutput } from '../core/carousel.js'
import { setLoggerOptions, success, error, warning, verbose, info } from '../utils/logger.js'
import { resolvePath } from '../utils/paths.js'
import { parseJson, readJson } from '../utils/json.js'
import { StdinEmptyError, StdinTimeoutError } from '../utils/errors.js'
import { extractFields } from '../utils/zod-introspect.js'
import { parseSetString } from '../utils/set-parser.js'
import { OUTPUT_FORMATS, type ImageTemplate, type OutputFormat } from '../types/index.js'

const STDIN_TIMEOUT_MS = 5000
const MAX_RESOLUTION = 4096
const MIN_RESOLUTION = 200
const batchEntry = z.object({
  data: z.record(z.string(), z.unknown()),
  output: z.string().trim().min(1),
})

async function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new StdinTimeoutError())
    }, STDIN_TIMEOUT_MS)

    let data = ''
    process.stdin.setEncoding('utf-8')
    process.stdin.on('data', (chunk) => {
      data += chunk
    })
    process.stdin.on('end', () => {
      clearTimeout(timeout)
      if (!data.trim()) {
        reject(new StdinEmptyError())
      } else {
        resolve(data)
      }
    })
    process.stdin.on('error', (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })
}

function checkResolution(width: number, height: number): void {
  if (width > MAX_RESOLUTION || height > MAX_RESOLUTION) {
    warning(`Resolution ${width}x${height} is very large (> ${MAX_RESOLUTION}px). May be slow and use lots of memory.`)
  }
  if (width < MIN_RESOLUTION || height < MIN_RESOLUTION) {
    warning(`Resolution ${width}x${height} is very small (< ${MIN_RESOLUTION}px). Text may be illegible.`)
  }
}

export default defineCommand({
  meta: {
    name: 'render',
    description: 'Render a template to image',
  },
  args: {
    template: {
      type: 'positional',
      description: 'Template name',
      required: false,
    },
    data: {
      type: 'string',
      alias: 'd',
      description: 'Path to JSON data file',
    },
    batch: {
      type: 'string',
      description: 'Path to a batch file, one JSON object per line: {"data":{...},"output":"path.png"}',
    },
    output: {
      type: 'string',
      alias: 'o',
      description: 'Output file path. Carousel templates add the slide number: post.png → post-1.png, post-2.png…',
    },
    format: {
      type: 'string',
      alias: 'f',
      description: `Output format (${OUTPUT_FORMATS.join(', ')})`,
    },
    set: {
      type: 'string',
      alias: 's',
      description: 'Override data field (key=value). Repeatable, also accepts comma-separated',
    },
    fit: {
      type: 'string',
      description: 'Shrink the text box of a Canva variable to fit its space instead of adding lines. Repeatable, also accepts comma-separated',
    },
    only: {
      type: 'string',
      description: 'Carousel templates: render only these slides, e.g. 2,4',
    },
    helpFields: {
      type: 'boolean',
      description: 'Show template fields and exit',
    },
    interactive: {
      type: 'boolean',
      alias: 'i',
      description: 'Interactive mode',
    },
    preview: {
      type: 'boolean',
      alias: 'p',
      description: 'Open image after generation',
    },
    dryRun: {
      type: 'boolean',
      description: 'Show what would be done without executing',
    },
    verbose: {
      type: 'boolean',
      alias: 'v',
      description: 'Verbose output',
    },
    quiet: {
      type: 'boolean',
      alias: 'q',
      description: 'Only show errors',
    },
    noOverwrite: {
      type: 'boolean',
      description: 'Error if output file already exists',
    },
    json: {
      type: 'boolean',
      description: 'JSON output mode',
    },
  },
  async run({ args, rawArgs }) {
    setLoggerOptions({ verbose: args.verbose, quiet: args.quiet })

    try {
      const cwd = process.cwd()
      const config = await loadConfig(cwd)

      verbose(`Config loaded: templates=${config.templates}, fonts=${config.fonts}, output=${config.output}`)

      let templateName = args.template
      let rawData: Record<string, unknown> | undefined

      if (args.batch !== undefined && (!args.batch || !templateName || args.data || args.output || args.interactive || args.preview)) {
        throw new Error('--batch requires a file and a template and cannot be combined with --data, --output, --interactive or --preview')
      }

      if (!templateName) {
        if (args.interactive || !process.stdin.isTTY) {
          const { interactiveRender } = await import('./interactive.js')
          const result = await interactiveRender()
          templateName = result.templateName
          rawData = result.data
        } else {
          error('Template name required (or use --interactive)')
          process.exit(1)
        }
      }

      verbose(`Loading template: ${templateName}`)
      const template = await loadTemplate(templateName!, config.templates)
      verbose(`Template loaded: ${template.config.name}`)

      const isCarousel = 'slides' in template
      if (!isCarousel && args.only !== undefined) throw new Error(`--only needs a carousel template and "${templateName}" renders one image`)
      if (isCarousel && args.fit !== undefined) throw new Error('--fit does not work with carousel templates')
      const only = args.only === undefined ? undefined : parseSlideNumbers(args.only)

      if (args.helpFields) {
        const fields = extractFields(template.schema)
        if (args.json) {
          console.log(JSON.stringify({ fields }, null, 2))
        } else {
          console.log(`${pc.cyan('Template')}: ${template.config.name}`)
          console.log(`${pc.cyan('Fields')}:`)
          const maxLen = Math.max(...fields.map(f => f.name.length))
          for (const f of fields) {
            const req = f.required ? pc.red('required') : pc.green('optional')
            const def = f.defaultValue !== null && f.defaultValue !== undefined ? ` (default: ${JSON.stringify(f.defaultValue)})` : ''
            console.log(`  ${f.name.padEnd(maxLen + 2)}${f.type.padEnd(10)}${req}   ${f.description}${def}`)
          }
        }
        return
      }

      if (args.data) {
        const dataPath = resolvePath(cwd, args.data)
        verbose(`Reading data from: ${dataPath}`)
        rawData = await readJson(dataPath)
      } else if (!args.batch && !process.stdin.isTTY && !rawData && !args.set) {
        verbose('Reading from stdin...')
        const stdinData = await readStdin()
        rawData = parseJson(stdinData)
      }

      const { set: setValues, fit: fitValues } = parseArgs({
        args: rawArgs,
        options: { set: { type: 'string', short: 's', multiple: true }, fit: { type: 'string', multiple: true } },
        strict: false,
        allowPositionals: true,
      }).values as { set?: string[]; fit?: string[] }
      const setArgs = setValues?.flatMap(parseSetString)
      const fit = fitValues?.flatMap(value => value.split(',')) ?? []
      const unknownFit = fit.find(variable => !(variable in template.schema.shape))
      if (unknownFit) throw new Error(`Unknown --fit variable "${unknownFit}": use one of ${Object.keys(template.schema.shape).join(', ')}`)

      if (!args.batch && !rawData && !setArgs && process.stdin.isTTY) {
        verbose('No data provided, launching interactive mode...')
        const { interactiveFillTemplate } = await import('./interactive.js')
        rawData = await interactiveFillTemplate(template)
      }

      const defaultFormat = (args.format ?? config.defaultFormat) as OutputFormat
      if (!OUTPUT_FORMATS.includes(defaultFormat)) {
        throw new Error(`Unknown format "${defaultFormat}": use one of ${OUTPUT_FORMATS.join(', ')}`)
      }
      const loadedFonts = new Map<string, Awaited<ReturnType<typeof loadFonts>>>()

      const renderImage = async (name: string, template: ImageTemplate, validatedData: Record<string, unknown>, output: string) => {
        const format = args.format
          ? defaultFormat
          : OUTPUT_FORMATS.find(f => output.toLowerCase().endsWith(`.${f}`)) ?? defaultFormat
        let fonts = loadedFonts.get(name)
        if (!fonts) {
          checkResolution(template.config.width, template.config.height)
          fonts = await loadFonts(template.config.fonts, resolvePath(cwd, config.fonts))
          loadedFonts.set(name, fonts)
          verbose(`Loaded ${fonts.length} font(s)`)
        }

        const processedData = await processImages(validatedData, template.schema, cwd)
        verbose('Images processed')
        const outputPath = resolvePath(cwd, output)

        if (args.dryRun) {
          if (args.json) {
            console.log(JSON.stringify({
              template: name,
              data: processedData,
              resolution: { width: template.config.width, height: template.config.height },
              format,
              output: outputPath,
            }, null, args.batch || isCarousel ? undefined : 2))
          } else {
            console.log(`Template: ${name}`)
            console.log(`Resolution: ${template.config.width}x${template.config.height}`)
            console.log(`Format: ${format}`)
            console.log(`Output: ${outputPath}`)
            console.log(`Data:`)
            for (const [key, value] of Object.entries(processedData)) {
              const display = typeof value === 'string' && value.startsWith('data:')
                ? '<base64 image>'
                : JSON.stringify(value)
              console.log(`  ${key}: ${display}`)
            }
            info('Ready to generate (remove --dry-run)')
          }
          return
        }

        const start = performance.now()
        verbose('Rendering...')

        const buffer = await render({
          Component: template.Component,
          data: processedData,
          width: template.config.width,
          height: template.config.height,
          fonts,
          format,
          trim: template.config.trim,
          scale: template.config.scale,
          fit,
        })

        verbose(`Render complete (${(performance.now() - start).toFixed(0)}ms)`)

        const result = await writeOutput(buffer, outputPath, {
          noOverwrite: args.noOverwrite,
          preview: args.preview,
        })

        const duration = Math.round(performance.now() - start)

        if (args.json) {
          console.log(JSON.stringify({
            success: true,
            template: name,
            output: result.path,
            format,
            resolution: { width: template.config.width, height: template.config.height },
            size: result.size,
            duration,
          }))
        } else {
          success(`Image generated → ${result.path} (${duration}ms)`)
        }
      }

      const renderEntry = async (data: Record<string, unknown>, output: string) => {
        const validatedData = await validateData(template.schema, data, setArgs)
        verbose('Data validated')
        if (!('slides' in template)) return renderImage(templateName!, template, validatedData, output)
        for (const slide of await loadSlides(template, validatedData, config.templates, only)) {
          await renderImage(slide.name, slide.template, slide.data, slideOutput(output, slide.number))
        }
      }

      if (!args.batch) {
        await renderEntry(rawData ?? {}, args.output || `${config.output}/${templateName}.${defaultFormat}`)
        return
      }

      const file = await open(resolvePath(cwd, args.batch))
      let lineNumber = 0
      try {
        for await (const line of file.readLines()) {
          lineNumber++
          if (!line.trim()) continue
          const { data, output } = batchEntry.parse(JSON.parse(line))
          await renderEntry(data, output)
        }
      } catch (err) {
        if (err instanceof Error) err.message = `${args.batch}:${lineNumber}: ${err.message}`
        throw err
      } finally {
        await file.close()
      }
    } catch (err: any) {
      if (args.json) {
        console.log(JSON.stringify({ success: false, error: err.message, code: err.code }))
      } else {
        error(err.message)
      }
      process.exit(1)
    }
  },
})
