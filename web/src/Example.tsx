const REQUEST = `curl https://api.imgx.mrchasp.com/v1/render/quote-card \\
  -H "Authorization: Bearer TU_CLAVE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "quote": "Envías **texto**. Recibes una **imagen**.",
    "author": "imgx",
    "bgGradient": "linear-gradient(135deg, #2b50e0, #16277a)"
  }' \\
  -o imagen.png`

const CANVA_REQUEST = `curl https://api.imgx.mrchasp.com/v1/templates \\
  -H "Authorization: Bearer TU_CLAVE" \\
  -H "Content-Type: application/json" \\
  -d '{ "name": "mi-diseno", "url": "https://canva.link/TU_ENLACE", "page": 1 }'`

const POST_REQUEST = `curl https://api.imgx.mrchasp.com/v1/posts \\
  -H "Authorization: Bearer TU_CLAVE" \\
  -H "Idempotency-Key: post-001" \\
  -H "Content-Type: application/json" \\
  -d '{
    "template": "quote-card",
    "data": { "quote": "Hola", "author": "imgx" },
    "kind": "feed",
    "caption": "La descripción del post",
    "firstComment": "El primer comentario",
    "scheduledFor": "2027-03-01T10:00:00-06:00"
  }'`

const Request = ({ code }: { code: string }) => <pre tabIndex={0}><code>{code}</code></pre>

export const Example = () => <Request code={REQUEST} />
export const PostExample = () => <Request code={POST_REQUEST} />
export const CanvaExample = () => <Request code={CANVA_REQUEST} />
