# EliteFounders - production protection notes

This file is for you only. It is NOT published (only the `dist` folder is published).

## What was added / changed
- NEW `scripts/build.js`  - the production build (minify, bundle, rename variables, strip comments/console, version numbers, checks).
- NEW `package.json`      - one build-time tool: `esbuild` (exact version 0.28.2). It never reaches the website or the phones.
- NEW `.gitignore`        - keeps `node_modules/` and `dist/` out of GitHub.
- CHANGED `vercel.json`   - two lines added at the top: `buildCommand` and `outputDirectory: "dist"`. Headers, regions and function settings are untouched.
- NOT changed: every file in `js/`, `css/`, `index.html`, `sw.js`, `api/`, `lib/`. They stay readable for you. The build makes the protected copies.

## Deploy on Vercel
1. Upload everything in this folder to GitHub (same paths). Include the new files above.
2. Vercel -> Project -> Settings -> General -> Build & Development Settings: leave Framework = Other and do NOT override
   Build Command / Output Directory there (vercel.json sets them). If you ever set them earlier, clear them.
3. Deploy. Build log must show "EliteFounders build OK". If the build fails, Vercel keeps your previous deployment live.
4. After Ready, open the site and refresh twice (new service worker).
5. Check: open https://www.elitefounders.online/lib/push-core.js  -> must be 404. And /js/auth.js -> 404.
   DevTools -> Sources: only `js/b0.js ... b6.js`, minified. No `.map` files.

Local test in Termux:  `npm install` then `npm run build`  (output in `dist/`).
Keep console messages for debugging a build:  `EF_KEEP_CONSOLE=1 npm run build`.

## Adding or editing features later
Edit the normal files in `js/` and `css/` as before. Add a new script by adding its `<script src="js/yourfile.js?v=51">` line in the same block in index.html.
The build picks it up automatically and changes the `?v=` number itself, so you no longer bump it by hand.
Files that are one self-running function `(function(){ ... })();` are bundled; a file with top-level functions/variables is kept in its own bundle automatically.

## Findings
1. PUBLIC SERVER FILES (fixed by build): with the old setup Vercel serves every non-`api/` file, so `lib/push-core.js`,
   `lib/push-events.js`, `lib/razorpay.js`, `scripts/generate-vapid-keys.js`, the README files, `js/debug-overlay.js`
   (unused old copy) and `js/icons.js` (unused) were most likely downloadable. They contained no secrets (all secrets are
   read from Vercel environment variables), but they showed your push and payment logic. Now only `dist/` is public.
2. No source maps existed. None are produced.
3. No secret keys in the frontend. The Supabase URL and `sb_publishable_...` key in `js/auth.js` are public by design;
   security for them comes ONLY from Row Level Security. Service-role key is only read from `process.env` in `api/` and `lib/`.
4. Frontend talks directly to ~40 tables (profiles, messages, notifications, premium_members, ef_officials, ...).
   Because of that, RLS is your real protection. I could NOT review your live policies (the Supabase approval prompt timed out),
   so this is unchecked. Recommended: Supabase -> Advisors -> Security, and test that a logged-in user cannot
   (a) update another user's profile, (b) write `premium_members` / verified flags, (c) read other people's messages or push subscriptions.
5. Checks like "is this the official/admin" in the browser are only for hiding buttons. They must also be enforced by RLS or an `api/` function.
6. Junk file `manifest.webmanifest  ` (name ends with spaces) and `auth/sample.txt` are not used. They are not in `dist`. You can delete them.
7. Not changed (needs your approval first): any RLS policy, auth, Google OAuth, schema. No change was needed for this task.

## Limits (be honest with yourself)
- Anyone can still read the minified code in DevTools and run a formatter on it. Names of variables are gone and comments are gone, but the logic is there.
  Browser code can never be fully hidden. Real protection = keep secrets and sensitive rules on the server (`api/`) and RLS.
- Strong obfuscation (string encryption, control-flow flattening) was NOT applied: it makes pages 2-3x slower to start on low-end Android phones,
  it can break working features, and I could not test it here. Say the word if you want it tried on one file at a time.
- Property names (e.g. `.from("profiles")`, table names, URLs) stay visible, they are visible in the Network tab anyway.
