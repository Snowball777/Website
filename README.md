<!-- coderabbit-ai-generated:v1 -->

# BLTES Group website

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8b50aeb4aab4aa6e67f44e55c24ddece8641d23b4705dd2b04643150555e9934 -->

A presentation mockup and static site generator for the BLTES Group corporate website, based on the supplied Hercules design. It builds independent HTML pages and provides a small Node HTTP server for previews and enquiry handling. The shared layout and page markup live in `src/pages/`; all images and fonts are served locally.

## Valve walkthrough

The homepage plays a scroll-controlled sequence rendered from a conceptual 3D valve model. It lazy-loads WebP frame sheets near the walkthrough, and shows an assembled view with reduced motion or when animation is unavailable. No browser WebGL context is needed.

To regenerate the sheets, run `python scripts/render-valve.py` with Pillow, NumPy and ModernGL installed in an EGL-capable environment. The checked-in sheets are sufficient for the normal website build.

<!-- /coderabbit-ai-generated:v1 -->

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000/. Run `npm test` to rebuild and verify page links, assets and the enquiry flow. To build without running a server, use `npm run build`. Use `npm start` to serve an existing build.

## Enquiries

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:751d9462e50eeeab85c772ff9b746258f8969a73f92c39f93cdbb901875ca4aa -->

Review mode (`npm run dev`) prepares a draft addressed to `sales@bltes.co.za` and ignores SMTP configuration. It sends nothing. The field rules follow the public Hercules contact form; the local server does not call the Hercules project’s Convex action.

<!-- /coderabbit-ai-generated:v1 --> For direct sending, configure the server with both `SMTP_URL` and `CONTACT_FROM` (an address authorised by the SMTP provider), then start the server. The destination is `sales@bltes.co.za`; the visitor’s address is used as the reply-to. Keep SMTP credentials in the hosting environment. Verify the sender and a real delivery before publishing.

## Before publishing

Preview pages include a noindex directive. Set `BLTES_INDEXABLE=1` at build time when the site is ready for search indexing. Confirm the manufacturer imagery and logo permissions before public use. Photo credits and source links are available from the site footer. Supply approved portraits and biographies to add individual team profiles.
