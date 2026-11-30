// @vitest-environment jsdom
import "vitest-canvas-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { SAVE_KEY, type SaveData } from "../model/saveGame";
import { MAPS } from "../model/loadContent";
import { Progress } from "../model/Progress";
import { TowerProgress } from "../model/TowerProgress";

let app: App | null;
beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="game"></div>';
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  app?.destroy();
  app = null;
  vi.restoreAllMocks();
});

function freshSave(): SaveData {
  return { progress: new Progress(MAPS).toSave(), towers: new TowerProgress().toSave() };
}

describe("account progress in App", () => {
  it("loads the account before any screen can save and keeps the guest save untouched", () => {
    const guest = freshSave();
    guest.towers.shopCoins = 777;
    localStorage.setItem(SAVE_KEY, JSON.stringify(guest));
    const account = freshSave();
    account.towers.shopCoins = 80;
    account.towers.levels.triangle = 1;
    account.progress.stars.map1 = 3;
    const onSave = vi.fn();
    app = new App("game", { initialSave: account, saveKey: "account-one", onSave });
    app.switchTo("shop");
    expect(onSave).toHaveBeenLastCalledWith(account);
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!)).toEqual(guest);
    expect(JSON.parse(localStorage.getItem("account-one")!)).toEqual(account);
  });

  it("does not carry the previous account's coins or unlocks into the next account", () => {
    const first = freshSave();
    first.towers.shopCoins = 5;
    first.towers.levels.triangle = 2;
    app = new App("game", { initialSave: first, saveKey: "first" });
    app.destroy();
    const onSave = vi.fn();
    app = new App("game", { initialSave: freshSave(), saveKey: "second", onSave });
    app.switchTo("shop");
    expect(onSave.mock.calls[0][0].towers).toEqual({ shopCoins: 200, levels: { circle: 0 } });
  });
});
