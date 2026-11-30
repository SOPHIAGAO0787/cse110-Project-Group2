import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { openAccountDatabase, AccountError, SESSION_SECONDS } from "./database.mjs";

const COOKIE = "geometry_session";
function sessionToken(request) {
  return request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
}
function cookie(token, age = SESSION_SECONDS) {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${age}`;
}
async function readBody(request) {
  if (!request.headers["content-type"]?.startsWith("application/json"))
    throw new AccountError("Send JSON data.", 415);
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (Buffer.byteLength(text) > 64 * 1024) throw new AccountError("Request is too large.", 413);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AccountError("Invalid JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new AccountError("Send a JSON object.");
  return data;
}

export function createAccountServer({
  databasePath = resolve(".local/game.sqlite"),
  origins = ["http://127.0.0.1:5178", "http://localhost:5178"],
} = {}) {
  const store = openAccountDatabase(databasePath);
  const attempts = new Map();
  const server = createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const send = (data, status = 200) => {
      response.statusCode = status;
      response.end(JSON.stringify(data));
    };
    try {
      const path = new URL(request.url, "http://localhost").pathname;
      if (request.method !== "GET" && !origins.includes(request.headers.origin))
        throw new AccountError("Request origin is not allowed.", 403);
      if (request.method === "POST" && ["/api/auth/login", "/api/auth/signup"].includes(path)) {
        const ip = request.socket.remoteAddress;
        const now = Date.now();
        let attempt = attempts.get(ip);
        if (!attempt || now > attempt.until) {
          attempt = { count: 0, until: now + 10 * 60 * 1000 };
          attempts.set(ip, attempt);
        }
        if (++attempt.count > 15)
          throw new AccountError("Too many attempts. Please try again in ten minutes.", 429);
        const input = await readBody(request);
        const user = path.endsWith("signup")
          ? await store.signUp(input)
          : await store.signIn(input);
        response.setHeader("Set-Cookie", cookie(store.createSession(user.id)));
        send({ user }, path.endsWith("signup") ? 201 : 200);
        return;
      }
      const token = sessionToken(request);
      const user = store.userForSession(token);
      if (path === "/api/auth/session" && request.method === "GET") {
        send({ user });
        return;
      }
      if (path === "/api/auth/logout" && request.method === "POST") {
        store.deleteSession(token);
        response.setHeader("Set-Cookie", cookie("", 0));
        send({ ok: true });
        return;
      }
      if (path === "/api/progress") {
        if (!user) throw new AccountError("Please log in again.", 401);
        if (request.method === "GET") {
          send(store.loadProgress(user.id));
          return;
        }
        if (request.method === "PUT") {
          const { revision, save } = await readBody(request);
          send(store.saveProgress(user.id, revision, save));
          return;
        }
      }
      throw new AccountError("Not found.", 404);
    } catch (error) {
      if (!(error instanceof AccountError)) console.error("Account request failed:", error.message);
      send(
        {
          error:
            error instanceof AccountError
              ? error.message
              : "The server could not complete that request.",
        },
        error instanceof AccountError ? error.status : 500,
      );
    }
  });
  server.on("close", () => store.close());
  return { server, store };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.API_PORT ?? 3001);
  const { server } = createAccountServer({
    databasePath: process.env.DATABASE_PATH ?? resolve(".local/game.sqlite"),
    origins: (process.env.APP_ORIGINS ?? "http://127.0.0.1:5178,http://localhost:5178").split(","),
  });
  server.listen(port, "127.0.0.1", () =>
    console.log(
      `Local account API: http://127.0.0.1:${port}\nSQLite: ${process.env.DATABASE_PATH ?? resolve(".local/game.sqlite")}`,
    ),
  );
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close());
}
