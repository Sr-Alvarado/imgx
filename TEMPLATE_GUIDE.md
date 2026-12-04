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
          type: 'h1',
          props: {
            style: { fontSize: 48, fontWeight: 'bold', fontFamily: 'Inter-Bold' },
            children: data.title,
          },
        },
      ],
    },
  }
}
```

## Schema (Zod)

Use `z.object({})` with `.strict()` to define fields. Types available:

- `z.string()` — required text
- `z.string().optional()` — optional text
- `z.boolean()` or `z.boolean().optional()` — true/false
- `z.number()` or `z.number().optional()` — numeric

### .strict() Behavior

`.strict()` rejects extra fields. If the user passes fields not in the schema via `--set` or `--data`, validation fails. Only define fields the template actually uses.

### Image Fields

Fields with these keywords are auto-detected as images and processed (downloaded/converted to base64 data URIs):
`avatar`, `logo`, `image`, `img`, `photo`, `icon`, `banner`, `thumbnail`, `watermark`

```tsx
avatar: z.string(),          // URL or local path
watermark: z.string().optional(),
```

The CLI pipeline handles everything: download URLs, read local files, resize if >10MB, convert to base64. The template receives a `data:image/...;base64,...` string. Just use `{ src: data.avatar }`.

Accepted inputs: PNG, JPEG and SVG as they are; WebP, GIF, BMP and TIFF are converted to PNG; a PDF becomes a vector SVG of its first page (needs `pdftocairo` from poppler-utils), so it stays sharp at any size and in every output format.

### Background Images

Reusable background images live in:

```txt
~/.config/imgx/backgrounds/
```

For fields named `bgImage` or `backgroundImage`, relative filenames are resolved from this folder when they are not found relative to the current working directory:

```tsx
bgImage: z.string().optional(), // "studio-dark.jpg" or an absolute path/URL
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

`trim: true` → after rendering to PNG, runs `sharp().trim()` to remove transparent edges. Set to `false` if you want exact canvas dimensions. SVG and PDF output are never trimmed.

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

1. **NOT React.** Return plain JS objects.

2. **`display: 'flex'` is REQUIRED** on any `div` with more than one child. Satori crashes without it.

   ```tsx
   {
     type: 'div',
     props: {
       style: { display: 'flex', flexDirection: 'column' },
       children: [child1, child2],
     },
   }
   ```

3. **Filter null children.** Conditional rendering must remove `null`/`undefined`:

   ```tsx
   children: [
     data.verified ? badgeElement : null,
     data.text ? textElement : null,
   ].filter(Boolean),
   ```

   Satori crashes on `null` children.

4. **`whiteSpace: 'pre-line'`** for text with newlines. By default Satori collapses whitespace.

   ```tsx
   {
     type: 'p',
     props: {
       style: { whiteSpace: 'pre-line' },
       children: data.text,  // "Line 1\n\nLine 2" renders correctly
     },
   }
   ```

5. **Images use `data:` URIs.** The CLI auto-converts paths/URLs. Just reference the field:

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

6. **No `import.meta.url` in templates.** Templates execute via jiti. `import.meta.url` is unreliable inside templates.

## Valid Element Types

Satori supports these HTML tags:

`div`, `span`, `p`, `h1`, `h2`, `h3`, `h4`, `h5`, `h6`, `img`, `ul`, `ol`, `li`

And these SVG tags:

`svg`, `path`, `circle`, `rect`, `line`, `polyline`, `polygon`, `text`, `tspan`, `g`, `defs`, `linearGradient`, `radialGradient`, `stop`, `clipPath`, `pattern`, `mask`

Do NOT use: `section`, `article`, `header`, `footer`, `main`, `nav`, `aside`, `figure`, `figcaption`, `table`, `tr`, `td`, `th`, `button`, `input`, `textarea`, `select`, `label`, `form`, `iframe`, `canvas`, `video`, `audio`, `source`, `track`, `embed`, `object`, `param`, `picture`, `source`, `area`, `map`, `br`, `hr`, `wbr`, `b`, `strong`, `i`, `em`, `u`, `s`, `strike`, `small`, `big`, `sub`, `sup`, `mark`, `del`, `ins`, `abbr`, `address`, `bdi`, `bdo`, `cite`, `code`, `data`, `dfn`, `kbd`, `q`, `ruby`, `rt`, `rp`, `samp`, `time`, `var`, `wbr`, `summary`, `details`, `dialog`, `slot`, `template`, `portal`

## CSS & Styling

Satori supports a limited CSS subset.

### Supported Properties

- **Layout:** `display` (flex only), `flexDirection`, `justifyContent`, `alignItems`, `alignContent`, `alignSelf`, `flexWrap`, `flex`, `flexGrow`, `flexShrink`, `flexBasis`, `gap`, `rowGap`, `columnGap`, `padding`, `paddingTop`, `paddingRight`, `paddingBottom`, `paddingLeft`, `margin`, `marginTop`, `marginRight`, `marginBottom`, `marginLeft`
- **Sizing:** `width`, `height`, `minWidth`, `maxWidth`, `minHeight`, `maxHeight`
- **Position:** `position` (relative, absolute), `top`, `right`, `bottom`, `left`, `inset`
- **Typography:** `fontSize`, `fontWeight`, `fontFamily`, `color`, `lineHeight`, `textAlign`, `textDecoration`, `textTransform`, `letterSpacing`, `whiteSpace`, `wordBreak`, `overflowWrap`
- **Borders:** `borderRadius`, `borderTopLeftRadius`, `borderTopRightRadius`, `borderBottomLeftRadius`, `borderBottomRightRadius`, `borderWidth`, `borderTopWidth`, `borderRightWidth`, `borderBottomWidth`, `borderLeftWidth`, `borderColor`, `borderStyle`, `borderTopStyle`, `borderRightStyle`, `borderBottomStyle`, `borderLeftStyle`
- **Background:** `backgroundColor`, `backgroundImage`, `backgroundPosition`, `backgroundSize`, `backgroundRepeat`, `opacity`
- **Effects:** `boxShadow`, `filter`, `transform`, `transformOrigin`

### What Satori does NOT support

- CSS animations, transitions, `@keyframes`
- CSS Grid (use Flexbox)
- External stylesheets
- `:hover`, `:active`, `:focus`, `:before`, `:after` pseudo-classes
- `overflow: scroll` (only `hidden` and `visible`)
- `z-index` (use DOM order for stacking)
- `float`, `clear`
- `display: grid`, `display: block`, `display: inline`, `display: inline-block`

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

Use ternary operators and always filter nulls:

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
        type: 'p',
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
style: { fontFamily: 'Inter-Bold', fontWeight: 'bold' }
```

## Data Flow

```
CLI receives args
  ↓
loadConfig(cwd) → finds .imgxrc or uses ~/.config/imgx/ defaults
  ↓
loadTemplate(name) → jiti imports ~/.config/imgx/templates/{name}.tsx
  ↓
validateData(schema, data, setArgs) → zod strict parse
  ↓
processImages(data) → detects image fields, fetches/converts to base64
  ↓
loadFonts(config.fonts) → reads .ttf files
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
  Resvg(svg) → PNG buffer
  ↓
  sharp(buffer).trim() → trimmed PNG
  ↓
writeOutput(buffer, path)
```

## Common Pitfalls

| Problem | Cause | Solution |
|---------|-------|----------|
| `display: 'flex'` missing | Satori requires flex on multi-child divs | Add `display: 'flex'` |
| Text newlines not showing | Whitespace collapsed by default | Add `whiteSpace: 'pre-line'` |
| Image not rendering | Field name doesn't contain image keyword | Use `avatar`, `logo`, `image`, etc. |
| Font not found | Name doesn't match .ttf file | Check `~/.config/imgx/fonts/` |
| Gradient not showing | Wrong CSS property | Use `backgroundImage`, not `background` |
| Element positioned wrong | Missing relative parent | Parent needs `position: 'relative'` |
| Quotes stripped from text | `"` consumed by parser | Escape as `\"` in `--set` |
| Commas break `--set` | Parser splits on commas | Wrap value in `"..."` |
| `null` children crash | Satori can't handle null | `.filter(Boolean)` |
| Extra fields rejected | `.strict()` schema | Remove extra fields from data |
| `import.meta.url` fails | jiti execution context | Don't use it in templates |

## Debugging

### Test a template without rendering

```bash
imgx validate my-template --data test.json
```

Checks schema, config, and component exports.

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
| `Invalid element type: div` | Missing `display: 'flex'` on multi-child div |
| `Expected <img> src` | `img` element missing `src` prop |
| `Unsupported element type` | Used a tag not in the supported list |
| `Failed to load font` | Font name doesn't match any loaded .ttf |
| `undefined is not iterable` | `null` or `undefined` in children array |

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
          type: 'h1',
          props: {
            style: {
              fontSize: 64,
              fontWeight: 'bold',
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

- **Templates:** `~/.config/imgx/templates/*.tsx`
- **Fonts:** `~/.config/imgx/fonts/*.ttf`
- **Backgrounds:** `~/.config/imgx/backgrounds/*.{png,jpg,jpeg,webp,svg}`
- **Output:** `./output/` (relative to cwd) or override with `-o`
- **Config:** `.imgxrc`, `.imgxrc.json`, or `imgx.config.js` in project root
- **Guide:** `~/.config/imgx/TEMPLATE_GUIDE.md`

## CLI Usage

```bash
# Render with JSON data
imgx render social-post --data post.json -o output.png

# Render with inline overrides (supports commas in quoted values)
imgx render social-post -s 'name="John Doe",text="Hello, world!",darkMode=true'

# Repeat -s for each field
imgx render card -s title=Hello -s image=page.pdf

# Output format: png (default), svg, jpg, webp or pdf; without -f, the output path's extension (-o or a batch line's output) picks it
imgx render card --data card.json -o card.pdf
imgx render card --data card.json -f svg

# List available templates
imgx list

# Show template fields
imgx info social-post

# Validate a template
imgx validate social-post --data test.json

# Dry run (show what would happen)
imgx render social-post --data post.json --dryRun
```
