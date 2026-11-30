import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import towers from "../src/data/towers.json" with { type: "json" };
import upgrades from "../src/data/towerUpgrades.json" with { type: "json" };

const scrypt = promisify(scryptCallback);
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
const digest = (token) => createHash("sha256").update(token).digest("hex");
export class AccountError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function validateProgress(save) {
  const { progress, towers: savedTowers } = save ?? {};
  if (!progress || !savedTowers) throw new AccountError("The save is incomplete.");
  const integer = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
  if (
    !integer(savedTowers.shopCoins, 2147483647) ||
    !integer(progress.bonusCoins, 50) ||
    typeof progress.tutorialDone !== "boolean"
  )
    throw new AccountError("Invalid saved coins or tutorial state.");
  const entries = (value) => {
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new AccountError("Invalid saved progress.");
    return Object.entries(value);
  };
  for (const [map, stars] of entries(progress.stars)) {
    if (!["map1", "map2", "map3", "map4"].includes(map) || !integer(stars, 3))
      throw new AccountError("Invalid map progress.");
  }
  for (const [id, level] of entries(savedTowers.levels)) {
    const tower = towers.find((tower) => tower.id === id);
    const max = upgrades.find((entry) => entry.towerId === id)?.upgrades.length ?? 0;
    if (!tower || !integer(level, max)) throw new AccountError("Invalid tower level.");
  }
  if (savedTowers.levels.circle === undefined)
    throw new AccountError("The circle tower must stay unlocked.");
  return { progress, towers: savedTowers };
}

export function openAccountDatabase(filename) {
  if (filename !== ":memory:") mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const publicUser = ({ id, email, username }) => ({ id, email, username });
  return {
    db,
    async signUp({ email, username, password } = {}) {
      if (
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        email.length > 254
      )
        throw new AccountError("Enter a valid email address.");
      if (typeof username !== "string" || !/^[a-zA-Z0-9_]{3,24}$/.test(username.trim()))
        throw new AccountError("Use 3–24 letters, numbers, or underscores for your username.");
      if (typeof password !== "string" || password.length < 8 || password.length > 128)
        throw new AccountError("Use a password between 8 and 128 characters.");
      email = email.trim().toLowerCase();
      username = username.trim();
      const salt = randomBytes(16).toString("hex");
      const hash = (await scrypt(password, salt, 64)).toString("hex");
      const id = randomUUID();
      db.exec("BEGIN");
      try {
        db.prepare(
          "INSERT INTO users (id, email, username, password_hash, password_salt) VALUES (?, ?, ?, ?, ?)",
        ).run(id, email, username, hash, salt);
        db.prepare("INSERT INTO user_progress (user_id) VALUES (?)").run(id);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        if (String(error.message).includes("UNIQUE"))
          throw new AccountError("That email or username is already in use.", 409);
        throw error;
      }
      return publicUser({ id, email, username });
    },
    async signIn({ email, password } = {}) {
      if (typeof email !== "string" || typeof password !== "string" || password.length > 128)
        throw new AccountError("Email or password is incorrect.", 401);
      const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase());
      // Do the same expensive work for an unknown email, too.
      const hash = await scrypt(password, row?.password_salt ?? "missing-account", 64);
      if (!row || !timingSafeEqual(hash, Buffer.from(row.password_hash, "hex")))
        throw new AccountError("Email or password is incorrect.", 401);
      return publicUser(row);
    },
    createSession(userId) {
      db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
      const token = randomBytes(32).toString("hex");
      db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(
        digest(token),
        userId,
        Date.now() + SESSION_SECONDS * 1000,
      );
      return token;
    },
    userForSession(token) {
      if (!token || token.length !== 64) return null;
      const row = db
        .prepare(
          "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ?",
        )
        .get(digest(token), Date.now());
      return row ? publicUser(row) : null;
    },
    deleteSession(token) {
      if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(token));
    },
    loadProgress(userId) {
      const row = db.prepare("SELECT * FROM user_progress WHERE user_id = ?").get(userId);
      return {
        revision: row.revision,
        save: {
          progress: {
            stars: JSON.parse(row.map_stars),
            bonusCoins: row.bonus_coins,
            tutorialDone: Boolean(row.tutorial_done),
          },
          towers: { shopCoins: row.shop_coins, levels: JSON.parse(row.tower_levels) },
        },
      };
    },
    saveProgress(userId, revision, data) {
      if (!Number.isSafeInteger(revision) || revision < 0)
        throw new AccountError("Invalid save revision.");
      const { progress, towers } = validateProgress(data);
      const result = db
        .prepare(
          `UPDATE user_progress SET shop_coins = ?, bonus_coins = ?, tutorial_done = ?,
        map_stars = ?, tower_levels = ?, revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE user_id = ? AND revision = ?`,
        )
        .run(
          towers.shopCoins,
          progress.bonusCoins,
          Number(progress.tutorialDone),
          JSON.stringify(progress.stars),
          JSON.stringify(towers.levels),
          userId,
          revision,
        );
      if (result.changes !== 1)
        throw new AccountError(
          "This account was saved in another tab. Reload before continuing so its progress is not overwritten.",
          409,
        );
      return { revision: revision + 1 };
    },
    close() {
      db.close();
    },
  };
}
