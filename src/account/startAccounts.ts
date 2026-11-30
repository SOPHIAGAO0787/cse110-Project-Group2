import { App } from "../app/App";
import { AccountApi, type AccountUser } from "./AccountApi";
import { AccountScreen } from "./AccountScreen";
import { ProgressSync } from "./ProgressSync";

export async function startAccounts(containerId: string): Promise<void> {
  const api = new AccountApi();
  const host = document.getElementById(containerId)!;
  host.hidden = true;
  let app: App | null = null;
  let sync: ProgressSync | null = null;
  const bar = document.createElement("aside");
  bar.className = "account-bar";
  bar.hidden = true;
  bar.setAttribute("aria-label", "Account");
  const name = document.createElement("strong");
  const status = document.createElement("span");
  status.className = "account-status";
  status.hidden = true;
  status.setAttribute("role", "status");
  const retry = document.createElement("button");
  retry.textContent = "Retry save";
  retry.hidden = true;
  const logout = document.createElement("button");
  logout.className = "account-action";
  bar.append(name, status, retry, logout);
  document.body.append(bar);

  function showLogin(message = "") {
    app?.destroy();
    app = null;
    sync = null;
    host.hidden = true;
    bar.hidden = true;
    screen.show(message);
  }
  async function enter(user: AccountUser | null): Promise<void> {
    // Read the account before creating the game. A failed read must never become an empty save.
    const saved = user ? await api.load() : null;
    sync = saved
      ? new ProgressSync(api, saved.revision, (message) => {
          const failed = message !== "Saving…" && message !== "Progress saved";
          status.textContent = failed ? message : "";
          status.hidden = !failed;
          retry.hidden = !failed;
        })
      : null;
    screen.hide();
    host.hidden = false;
    name.textContent = user ? user.username : "Guest";
    status.textContent = "";
    status.hidden = true;
    logout.textContent = user ? "Sign out" : "Log in";
    retry.hidden = true;
    bar.hidden = false;
    app = new App(containerId, {
      initialSave: saved?.save,
      saveKey: user ? `geometry-td-save:${user.id}` : undefined,
      onSave: user ? (data) => sync?.save(data) : undefined,
      onScreenChange: (name) => {
        bar.hidden = name !== "menu";
      },
    });
  }
  const screen = new AccountScreen(
    async (signup, values) => {
      const user = signup
        ? await api.signup(values.email, values.username, values.password)
        : await api.login(values.email, values.password);
      await enter(user);
    },
    () => {
      void enter(null);
    },
  );
  document.body.append(screen.element);
  retry.addEventListener("click", () => {
    void sync?.flush().catch((error: Error) => {
      status.textContent = error.message;
    });
  });
  logout.addEventListener("click", async () => {
    logout.disabled = true;
    try {
      if (sync) {
        await sync.flush();
        await api.logout();
      }
      showLogin();
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Please try again.";
      status.hidden = false;
    } finally {
      logout.disabled = false;
    }
  });
  window.addEventListener("beforeunload", (event) => {
    if (sync?.hasPendingSave()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  screen.setBusy(true);
  try {
    const user = await api.session();
    if (user) await enter(user);
  } catch (error) {
    screen.setMessage(error instanceof Error ? error.message : "Please try again.");
  } finally {
    screen.setBusy(false);
  }
}
