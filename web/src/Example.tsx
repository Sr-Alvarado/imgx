const REQUEST = `curl https://api.imgx.mrchasp.com/v1/render/quote-card \\
  -H "Authorization: Bearer TU_CLAVE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "quote": "Envías **texto**. Recibes una **imagen**.",
    "author": "imgx",
    "bgGradient": "linear-gradient(135deg, #0b3d2e, #1f7a5a)"
  }' \\
  -o imagen.png`

const CANVA_REQUEST = `curl https://api.imgx.mrchasp.com/v1/templates \\
  -H "Authorization: Bearer TU_CLAVE" \\
  -H "Content-Type: application/json" \\
  -d '{ "name": "mi-diseno", "url": "https://canva.link/TU_ENLACE", "page": 1 }'`

const Request = ({ code }: { code: string }) => <pre tabIndex={0}><code>{code}</code></pre>

export const Example = () => <Request code={REQUEST} />
export const CanvaExample = () => <Request code={CANVA_REQUEST} />
