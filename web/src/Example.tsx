const REQUEST = `curl https://api.imgx.mrchasp.com/v1/render/quote-card \\
  -H "Authorization: Bearer TU_CLAVE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "quote": "Envías **texto**. Recibes una **imagen**.",
    "author": "imgx",
    "bgGradient": "linear-gradient(135deg, #0b3d2e, #1f7a5a)"
  }' \\
  -o imagen.png`

export const Example = () => <pre tabIndex={0}><code>{REQUEST}</code></pre>
