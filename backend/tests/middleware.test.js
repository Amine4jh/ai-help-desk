import express from "express";
import { SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/pool.js";
import { authenticate } from "../src/middleware/authenticate.js";
import { authorize } from "../src/middleware/authorize.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { createAccessToken } from "../src/utils/token.js";

const app = express();
app.get("/me", authenticate, (req, res) => res.json(req.user));
app.get("/admin", authenticate, authorize("admin"), (req, res) => res.json({}));
app.use(errorHandler);

const get = (path, token) =>
  request(app).get(path).set("Authorization", `Bearer ${token}`);

let userId;
let token;

beforeEach(async () => {
  await pool.query("TRUNCATE users, categories RESTART IDENTITY CASCADE");
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash)
     VALUES ('Test', 'User', 'test@example.com', 'unused')
     RETURNING id`,
  );
  userId = result.rows[0].id;
  token = await createAccessToken(userId);
});

afterAll(async () => {
  await pool.end();
});

describe("authenticate", () => {
  it("accepts a valid token", async () => {
    await get("/me", token).expect(200);
  });

  it("rejects a missing token", async () => {
    await request(app).get("/me").expect(401);
  });

  it("rejects an invalid token", async () => {
    await get("/me", "abc").expect(401);
  });

  it("rejects an expired token", async () => {
    const expired = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(String(userId))
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));

    await get("/me", expired).expect(401);
  });

  it("rejects a deleted user", async () => {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await get("/me", token).expect(401);
  });
});

describe("authorize", () => {
  it("forbids a customer", async () => {
    await get("/admin", token).expect(403);
  });

  it("uses the current role from the database", async () => {
    await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [userId]);
    await get("/admin", token).expect(200);
  });
});
