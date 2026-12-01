// @vitest-environment jsdom
import Konva from "konva";
import "vitest-canvas-mock";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { ENEMIES } from "../../model/loadContent";
import { TutorialView } from "./TutorialView";

let tutorial: TutorialView;
let onDone: Mock<() => void>;

// Clicks the visible button with this label
function click(label: string): void {
  const texts = tutorial.group.find<Konva.Text>("Text");
  for (const text of texts) {
    const button = text.getParent();
    if (text.text() === label && button !== null && button.isVisible()) {
      button.fire("click");
      return;
    }
  }
  throw new Error(`No visible "${label}" button`);
}

function openEnemyGuide(): void {
  click("Show me");
  tutorial.advance("question");
  tutorial.advance("towerPlaced");
  tutorial.advance("waveStarted");
  tutorial.advance("speed");
  expect(tutorial.stepText()).toContain("Click a tower on the map");
  click("Next");
}

beforeEach(() => {
  tutorial = new TutorialView();
  onDone = vi.fn<() => void>();
  tutorial.start(onDone);
});

describe("TutorialView", () => {
  it("starts with the offer to take the tour", () => {
    expect(tutorial.isShowing()).toBe(true);
    expect(tutorial.stepText()).toBe("New here? Take the 1-minute tour.");
  });

  it("shows the enemy guide as the final step", () => {
    openEnemyGuide();
    expect(tutorial.stepText()).toBe("Meet the enemies");
    const guide = tutorial.group.findOne<Konva.Group>(".enemy-guide")!;
    expect(guide.visible()).toBe(true);
    const shapes = [Konva.Circle, Konva.Line, Konva.RegularPolygon];
    ENEMIES.forEach((enemy, index) => {
      const row = guide.findOne<Konva.Group>(`.enemy-guide-${enemy.id}`)!;
      const icon = row.getChildren()[1] as Konva.Shape;
      expect(icon).toBeInstanceOf(shapes[index]);
      expect(icon.fill()).toBe(enemy.color);
      expect(row.find<Konva.Text>("Text")[0].text()).toContain(enemy.name);
    });
    const descriptions = guide
      .find<Konva.Text>("Text")
      .map((text) => text.text())
      .join(" ");
    expect(descriptions).toContain("Balanced health and speed");
    expect(descriptions).toContain("Moves fastest");
    expect(descriptions).toContain("Most health and slowest speed");
    tutorial.advance("speed");
    expect(tutorial.stepText()).toBe("Meet the enemies");
    expect(onDone).not.toHaveBeenCalled();
    click("Done");
    expect(tutorial.isShowing()).toBe(false);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("starts with tower placement and keeps the enemy guide hidden", () => {
    click("Show me");
    expect(tutorial.stepText()).toContain("Drag a tower");
    expect(tutorial.group.findOne(".enemy-guide")!.isVisible()).toBe(false);
  });

  it("waits for the step's own action", () => {
    click("Show me");
    tutorial.advance("speed"); // a later step's action: this step stays
    expect(tutorial.stepText()).toContain("Drag a tower");

    tutorial.advance("question");
    expect(tutorial.stepText()).toBe(
      "Answer the question to build the tower. You can type π, fractions or decimals.",
    );
    tutorial.advance("towerPlaced");
    expect(tutorial.stepText()).toContain("Press Start Wave");
  });

  it("remembers an action done early, so its step passes as soon as it comes up", () => {
    click("Show me");
    tutorial.advance("speed"); // Space pressed during the first step
    tutorial.advance("question");
    tutorial.advance("towerPlaced");
    tutorial.advance("waveStarted");
    expect(tutorial.stepText()).toBe(
      "Each enemy you stop gives coins. Click a tower on the map for upgrade and sell options.",
    );
  });

  it("ends with Skip on the offer", () => {
    click("Skip");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(tutorial.isShowing()).toBe(false);
  });

  it("ends with Skip tutorial on any step", () => {
    click("Show me");
    tutorial.advance("question");
    click("Skip tutorial");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(tutorial.isShowing()).toBe(false);
  });

  it("ends with Done on the last step", () => {
    click("Show me");
    tutorial.advance("question");
    tutorial.advance("towerPlaced");
    tutorial.advance("waveStarted");
    tutorial.advance("speed");
    click("Next");
    click("Done");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(tutorial.isShowing()).toBe(false);
  });

  it("hides on stop without counting as done, and starts over from the offer", () => {
    click("Show me");
    tutorial.advance("question");
    tutorial.stop();
    expect(tutorial.isShowing()).toBe(false);
    expect(onDone).not.toHaveBeenCalled();

    tutorial.start(onDone); // a new game: the question from the old one no longer counts
    expect(tutorial.stepText()).toBe("New here? Take the 1-minute tour.");
    click("Show me");
    expect(tutorial.stepText()).toContain("Drag a tower");
  });

  it("lets the player skip before the enemy guide", () => {
    click("Show me");
    click("Skip tutorial");
    expect(onDone).toHaveBeenCalledExactlyOnceWith();
    expect(tutorial.isShowing()).toBe(false);
  });

  it("fits the enemy guide inside a narrow map", () => {
    openEnemyGuide();
    tutorial.place(180, 500, 300);
    expect(tutorial.group.scaleX()).toBe(300 / 480);
    expect(tutorial.group.x()).toBe(30);
    const box = tutorial.group.getChildren()[0] as Konva.Rect;
    expect(tutorial.group.y() + box.height() * tutorial.group.scaleY()).toBe(500);
  });

  it("ignores actions while hidden", () => {
    tutorial.stop();
    tutorial.advance("question");
    expect(tutorial.isShowing()).toBe(false);
  });

  it("only the buttons take the mouse, so drops on the tiles under the box still work", () => {
    for (const node of tutorial.group.getChildren()) {
      const isButton = node instanceof Konva.Group && node.name() !== "enemy-guide";
      expect(node.listening()).toBe(isButton);
    }
  });
});
