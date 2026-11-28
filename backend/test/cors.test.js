const assert = require("node:assert/strict");
const { after, test } = require("node:test");

const frontendOrigin = "http://localhost:5173";
process.env.CLIENT_URL = frontendOrigin;
const app = require("../app");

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

test("CORS preflight allows the configured Vite origin before auth routes", async () => {
  const port = await openServer();
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
    method: "OPTIONS",
    headers: {
      Origin: frontendOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,authorization",
    },
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), frontendOrigin);
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  assert.deepEqual(
    response.headers.get("access-control-allow-methods").split(",").map((method) => method.trim()),
    ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  );
  assert.deepEqual(
    response.headers.get("access-control-allow-headers").split(",").map((header) => header.trim().toLowerCase()).sort(),
    ["authorization", "content-type"],
  );
}
);

test("actual registration POST is processed normally and keeps CORS headers", async () => {
  const port = await openServer();
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
    method: "POST",
    headers: { Origin: frontendOrigin, "Content-Type": "application/json" },
    body: JSON.stringify({ fullName: "A", email: "invalid", password: "short" }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(response.headers.get("access-control-allow-origin"), frontendOrigin);
  assert.equal(body.success, false);
  assert.ok(body.errors.length >= 3);
}
);

test("CORS rejects an origin other than the configured frontend", async () => {
  const port = await openServer();
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:5174",
      "Access-Control-Request-Method": "POST",
    },
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
}
);
