// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountScreen } from "./AccountScreen";

afterEach(() => document.body.replaceChildren());
function create(submit = vi.fn().mockResolvedValue(undefined)) {
  const guest = vi.fn();
  const screen = new AccountScreen(submit, guest);
  document.body.append(screen.element);
  return { screen, submit, guest };
}
function click(selector: string) {
  document.querySelector<HTMLButtonElement>(selector)!.click();
}
function fill(name: string, value: string) {
  document.querySelector<HTMLInputElement>(`[name="${name}"]`)!.value = value;
}
async function send() {
  document
    .querySelector("form")!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await Promise.resolve();
  await Promise.resolve();
}

describe("AccountScreen", () => {
  it("switches to signup and submits email, username and password", async () => {
    const { submit } = create();
    click(".auth-toggle");
    expect(document.querySelector("h1")!.textContent).toBe("Create your account");
    fill("email", "player@example.test");
    fill("username", "Player_One");
    fill("password", "password123");
    await send();
    expect(submit).toHaveBeenCalledExactlyOnceWith(true, {
      email: "player@example.test",
      username: "Player_One",
      password: "password123",
    });
    expect(document.querySelector<HTMLInputElement>('[name="password"]')!.value).toBe("");
  });
  it("shows login errors without hiding the form, and supports guest play", async () => {
    const { guest } = create(
      vi.fn().mockRejectedValue(new Error("Email or password is incorrect.")),
    );
    fill("email", "player@example.test");
    fill("password", "password123");
    await send();
    expect(document.querySelector('[role="status"]')!.textContent).toContain("incorrect");
    click(".auth-guest");
    expect(guest).toHaveBeenCalledTimes(1);
  });
  it("can reveal the password without submitting and clears it when hidden", () => {
    const { screen, submit } = create();
    fill("password", "password123");
    click(".show-password");
    expect(document.querySelector<HTMLInputElement>('[name="password"]')!.type).toBe("text");
    expect(submit).not.toHaveBeenCalled();
    screen.hide();
    expect(document.querySelector<HTMLInputElement>('[name="password"]')!.value).toBe("");
  });
});
