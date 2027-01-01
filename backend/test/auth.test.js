// Starts the server and checks sign-up, login and rights. Needs a MongoDB in MONGO_URI.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import mongoose from "mongoose";

const PORT = 5055;
const API = `http://localhost:${PORT}/api`;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/nexora_test";
let server;

const call = async (path, { method = "POST", body, token } = {}) => {
  const response = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
};

before(async () => {
  await mongoose.connect(MONGO_URI);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server = spawn("node", ["server.js"], { env: { ...process.env, MONGO_URI, PORT, JWT_SECRET: "only-for-tests" }, stdio: "inherit" });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${API}/health`)).ok) return; } catch { /* not ready yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("The server did not start");
});
after(() => server?.kill());

test("only the first person becomes an admin", async () => {
  const first = await call("/auth/register", { body: { name: "First", email: "first@example.com", password: "first-password" } });
  assert.equal(first.status, 200);
  assert.equal(first.data.user.role, "admin");

  const second = await call("/auth/register", { body: { name: "Second", email: "second@example.com", password: "second-password", role: "admin", isSuperAdmin: true } });
  assert.equal(second.status, 200);
  assert.equal(second.data.user.role, "user");
  assert.equal(second.data.user.isSuperAdmin, false);
});

test("login needs the exact name and the right password", async () => {
  const good = await call("/auth/login", { body: { email: "SECOND@example.com", password: "second-password" } });
  assert.equal(good.status, 200);
  for (const body of [
    { email: "second@example.com", password: "wrong" },
    { email: ".*", password: "first-password" },
    { username: { $ne: null }, password: "first-password" },
  ]) assert.equal((await call("/auth/login", { body })).status, 400, JSON.stringify(body));
});

test("settings are saved for the right person, and only with a valid token", async () => {
  const { data } = await call("/auth/login", { body: { email: "second@example.com", password: "second-password" } });
  const saved = await call("/auth/preferences", { method: "PUT", token: data.token, body: { darkMode: true } });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.user.email, "second@example.com");
  assert.equal(saved.data.user.darkMode, true);
  assert.equal((await call("/auth/preferences", { method: "PUT", token: "wrong", body: { darkMode: true } })).status, 401);
});
