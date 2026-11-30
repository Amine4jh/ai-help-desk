import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { pool } from "../src/db/pool.js";

const user = {
  firstName: "Mustapha",
  lastName: "Amrani",
  email: "mustafa@example.com",
  password: "a-long-test-password",
};

const register = (body = user) =>
  request(app).post("/api/v1/auth/register").send(body);
const login = (email, password) =>
  request(app).post("/api/v1/auth/login").send({ email, password });

beforeEach(async () => {
  await pool.query("TRUNCATE users, categories RESTART IDENTITY CASCADE");
});

afterAll(async () => {
  await pool.end();
});

describe("register", () => {
  it("creates a customer and hides the password", async () => {
    const res = await register({ ...user, email: "Mustafa@Example.com" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: user.email, role: "customer" });
    expect(res.body).not.toHaveProperty("password");
    expect(res.body).not.toHaveProperty("passwordHash");
    expect(res.body).not.toHaveProperty("password_hash");
  });

  it("ignores a requested admin role", async () => {
    const res = await register({ ...user, role: "admin" });

    expect(res.status).toBe(201);
    expect(res.body.role).toBe("customer");
  });

  it("rejects a duplicate email", async () => {
    await register().expect(201);
    const res = await register();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("rejects invalid input", async () => {
    const res = await register({ ...user, password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("login", () => {
  beforeEach(async () => {
    await register().expect(201);
  });

  it("returns a token and a safe user", async () => {
    const res = await login("MUSTAFA@example.com", user.password);

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).not.toHaveProperty("passwordHash");
    expect(res.body.user).not.toHaveProperty("password_hash");
  });

  it.each([
    ["wrong password", user.email, "wrong-password-value"],
    ["unknown email", "nobody@example.com", user.password],
  ])("rejects a %s", async (_name, email, password) => {
    const res = await login(email, password);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });
});
