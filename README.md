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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:35238c3bff90d73ac8664c4c9ea9c2dceaa7a46b1c4b62c724678775ca9dc488 -->

Requires Node.js 22.13 or newer for the built-in SQLite database.

<!-- /coderabbit-ai-generated:v1 -->

```sh
npm ci
npm run dev
```

Open http://localhost:3000/. Run `npm test` to rebuild and verify page links, assets and the enquiry flow. To build without running a server, use `npm run build`. Use `npm start` to serve an existing build.

## Enquiries

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:751d9462e50eeeab85c772ff9b746258f8969a73f92c39f93cdbb901875ca4aa -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3dd3f62ba3ce47728280e33bfdd03f4e291ba547b4bf227cab2cf00c950a0dfa -->

The contact form saves valid enquiries to an SQLite database. It does not send email. The default database is `.data/enquiries.sqlite`; set `BLTES_DATA_DIR` to a private, persistent directory when hosting the site. Run `npm run enquiries` on the host to view saved enquiries. Access to the directory and this command must be limited to authorised staff.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d5c264e716a5888a582e42af9a8f4c93230d047bf2f6d50d59375300e242d948 -->

The form uses the public Hercules field rules with an independently built backend. Local Node hosting uses SQLite. Each hosting instance needs access to the same persistent database; files on temporary or serverless storage can disappear. Back up the database and arrange for staff to check it before accepting live enquiries.

### Vercel

The Vercel build serves the generated `dist` folder and uses a serverless function for enquiries. SQLite cannot provide durable storage on Vercel. For enquiry submissions, create a private Upstash Redis database and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in the Vercel project environment, then redeploy. The endpoint must be HTTPS and the token must permit read and write access. The form reports that an enquiry could not be saved until storage is configured. It never sends email.

To view Vercel enquiries, run `npm run enquiries:vercel` with the same environment variables in a secure administrator environment, or use the Upstash console to read the `bltes:enquiries` list. These records contain personal information; restrict database access and backups to authorised staff.

If Vercel does not redeploy automatically, check that its Git production branch is `coderabbit/bltes-premium-website-redesign/571e623c`, which is this repository's default branch. Project settings should use the repository root, the Other framework preset, `npm run build` as the build command and `dist` as the output directory.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --><!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a6828a3183b86ffc838b60cd688d588659f3f56d1da1c3bf564383c1af43a86a -->



The website does not send enquiry notifications by email.

<!-- /coderabbit-ai-generated:v1 -->

## Before publishing

Preview pages include a noindex directive. Set `BLTES_INDEXABLE=1` at build time when the site is ready for search indexing. Confirm the manufacturer imagery and logo permissions before public use. Photo credits and source links are available from the site footer. Supply approved portraits and biographies to add individual team profiles.
