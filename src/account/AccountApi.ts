import type { SaveData } from "../model/saveGame";

export interface AccountUser {
  id: string;
  email: string;
  username: string;
}
export interface SavedAccount {
  revision: number;
  save: SaveData;
}
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class AccountApi {
  private async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`/api${path}`, {
        method,
        credentials: "same-origin",
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("Cannot reach the account server. Please try again.", 0);
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result)
      throw new ApiError(
        result?.error ?? "Account sign-in is unavailable. You can still play as a guest.",
        response.status,
      );
    return result as T;
  }
  async session(): Promise<AccountUser | null> {
    return (await this.request<{ user: AccountUser | null }>("/auth/session")).user;
  }
  async login(email: string, password: string): Promise<AccountUser> {
    return (await this.request<{ user: AccountUser }>("/auth/login", "POST", { email, password }))
      .user;
  }
  async signup(email: string, username: string, password: string): Promise<AccountUser> {
    return (
      await this.request<{ user: AccountUser }>("/auth/signup", "POST", {
        email,
        username,
        password,
      })
    ).user;
  }
  async logout(): Promise<void> {
    await this.request("/auth/logout", "POST");
  }
  load(): Promise<SavedAccount> {
    return this.request("/progress");
  }
  save(save: SaveData, revision: number): Promise<{ revision: number }> {
    return this.request("/progress", "PUT", { save, revision });
  }
}
