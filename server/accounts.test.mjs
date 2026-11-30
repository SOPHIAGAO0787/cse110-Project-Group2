import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openAccountDatabase } from "./database.mjs";
import { createAccountServer } from "./index.mjs";

const credentials = {
  email: "player@example.test",
  username: "Player_One",
  password: "test-password-123",
};
const save = {
  progress: { stars: { map1: 3 }, bonusCoins: 10, tutorialDone: true },
  towers: { shopCoins: 125, levels: { circle: 1, triangle: 0 } },
};

test("accounts, hashed passwords, sessions and progress survive reopening the SQLite file", async () => {
  const folder = mkdtempSync(join(tmpdir(), "geometry-accounts-"));
  let store = openAccountDatabase(join(folder, "game.sqlite"));
  try {
    const user = await store.signUp(credentials);
    const row = store.db.prepare("SELECT * FROM users").get();
    assert.notEqual(row.password_hash, credentials.password);
    assert.equal(row.password_hash.length, 128);
    assert.equal(JSON.stringify(user).includes("password"), false);
    const token = store.createSession(user.id);
    assert.notEqual(store.db.prepare("SELECT token_hash FROM sessions").get().token_hash, token);
    assert.deepEqual(store.saveProgress(user.id, 0, save), { revision: 1 });
    store.close();
    store = openAccountDatabase(join(folder, "game.sqlite"));
    assert.equal(
      (await store.signIn({ ...credentials, email: "PLAYER@EXAMPLE.TEST" })).id,
      user.id,
    );
    assert.equal(store.userForSession(token).id, user.id);
    assert.deepEqual(store.loadProgress(user.id), { revision: 1, save });
    store.deleteSession(token);
    assert.equal(store.userForSession(token), null);
  } finally {
    store.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test("rejects duplicate accounts, wrong passwords, invalid saves and stale writes", async () => {
  const store = openAccountDatabase(":memory:");
  try {
    const user = await store.signUp(credentials);
    await assert.rejects(
      store.signUp({ ...credentials, email: "PLAYER@example.test", username: "OtherPlayer" }),
      /already in use/,
    );
    await assert.rejects(store.signIn({ ...credentials, password: "wrong" }), /incorrect/);
    await assert.rejects(store.signUp({ ...credentials, password: "short" }), /password between/);
    await assert.rejects(store.signUp({ ...credentials, username: "<script>" }), /username/);
    assert.throws(
      () =>
        store.saveProgress(user.id, 0, {
          ...save,
          towers: { shopCoins: -1, levels: { circle: 0 } },
        }),
      /Invalid saved/,
    );
    assert.throws(
      () =>
        store.saveProgress(user.id, 0, {
          ...save,
          towers: { shopCoins: 20, levels: { circle: 999 } },
        }),
      /Invalid tower/,
    );
    store.saveProgress(user.id, 0, save);
    assert.throws(() => store.saveProgress(user.id, 0, save), /another tab/);
    assert.deepEqual(store.loadProgress(user.id), { revision: 1, save });
  } finally {
    store.close();
  }
});

test("HTTP API isolates two users, restores sessions and invalidates logout cookies", async (t) => {
  const origin = "http://127.0.0.1:5178";
  const { server, store } = createAccountServer({ databasePath: ":memory:", origins: [origin] });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, method = "GET", body, cookie = "", requestOrigin = origin) {
    const response = await fetch(base + path, {
      method,
      headers: { Origin: requestOrigin, Cookie: cookie, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie"),
      data: await response.json(),
    };
  }
  assert.equal((await request("/api/progress")).status, 401);
  assert.equal(
    (await request("/api/auth/signup", "POST", credentials, "", "http://other-site.test")).status,
    403,
  );
  const first = await request("/api/auth/signup", "POST", credentials);
  assert.equal(first.status, 201);
  assert.match(first.cookie, /HttpOnly; SameSite=Strict/);
  const cookie = first.cookie.split(";")[0];
  assert.equal(
    (await request("/api/auth/session", "GET", undefined, cookie)).data.user.username,
    credentials.username,
  );
  assert.equal((await request("/api/progress", "PUT", { revision: 0, save }, cookie)).status, 200);
  const second = await request("/api/auth/signup", "POST", {
    ...credentials,
    email: "second@example.test",
    username: "Player_Two",
  });
  const secondCookie = second.cookie.split(";")[0];
  const secondSave = await request("/api/progress", "GET", undefined, secondCookie);
  assert.equal(secondSave.data.save.towers.shopCoins, 200);
  assert.deepEqual(secondSave.data.save.progress.stars, {});
  // A user ID supplied by the caller has no effect: the session owns the write.
  await request(
    "/api/progress",
    "PUT",
    { revision: 0, save, user_id: first.data.user.id },
    secondCookie,
  );
  assert.equal(store.loadProgress(first.data.user.id).revision, 1);
  assert.equal(store.loadProgress(second.data.user.id).revision, 1);
  assert.equal((await request("/api/progress", "PUT", { revision: 0, save }, cookie)).status, 409);
  await request("/api/auth/logout", "POST", {}, cookie);
  assert.equal((await request("/api/progress", "GET", undefined, cookie)).status, 401);
  assert.equal((await request("/api/progress", "GET", undefined, secondCookie)).status, 200);
});
