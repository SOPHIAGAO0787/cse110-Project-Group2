import { describe, expect, it, vi } from "vitest";
import { ProgressSync } from "./ProgressSync";
import type { SaveData } from "../model/saveGame";

const save: SaveData = {
  progress: { stars: { map1: 3 }, bonusCoins: 0, tutorialDone: true },
  towers: { shopCoins: 200, levels: { circle: 0 } },
};

describe("ProgressSync", () => {
  it("serializes purchases and uses each returned revision", async () => {
    let finish!: (value: { revision: number }) => void;
    const write = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce({ revision: 2 });
    const sync = new ProgressSync({ save: write }, 0, vi.fn());
    sync.save(save);
    sync.save({ ...save, towers: { ...save.towers, shopCoins: 125 } });
    expect(write).toHaveBeenCalledTimes(1);
    finish({ revision: 1 });
    await sync.flush();
    expect(write.mock.calls[0]).toEqual([save, 0]);
    expect(write.mock.calls[1][0].towers.shopCoins).toBe(125);
    expect(write.mock.calls[1][1]).toBe(1);
  });

  it("keeps a failed save for retry and does not advance its revision", async () => {
    const write = vi
      .fn()
      .mockRejectedValueOnce(new Error("Server offline"))
      .mockResolvedValueOnce({ revision: 5 });
    const report = vi.fn();
    const sync = new ProgressSync({ save: write }, 4, report);
    sync.save(save);
    await expect(sync.flush()).rejects.toThrow("Server offline");
    await sync.flush();
    expect(write).toHaveBeenLastCalledWith(save, 4);
    expect(report).toHaveBeenLastCalledWith("Progress saved");
  });
});
