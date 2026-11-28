const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "test-secret-at-least-32-characters-long";
process.env.CLIENT_URL = "http://localhost:5173";

const app = require("../app");
const generateToken = require("../utils/generateToken");
const { jwtSecret } = require("../config/env");

let server;

after(async () => {
  if (!server) return;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

async function openServer() {
  if (server) return server.address().port;
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  return server.address().port;
}

test("registration rejects malformed input before database access", async () => {
  const port = await openServer();
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName: "J", email: "invalid", password: "short" }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.success, false);
  assert.ok(body.errors.length >= 3);
});

test("protected endpoint rejects a missing bearer token", async () => {
  const port = await openServer();
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/me`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.success, false);
  assert.equal(body.message, "Authentication required.");
});

test("JWT and bcrypt helpers produce verifiable credentials", async () => {
  const hashedPassword = await bcrypt.hash("CareerPilot1", 12);
  assert.equal(await bcrypt.compare("CareerPilot1", hashedPassword), true);
  assert.equal(await bcrypt.compare("WrongPassword1", hashedPassword), false);

  const token = generateToken("507f1f77bcf86cd799439011");
  const decoded = jwt.verify(token, jwtSecret, { issuer: "ai-careerpilot" });
  assert.equal(decoded.sub, "507f1f77bcf86cd799439011");
});
