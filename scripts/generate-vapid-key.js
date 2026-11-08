// Prints a NEW VAPID key pair. Run once:  node scripts/generate-vapid-keys.js
// Works in Termux (node) or any computer. No packages needed.
const crypto = require("crypto");
const ecdh = crypto.createECDH("prime256v1");
ecdh.generateKeys();
const b64u = (b) => Buffer.from(b).toString("base64url");
console.log("\nPut these in Vercel -> Project -> Settings -> Environment Variables (Production):\n");
console.log("VAPID_PUBLIC_KEY  = " + b64u(ecdh.getPublicKey()));
console.log("VAPID_PRIVATE_KEY = " + b64u(ecdh.getPrivateKey()) + "      <- SECRET: never put this in GitHub or share it");
console.log("VAPID_SUBJECT     = mailto:your-real-email@example.com");
console.log("PUSH_WEBHOOK_SECRET = " + b64u(crypto.randomBytes(32)) + "      <- SECRET: also paste it into the SQL (STEP 2)\n");
console.log("Also add (from Supabase -> Project Settings -> API):");
console.log("SUPABASE_URL = https://YOUR-PROJECT.supabase.co");
console.log("SUPABASE_SERVICE_ROLE_KEY = (the 'service_role' key)   <- SECRET: server only\n");
