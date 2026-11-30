import "./accounts.css";

export interface AccountForm {
  email: string;
  username: string;
  password: string;
}
export class AccountScreen {
  readonly element = document.createElement("div");
  private signup = false;
  private busy = false;
  private form: HTMLFormElement;
  private title: HTMLElement;
  private subtitle: HTMLElement;
  private message: HTMLElement;
  private submit: HTMLButtonElement;
  private toggle: HTMLButtonElement;
  private username: HTMLInputElement;
  private password: HTMLInputElement;
  private email: HTMLInputElement;
  private guest: HTMLButtonElement;

  constructor(
    private onSubmit: (signup: boolean, values: AccountForm) => Promise<void>,
    onGuest: () => void,
  ) {
    this.element.className = "auth-page";
    this.element.innerHTML = `
      <header class="auth-header">Geometry Tower Defense</header>
      <main class="auth-main">
        <section class="auth-card" aria-labelledby="auth-title">
          <div class="auth-copy">
            <span class="auth-badge">NEW EXPLORER</span>
            <h1 id="auth-title">Welcome back</h1>
            <p class="auth-subtitle">Log in and pick up where you left off.</p>
            <form class="auth-form">
              <label>Email<input name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"></label>
              <label class="auth-username" hidden>Username<input name="username" autocomplete="username" minlength="3" maxlength="24" pattern="[A-Za-z0-9_]+" placeholder="Choose your explorer name"></label>
              <label>Password<span class="password-field"><input name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128" placeholder="Enter your password"><button type="button" class="show-password" aria-label="Show password">Show</button></span></label>
              <p class="auth-message" role="status" aria-live="polite"></p>
              <button class="auth-submit" type="submit">Log in <span aria-hidden="true">→</span></button>
            </form>
            <p class="auth-switch"><span>First time playing?</span> <button type="button" class="auth-toggle">Create account</button></p>
            <button type="button" class="auth-guest">Continue as a guest</button>
            <p class="auth-note">An account keeps your maps, towers, and coins together.<br>Guest progress stays in this browser.</p>
          </div>
          <div class="auth-art" aria-hidden="true"><span class="art-orbit"></span><span class="art-circle"></span><span class="art-triangle"></span><span class="art-square"></span><span class="art-dot"></span><p>A little geometry.<br>A stronger defense.</p></div>
        </section>
        <p class="auth-footer">Build your strategy. Find your shape.</p>
      </main>`;
    this.form = this.element.querySelector("form")!;
    this.title = this.element.querySelector("h1")!;
    this.subtitle = this.element.querySelector(".auth-subtitle")!;
    this.message = this.element.querySelector(".auth-message")!;
    this.submit = this.element.querySelector(".auth-submit")!;
    this.toggle = this.element.querySelector(".auth-toggle")!;
    this.username = this.element.querySelector('[name="username"]')!;
    this.email = this.element.querySelector('[name="email"]')!;
    this.password = this.element.querySelector('[name="password"]')!;
    this.guest = this.element.querySelector(".auth-guest")!;
    this.toggle.addEventListener("click", () => this.setSignup(!this.signup));
    this.guest.addEventListener("click", onGuest);
    this.element.querySelector(".show-password")!.addEventListener("click", (event) => {
      const showing = this.password.type === "password";
      this.password.type = showing ? "text" : "password";
      const button = event.currentTarget as HTMLButtonElement;
      button.textContent = showing ? "Hide" : "Show";
      button.setAttribute("aria-label", showing ? "Hide password" : "Show password");
    });
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.send();
    });
  }
  private setSignup(signup: boolean): void {
    if (this.busy) return;
    this.signup = signup;
    this.title.textContent = signup ? "Create your account" : "Welcome back";
    this.subtitle.textContent = signup
      ? "Your next adventure starts with a shape."
      : "Log in and pick up where you left off.";
    this.username.parentElement!.hidden = !signup;
    this.username.required = signup;
    this.password.autocomplete = signup ? "new-password" : "current-password";
    this.submit.textContent = signup ? "Create account →" : "Log in →";
    this.toggle.textContent = signup ? "Log in" : "Create account";
    this.element.querySelector(".auth-switch span")!.textContent = signup
      ? "Already playing?"
      : "First time playing?";
    this.setMessage("");
  }
  private async send(): Promise<void> {
    if (this.busy || !this.form.reportValidity()) return;
    this.setBusy(true);
    this.setMessage("");
    try {
      await this.onSubmit(this.signup, {
        email: this.email.value.trim(),
        username: this.username.value.trim(),
        password: this.password.value,
      });
      this.password.value = "";
    } catch (error) {
      this.setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      this.setBusy(false);
    }
  }
  setMessage(text: string): void {
    this.message.textContent = text;
  }
  setBusy(busy: boolean): void {
    this.busy = busy;
    for (const control of [
      this.submit,
      this.toggle,
      this.guest,
      this.email,
      this.username,
      this.password,
    ])
      control.disabled = busy;
    this.form.setAttribute("aria-busy", String(busy));
  }
  show(message = ""): void {
    this.password.value = "";
    this.element.hidden = false;
    this.setMessage(message);
  }
  hide(): void {
    this.element.hidden = true;
    this.password.value = "";
  }
}
