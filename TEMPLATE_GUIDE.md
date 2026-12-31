# imgx Template Authoring Guide

Give this guide to any AI to generate working imgx templates.

## Overview

An imgx template is a single `.tsx` file that lives in `~/.config/imgx/templates/`. It exports three things:

1. `schema` — a Zod object schema defining all data fields
2. `config` — metadata about the template (dimensions, fonts, etc.)
3. `default` — a function that receives validated data and returns a Satori-compatible element tree

## CRITICAL: This is NOT React

Do NOT write React JSX (`<div>...</div>`). Return plain JavaScript objects.

**WRONG:**
```tsx
export default function Component(data) {
  return <div style={{ color: 'red' }}>Hello</div>
}
```

**CORRECT:**
```tsx
export default function Component(data) {
  return {
    type: 'div',
    props: {
      style: { color: 'red' },
      children: 'Hello',
    },
  }
}
```

Every element must be an object with:
- `type: string` — the HTML/SVG tag name
- `props: object` — must contain `style` and optionally `children`
- `children` — string, number, single element, or array of elements

## Required Exports

```tsx
import { z } from 'zod'

export const schema = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
}).strict()

export const config = {
  name: 'my-template',
  description: 'What this template does',
  width: 1200,
  height: 630,
  fonts: ['Inter-Regular', 'Inter-Bold'],
  trim: true,
  scale: 1,
}

export default function Component(data: Record<string, any>) {
  return {
    type: 'div',
    props: {
      style: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#ffffff',
        fontFamily: 'Inter-Regular',
      },
      children: [
        {
          type: 'div',
          props: {
            style: { fontSize: 48, fontFamily: 'Inter-Bold' },
            children: data.title,
          },
        },
      ],
    },
  }
}
```

### Carousel Templates

A template can produce several images from one data object. Export `slides` instead of a default component; it returns, in order, which template draws each slide and with what data:

```tsx
import { z } from 'zod'

export const schema = z.object({
  title: z.string(),
  points: z.array(z.string()),
}).strict()

export const config = { name: 'my-carousel', description: 'Cover and one card per point' }

export function slides({ title, points }: Record<string, any>) {
  return [
    { template: 'cover', data: { title } },
    ...points.map((text: string) => ({ template: 'card', data: { title: text } })),
  ]
}
```

- `config` only needs `name` and `description`: size and fonts come from each slide's template.
- Each slide's data is validated with the schema of its own template, before anything is rendered.
- Images are processed by each slide, so the carousel declares them with `imagePath()` and passes paths and URLs as they are.
- A slide can also return `shared` and `vars`:
  - `shared`: fields for every slide; each one receives only those its template accepts.
  - `vars`: values for `{{name}}` inside its texts. The slide's own fields can be used too; an unknown name is an error. A field that its template completes later declares it: `.meta({ vars: ['count'] })`.
- Every carousel accepts `slides` in its data, to change single slides: `"slides": { "4": { "cta": "Other text →", "note": null } }`. `null` hides a field (or removes it, when its template does not accept `null`).
- The output path gets the slide number: `-o post.png` writes `post-1.png`, `post-2.png`…
- `--only 2,4` renders just those slides.

## Names and Example for the Web

- `config.title` is the name people read; without it, the web shows `config.name`.
- A field takes its label from `.meta({ title: 'Frase', description: 'Texto principal' })`. In a list of options, `labels: { dark: 'Oscuro' }` names each one.
- `my-template.example.json`, beside the template, holds complete data. The web draws it as the cover and as the preview while the fields are empty. Its images live in `backgrounds/`.
- The API shows a template only to the administrator (`ADMIN_ID`) and to the people it is shared with, unless its name is in `PUBLIC_TEMPLATES`. The title and description written on the web replace those of `config`.

## Engine Tools (`imgx`)

Templates import these from `'imgx'` instead of writing their own version:

| Tool | Use |
|------|-----|
| `el(type, style, children?, extra?)` | Builds an element; `extra` holds other props, such as `src` |
| `image()` | Schema field for an image |
| `imagePath()` | Schema field for an image that a carousel passes to its slides |
| `color()` | Schema field for a CSS color; the web shows a color picker |
| `measure(text, { font, size, spacing? })` | Width of a text in pixels |
| `countLines(text, { font, size, width, spacing? })` | Lines a text takes in that width |
| `clampText(text, maxLines, { font, size, width, spacing? })` | Cuts a text with `…` to fit |
| `lexer(markdown, options)` | Splits a Markdown text into tokens ([marked](https://marked.js.org)) |
| `fillVars(value, vars)` | Replaces `{{name}}` in texts, arrays and objects |
| `hhmm(message)`, `toMin(time)` | Schema field for `"HH:MM"`, and its minutes |
| `hm(minutes)`, `workedMin(events)` | `"2 h 06"`, and the minutes of `{ start, end }` events without counting overlaps twice |
| `contrastColor(hex)` | Black or white, whichever reads better on that color |
| `await imageColor(image, width, height, area)` | Average color of an area of a background image |
| `await recolor(image, color)` | The image in a single color, keeping its transparency |

- The fonts of `config.fonts` are loaded before validation, so `superRefine` can measure texts and reject data that does not fit.
- The component can be `async`.

## Shared Blocks (`templates/lib`)

Pieces with a look of their own live in `~/.config/imgx/templates/lib`:

- `poster.ts`: 4:5 posters. Spread `posterFields` and `posterConfig`, and return `poster(data, [...])` with only the content of the template. `hero` draws the headline and `personNode` the person and the call to action.
- `list-poster.ts`: posters with a headline and a list that shrinks to fit.
- `card.ts`: light or dark card over a background. Spread `cardFields` and `cardConfig`, and return `card(data, dark, children, style)`.
- `markdown.ts`: `markdownNodes(text, size, colors)` draws a Markdown text and `fitMarkdown` finds the largest size that fits a box.
- `watermark.ts`, `brand.ts`, `source.ts`, `footer.ts`, `backdrop.ts`, `list.ts`, `theme.ts`: the parts they are made of.

### Standard Field Names

| Topic | Fields |
|-------|--------|
| Texts | `kicker`, `pager`, `lead`, `total`, `caption`, `note`, `cta` |
| Person | `name`, `role`, `photo`, `photoFilter` |
| Lists | `items: [{ title, detail }]` |
| Sources | `source` (list), `sourceLabel` |
| Footer signature | `brand: { label, image }` |
| Corner mark | `watermark: { image, height, color }`; without `color`, black or white depending on the background; `null` keeps the image's colors |
| Background | `bgColor`, `bgGradient`, `bgImage`, `bgFilter` |
| Colors | `textColor`, `accentColor`, `trackColor`, `barColor` |

## Schema (Zod)

Use `z.object({})` with `.strict()` to define fields. Types available:

- `z.string()` — required text
- `z.string().optional()` — optional text
- `z.boolean()` or `z.boolean().optional()` — true/false
- `z.number()` or `z.number().optional()` — numeric

### .strict() Behavior

`.strict()` rejects extra fields. If the user passes fields not in the schema via `--set` or `--data`, validation fails. Only define fields the template actually uses.

### Image Fields

Declare them with `image()`, at any depth of the schema:

```tsx
import { image } from 'imgx'

avatar: image(),             // URL or local path
photo: image().optional(),
```

A default path uses `.prefault('file.png')` instead of `.default()`.

The CLI pipeline handles everything: download URLs, read local files, resize if >10MB, convert to base64. The template receives a `data:image/...;base64,...` string. Just use `{ src: data.avatar }`.

Accepted inputs: PNG, JPEG and SVG as they are; WebP, GIF, BMP and TIFF are converted to PNG; photos rotated with EXIF are straightened; a PDF becomes a vector SVG of its first page (needs `pdftocairo` from poppler-utils), so it stays sharp at any size and in every output format.

### Background Images

Reusable background images live in:

```txt
~/.config/imgx/backgrounds/
```

Any image field finds them by filename when the path does not exist relative to the current working directory:

```tsx
bgImage: image().optional(), // "studio-dark.jpg" or an absolute path/URL
```

## Config Object

```tsx
export const config = {
  name: 'social-post',        // template identifier
  description: 'Twitter/X style post mockup',
  width: 900,                 // canvas width in px
  height: 900,                // canvas height in px
  fonts: ['Inter-Regular', 'Inter-Bold'],  // font names to load
  trim: true,                 // auto-trim transparent edges (default: true)
  scale: 1,                   // render scale multiplier (default: 1)
}
```

### trim

`trim: true` → after rendering to PNG, removes the edges that repeat the color (or transparency) of the top left corner. Set to `false` if you want exact canvas dimensions. SVG and PDF output are never trimmed.

### scale

`scale: 2` → renders at 2x resolution then scales down. Useful for high-DPI output. Uses `Resvg` fitTo zoom. SVG and PDF output are vector and keep the canvas size (1px = 1pt in PDF).

## Component Function

The `default` export receives validated data and returns a Satori element tree.

### Return Type

```ts
(data: Record<string, unknown>) => {
  type: string
  props: {
    style?: Record<string, any>
    children?: string | number | Element | Array<Element | null>
    [key: string]: any
  }
}
```

### Critical Rules

Satori lays out the tree like a browser: the CSS defaults and the browser's default styles of each tag apply.

1. **NOT React.** Return plain JS objects.

2. **A `div` is `display: block`.** Set `display: 'flex'` (or `'grid'`) on every container that lays out its children in a row, a column or a grid.

   ```tsx
   {
     type: 'div',
     props: {
       style: { display: 'flex', flexDirection: 'column' },
       children: [child1, child2],
     },
   }
   ```

3. **Sizes exclude padding and border** (`box-sizing: content-box`). An element with `width: '100%'` and padding is wider than its parent. Add `boxSizing: 'border-box'` to any element that sets a size and has padding or border:

   ```tsx
   style: { width: '100%', padding: 60, boxSizing: 'border-box' }
   ```

4. **Tags keep the browser's default styles.** `h1`–`h6`, `p`, `ul`, `ol`, `blockquote` and `pre` bring margins, `h1`–`h6`, `b` and `strong` bring bold, `em` and `i` bring italics. Use `div` and `span` and declare every margin explicitly.

5. **Pick the weight with the font, not with `fontWeight`.** Each font in `config.fonts` is loaded as weight 400 under its own name. `fontFamily: 'Inter-Bold'` draws Inter Bold; adding `fontWeight: 'bold'` (or a bold tag) makes Satori synthesize bold on top of it.

6. **`whiteSpace: 'pre-line'`** for text with newlines. By default whitespace collapses, like in a browser.

   ```tsx
   {
     type: 'div',
     props: {
       style: { whiteSpace: 'pre-line' },
       children: data.text,  // "Line 1\n\nLine 2" renders correctly
     },
   }
   ```

7. **Images use `data:` URIs.** The CLI auto-converts paths/URLs. Just reference the field:

   ```tsx
   {
     type: 'img',
     props: {
       src: data.avatar,
       width: 64,
       height: 64,
       style: { borderRadius: 32 },
     },
   }
   ```

8. **No Node APIs in templates.** The same template also runs in the browser: import only `imgx`, `zod`, your own files and packages that work in a browser. No `node:` modules, `process` or `import.meta.url`.

## Valid Element Types

Any HTML tag works, with the browser's default styles (see Critical Rules). Prefer `div`, `span` and `img`, and use `svg` with its children (`path`, `circle`, `rect`, `g`, `defs`, `linearGradient`, …) for vector shapes.

Text with mixed styles flows inline, like in a browser:

```tsx
{
  type: 'div',
  props: {
    children: [
      'Plain text and ',
      { type: 'span', props: { style: { fontFamily: 'Inter-Bold' }, children: 'bold text' } },
      ' in one paragraph.',
    ],
  },
}
```

## CSS & Styling

Satori supports most of CSS: flexbox, grid, block and inline layout, `position`, `zIndex`, `float`, `boxSizing`, `overflow`, `transform`, `filter`, `boxShadow`, `mask`, gradients and `<style>` elements with selectors. The full table is in the Satori README.

### What Satori does NOT support

- `display: table` and `display: ruby` (they throw)
- CSS animations, transitions, `@keyframes`
- Interaction pseudo-classes such as `:hover` (they never match)
- `@font-face` and `@import` (fonts come from `config.fonts`)
- Line heights are rounded to whole pixels

## Absolute Positioning

For overlays (watermarks, badges):

```tsx
{
  type: 'div',
  props: {
    style: {
      position: 'relative',
      width: '100%',
      height: '100%',
      display: 'flex',
    },
    children: [
      // main content
      {
        type: 'div',
        props: {
          style: {
            position: 'absolute',
            top: 24,
            right: 24,
            display: 'flex',
          },
          children: [/* watermark */],
        },
      },
    ],
  },
}
```

The parent MUST have `position: 'relative'`.

## Conditional Rendering

Use ternary operators; `null` and `false` children are skipped, and `.filter(Boolean)` keeps the array clean:

```tsx
children: [
  data.verified
    ? {
        type: 'div',
        props: {
          style: {
            width: 20,
            height: 20,
            backgroundColor: '#1DA1F2',
            borderRadius: 10,
          },
        },
      }
    : null,
  data.subtitle
    ? {
        type: 'div',
        props: {
          style: { fontSize: 24, color: '#666' },
          children: data.subtitle,
        },
      }
    : null,
].filter(Boolean),
```

## Colors & Gradients

### Colors

Use hex strings or CSS color names:

```tsx
style: { color: '#ff0000', backgroundColor: 'white' }
```

### Gradients

Pass a CSS `linear-gradient(...)` string to `backgroundImage`:

```tsx
style: {
  backgroundImage: data.bgGradient,
  backgroundColor: data.bgColor || '#ffffff',
}
```

`backgroundImage` takes precedence over `backgroundColor`.

## Fonts

Font names in `config.fonts` must match `.ttf` files in `~/.config/imgx/fonts/`.

Search order:
1. Custom directory (from config or `--fonts`)
2. `~/.config/imgx/fonts/`

Default embedded fonts: `Inter-Regular`, `Inter-Bold`.

Usage:

```tsx
style: { fontFamily: 'Inter-Bold' }
```

Every font is loaded as weight 400 under its own name, so the font name selects the weight. A `fontWeight` above 400 synthesizes bold on top of the font.

## Data Flow

```
CLI receives args
  ↓
loadConfig(cwd) → finds .imgxrc or uses ~/.config/imgx/ defaults
  ↓
loadTemplate(name) → esbuild compiles ~/.config/imgx/templates/{name}.tsx
  ↓
loadFonts(config.fonts) → reads .ttf files
  ↓
validateData(schema, data, setArgs) → zod strict parse
  ↓
processImages(data) → fetches the image() fields and converts them to base64
  ↓
render({ Component, data, width, height, fonts, format })
  ↓
  Component(data) → Satori element tree
  ↓
  satori(element, { width, height, fonts }) → SVG string
  ↓
  inlineSvgImages(svg) → SVG and PDF images become part of the SVG
  ↓
  svg → SVG output | svgToPdf(svg) → PDF output (shadows and filters are left out)
  ↓
  Resvg(svg) → pixels, trimmed when config.trim is on
  ↓
  png, jpg or webp
  ↓
writeOutput(buffer, path)
```

## Common Pitfalls

| Problem | Cause | Solution |
|---------|-------|----------|
| Children stack vertically | A `div` is `display: block` | Add `display: 'flex'` |
| Element wider or taller than expected | Padding and border add to `width`/`height` | Add `boxSizing: 'border-box'` |
| Unexpected spacing or bold | `h1`–`h6`, `p`, `ul` keep browser margins and weights | Use `div`/`span` with explicit styles |
| Text looks extra bold | `fontWeight` synthesizes bold on a bold font | Choose the weight with `fontFamily` only |
| Text newlines not showing | Whitespace collapsed by default | Add `whiteSpace: 'pre-line'` |
| `Image source must be an absolute URL` | The field is `z.string()` | Declare it with `image()` |
| Font not found | Name doesn't match .ttf file | Check `~/.config/imgx/fonts/` |
| Gradient not showing | Wrong CSS property | Use `backgroundImage`, not `background` |
| Element positioned wrong | Missing relative parent | Parent needs `position: 'relative'` |
| Quotes stripped from text | `"` consumed by parser | Escape as `\"` in `--set` |
| Commas break `--set` | Parser splits on commas | Wrap value in `"..."` |
| Extra fields rejected | `.strict()` schema | Remove extra fields from data |
| `import.meta.url` or a `node:` module fails | Templates also run in the browser | Don't use them in templates |

## Debugging

### Test a template without rendering

```bash
imgx validate my-template --data test.json
```

Checks the exports and the data, including whether the texts fit.

### Show template fields

```bash
imgx info my-template
```

### Dry run

```bash
imgx render my-template --data test.json --dryRun
```

Shows data, resolution, format, output path without generating image.

### Common Satori Errors

| Error | Meaning |
|-------|---------|
| `Image source is not provided.` | `img` element missing `src` prop |
| `Invalid value for CSS property "display"` | `display: 'table'` or another unsupported value |
| `No fonts are loaded.` | `config.fonts` loaded nothing |

Invalid CSS values (for example `width: 'banana'` or `undefined`) are skipped with a warning instead of failing the render.

## Hello World Example

Create `~/.config/imgx/templates/hello.tsx`:

```tsx
import { z } from 'zod'

export const schema = z.object({
  name: z.string(),
}).strict()

export const config = {
  name: 'hello',
  description: 'Minimal hello world template',
  width: 600,
  height: 400,
  fonts: ['Inter-Regular', 'Inter-Bold'],
  trim: true,
  scale: 1,
}

export default function Component(data: Record<string, any>) {
  return {
    type: 'div',
    props: {
      style: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#0f172a',
        fontFamily: 'Inter-Regular',
      },
      children: [
        {
          type: 'div',
          props: {
            style: {
              fontSize: 64,
              fontFamily: 'Inter-Bold',
              color: '#ffffff',
            },
            children: `Hello, ${data.name}!`,
          },
        },
      ],
    },
  }
}
```

Render it:

```bash
imgx render hello -s 'name=World' -o hello.png
```

## File Locations

- **Templates:** `~/.config/imgx/templates/*.tsx` and imported Canva pages `*.canva.json`
- **Fonts:** `~/.config/imgx/fonts/*.ttf`
- **Backgrounds:** `~/.config/imgx/backgrounds/*.{png,jpg,jpeg,webp,svg}`
- **Output:** `./output/` (relative to cwd) or override with `-o`
- **Config:** `.imgxrc`, `.imgxrc.json`, or `imgx.config.js` in project root
- **Guide:** `~/.config/imgx/TEMPLATE_GUIDE.md`

## Canva Designs

A page of a Canva design shared with "anyone with the link" can become a template without writing code:

1. `imgx canva https://canva.link/<code>` lists the pages with their size, `{{variables}}` and image count.
2. `imgx canva https://canva.link/<code> --page 2 --name certificate` imports that page as `certificate.canva.json`.

Every `{{name}}` written in the Canva text becomes a required string field. Each image becomes an optional `image1`, `image2`… field; leave it empty to keep Canva's image, or pass a file or URL to replace it. Images keep their best quality: the SVG when Canva stores a vector, otherwise the largest file. The page's fonts are kept inside the template file. Pages measured in centimeters render at 300 dpi.

```bash
imgx render certificate -s nombre="Ana Torres" -s FECHA="4 de diciembre" -o ana.pdf
imgx render certificate -s nombre="Ana Torres" -s FECHA="4 de diciembre" -s image1=logo.svg
```

A value longer than its Canva text box wraps onto more lines. `--fit <variable>` keeps it in the box instead: the font of that text box shrinks only as much as needed for the value to fit the box's size in Canva; values that already fit keep the original size. Repeat it or separate variables with commas; it also applies to every line of a `--batch`.

```bash
imgx render certificate -s nombre="Angela Yodalis Cusquisiban Cabrera" -s FECHA="4 de diciembre" --fit nombre
```

## CLI Usage

```bash
# Render with JSON data (comments and trailing commas are allowed)
imgx render social-post --data post.json -o output.png

# Render with inline overrides (supports commas in quoted values)
imgx render social-post -s 'name="John Doe",text="Hello, world!",darkMode=true'

# Repeat -s for each field
imgx render card -s title=Hello -s image=page.pdf

# Output format: png (default), svg, jpg, webp or pdf; without -f, the output path's extension (-o or a batch line's output) picks it
imgx render card --data card.json -o card.pdf
imgx render card --data card.json -f svg

# Render a carousel template: writes post-1.png, post-2.png… (--only 2,4 for some slides)
imgx render my-carousel --data post.json -o post.png

# List available templates
imgx list

# Import a Canva page as a template (omit --page to list the pages)
imgx canva https://canva.link/<code> --page 1 --name certificate

# Show template fields
imgx info social-post

# Validate a template
imgx validate social-post --data test.json

# Dry run (show what would happen)
imgx render social-post --data post.json --dryRun
```
