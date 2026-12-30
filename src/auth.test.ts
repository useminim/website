import { describe, expect, it, vi } from "vitest";
import { AuthClient, AuthError, configFrom, failureOf, linkFrom, passwordProblem } from "./auth.ts";

const config = { url: "https://projet.supabase.co", anonKey: "cle-publique" };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("configFrom", () => {
  it("reads the build variables and drops a trailing slash", () => {
    expect(
      configFrom({
        MINIM_SITE_SUPABASE_URL: "https://projet.supabase.co/ ",
        MINIM_SITE_SUPABASE_ANON_KEY: " cle ",
      }),
    ).toEqual({ url: "https://projet.supabase.co", anonKey: "cle" });
  });

  it("is null when a variable is missing", () => {
    expect(configFrom({ MINIM_SITE_SUPABASE_URL: "https://projet.supabase.co" })).toBeNull();
    expect(configFrom({})).toBeNull();
  });
});

describe("linkFrom", () => {
  it("reads the token and its type", () => {
    expect(linkFrom("?token_hash=abc&type=recovery", ["recovery"])).toEqual({
      tokenHash: "abc",
      type: "recovery",
    });
  });

  it("refuses a missing token or a type the page does not handle", () => {
    expect(linkFrom("?type=recovery", ["recovery"])).toBeNull();
    expect(linkFrom("?token_hash=abc&type=recovery", ["email", "email_change"])).toBeNull();
    expect(linkFrom("?token_hash=abc", ["email"])).toBeNull();
    expect(linkFrom("", ["email"])).toBeNull();
  });
});

describe("passwordProblem", () => {
  it("follows the rules of the Supabase project", () => {
    expect(passwordProblem("abc123")).toBe("too_short");
    expect(passwordProblem("abcdefgh")).toBe("letters_digits");
    expect(passwordProblem("12345678")).toBe("letters_digits");
    expect(passwordProblem("été2027!")).toBeNull();
  });
});

describe("failureOf", () => {
  it("maps the Supabase error codes", () => {
    expect(failureOf(403, { error_code: "otp_expired" })).toBe("link_expired");
    expect(failureOf(422, { error_code: "weak_password" })).toBe("weak_password");
    expect(failureOf(422, { error_code: "same_password" })).toBe("same_password");
    expect(failureOf(429, { error_code: "over_request_rate_limit" })).toBe("rate_limited");
    expect(failureOf(429, null)).toBe("rate_limited");
    expect(failureOf(401, { code: "bad_jwt" })).toBe("link_invalid");
    expect(failureOf(400, {})).toBe("link_invalid");
    expect(failureOf(500, {})).toBe("unavailable");
  });
});

describe("AuthClient", () => {
  it("verifies a link with the public key, without credentials or referrer", async () => {
    const send = vi.fn(async () => json(200, { access_token: "jeton" }));
    const client = new AuthClient(config, send);

    await expect(client.verify({ tokenHash: "abc", type: "email" })).resolves.toEqual({
      accessToken: "jeton",
    });

    expect(send).toHaveBeenCalledWith("https://projet.supabase.co/auth/v1/verify", {
      method: "POST",
      headers: { apikey: "cle-publique", "Content-Type": "application/json" },
      body: JSON.stringify({ type: "email", token_hash: "abc" }),
      referrerPolicy: "no-referrer",
      credentials: "omit",
    });
  });

  it("updates the password with the session of the link", async () => {
    const send = vi.fn(async () => json(200, { id: "utilisateur" }));
    const client = new AuthClient(config, send);

    await client.updatePassword({ accessToken: "jeton" }, "nouveau1");

    expect(send).toHaveBeenCalledWith(
      "https://projet.supabase.co/auth/v1/user",
      expect.objectContaining({
        method: "PUT",
        headers: expect.objectContaining({ Authorization: "Bearer jeton" }),
        body: JSON.stringify({ password: "nouveau1" }),
      }),
    );
  });

  it("reports an expired link", async () => {
    const client = new AuthClient(config, async () => json(403, { error_code: "otp_expired" }));

    await expect(client.verify({ tokenHash: "abc", type: "email" })).rejects.toEqual(
      new AuthError("link_expired"),
    );
  });

  it("reports a network failure as offline", async () => {
    const client = new AuthClient(config, async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(client.verify({ tokenHash: "abc", type: "email" })).rejects.toMatchObject({
      failure: "offline",
    });
  });

  it("treats a success without a session as unavailable", async () => {
    const client = new AuthClient(config, async () => json(200, {}));

    await expect(client.verify({ tokenHash: "abc", type: "email" })).rejects.toMatchObject({
      failure: "unavailable",
    });
  });

  it("ignores a failure to sign out", async () => {
    const client = new AuthClient(config, async () => json(500, {}));

    await expect(client.signOut({ accessToken: "jeton" })).resolves.toBeUndefined();
  });
});
