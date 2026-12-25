# Thought Garden

Single-owner Next.js garden for text, voice and image notes. This is an upgrade of the existing Supabase project, not a fresh database installer.

## Setup

1. Use Node 22.18+ (tested with Node 26) and run `npm ci`. Copy [.env.example](.env.example) to `.env.local`. Set the Supabase project URL and public anon/publishable key. Never use a service-role key. Groq and Gemini keys are optional server secrets; providers can charge and rate-limit requests.
2. Use a **staging copy** first. In Supabase Auth, create one confirmed email/password user and disable public signups. Copy the user's UUID. All existing rows and images must belong to that person. Do not apply this migration to a shared database.
3. Check the existing schema against the assumptions below. Back up the database and storage policies. In a local copy of [garden.sql](supabase/garden.sql), replace REPLACE_OWNER_UUID with the Auth UUID, then run the transaction once in the SQL editor with pgvector available. Do not commit the substituted file. Get approval before changing production. Deploy the new app alongside the migration: older anonymous clients and public image URLs will stop working.
4. Run `npm run dev`, visit http://localhost:3000 and sign in. Production: `npm run build` then `npm start`. Building the existing fonts requires Google Fonts access. Voice needs a compatible browser and microphone permission on localhost or HTTPS. OCR downloads Tesseract's English model and worker assets on first use.

### Database assumptions and privacy

- Existing public tables: thoughts (generated id, created_at, content, is_favourite, collection, category_id referencing categories, image_url), categories and collections (generated id, name, description, created_at), thought_collections (thought_id, collection_id). Use unique category/collection names. Column defaults must allow inserts by authenticated users. If IDs use sequences, verify sequence usage grants. The client reads ordered pages of 500; retain a Supabase row limit of at least 500.
- The migration keeps original rows, adds metadata, a separate 768-dimensional vector table and security-invoker functions. It revokes anonymous table access, adds restrictive owner checks even alongside existing permissive policies and makes thought-images private. Review pre-existing restrictive policies, views and privileged functions separately. Check that anonymous and second-user reads and writes fail, including direct Storage requests. Existing public bucket URLs are resolved by path into 24-hour signed URLs; reload to renew. Previously downloaded or externally cached copies cannot be revoked.
- Text edits and collection changes commit together. Editing or deleting a merge parent releases its originals. Automatic merging groups redundant text under one visible note; expand **merged originals** to compare and restore. No original row, favourite, category or collection assignment is overwritten by grouping. Images are kept separate. Existing archives are not retroactively merged or retagged.
- Images up to 10 MB are read locally before upload. Edit the image note to correct OCR. If recognition fails, you can still save the original. Failed writes and deletions attempt file cleanup; if connectivity fails during cleanup inspect the bucket for unreferenced files.

## AI, retrieval and cost

[Server route](app/api/garden/route.ts) checks the caller's Supabase bearer token through the owner RPC before accessing providers. [Client orchestration](services/aiService.ts) uses Gemini embedding-001 for cosine retrieval and Groq GPT-OSS 20B for structured reasoning. The server receives bounded inputs, not the archive. Gemini receives up to 5,000 characters of each indexed thought (including OCR) and search text; Groq receives category names, target text and up to six related or eight retrieved excerpts (1,300 characters each). Image bytes are not sent to either model. Leave keys unset to avoid sending text to providers. Changing embedding models requires reindexing in a compatible vector space.

- Up to ten unindexed active notes are processed per opening, stopping at the first failure. Older notes remain keyword-searchable while indexing catches up. Changed text invalidates the vector. Favourites and collection-only updates do not. Root explanations are cached with source revisions. Exact text duplicates work without AI; paraphrases require both cosine >= 0.88 and explicit model confirmation. These thresholds are heuristics, not guarantees.
- Search is scoped to the current tab and filters. Simple matches are immediate. Longer queries use debounced vector retrieval, followed by relevance filtering and an optional grounded answer. “Last month” uses local calendar boundaries. Explore searches across images and text; select up to eight results to synthesize and plant. AI output can be wrong: compare the original cards.
- Forgotten Seeds selects notes at least two weeks old locally. Daily crossover uses two sources, preferring different categories. Browser storage caches the daily result and recently shown IDs; clearing it or using a different browser resets the limits. A weak pairing or failed request may yield no recommendation.
- Without AI, capture falls back to general or the manual category. Keyword filtering, editing, exact grouping, favourites, voice and OCR remain available. Full semantic discovery requires both keys. No background worker or retry loop.

## Validation

- `npm run lint`, `npx tsc --noEmit`, `npm run build`, `node --test tests/discovery.mjs`.
- Disposable PostgreSQL test: install `@electric-sql/pglite` and `@electric-sql/pglite-pgvector` in a temporary npm prefix, set NODE_PATH to its node_modules directory, then run `node tests/database.mjs`. Uses an in-memory fixture, not Supabase.
- Browser fixture: install playwright-core in the same temporary prefix, have Chrome installed, build the app and run `node tests/browser.mjs`. It starts a loopback server on port 3467, intercepts external requests and simulates AI downtime.
- Optional paid provider check: `node --env-file=.env.local tests/providers.mjs`. Only synthetic notes are used; a localhost stub substitutes for the Supabase owner check. Provider output is nondeterministic.
- Staging smoke check: sign in, reload a saved note, star it, change its category and collections, edit and delete it. Save “Consistency matters more than motivation.” twice and undo the merge. Ask “What have I learned about discipline?” Compare results to an unrelated plant note. Test a screenshot of “ESP32 plant sensor”, correct the text and search in Explore. Verify private previews after reload, source selection, crossover, and microphone input on a supported device.
