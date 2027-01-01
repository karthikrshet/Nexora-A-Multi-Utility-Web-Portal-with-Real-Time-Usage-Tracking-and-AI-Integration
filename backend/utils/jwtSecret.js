// One secret for signing and for checking tokens
import crypto from "crypto";

function load() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET is missing. Set a long random value in the environment.");
  }
  console.warn("[auth] JWT_SECRET is missing. A random one is used, so everybody is signed out after a restart.");
  return crypto.randomBytes(32).toString("hex");
}

let secret = null;

// Read the environment at the first use, because .env is loaded after the imports
export function jwtSecret() {
  secret ??= load();
  return secret;
}
