import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { pool } from "../src/db/pool.js";
import { createAccessToken } from "../src/utils/token.js";

const URL_PATH = "/api/v1/categories";
let adminId;
let adminToken;
let customerToken;

async function createUser(role) {
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash, role)
     VALUES ('Test', 'User', $1, 'unused', $2) RETURNING id`,
    [`${role}@example.com`, role],
  );
  const { id } = result.rows[0];
  return { id, token: await createAccessToken(id) };
}

const send = (method, path = "", token = adminToken) =>
  request(app)
    [method](URL_PATH + path)
    .set("Authorization", `Bearer ${token}`);

const createIT = () => send("post").send({ name: "IT" }).expect(201);

beforeEach(async () => {
  await pool.query("TRUNCATE users, categories RESTART IDENTITY CASCADE");
  ({ id: adminId, token: adminToken } = await createUser("admin"));
  ({ token: customerToken } = await createUser("customer"));
});

afterAll(async () => {
  await pool.end();
});

describe("categories", () => {
  it("requires login", async () => {
    await request(app).get(URL_PATH).expect(401);
  });

  it("lets only admins create, update and delete", async () => {
    const { body } = await createIT();
    await send("post", "", customerToken).send({ name: "HR" }).expect(403);
    await send("patch", `/${body.id}`, customerToken)
      .send({ name: "HR" })
      .expect(403);
    await send("delete", `/${body.id}`, customerToken).expect(403);
    await send("get", `/${body.id}`, customerToken).expect(200);
  });

  it("rejects duplicate names in any case", async () => {
    await createIT();
    const res = await send("post").send({ name: "it" }).expect(409);
    expect(res.body.error.code).toBe("CATEGORY_NAME_TAKEN");
  });

  it("lists, searches and paginates", async () => {
    await createIT();
    await send("post").send({ name: "Billing" }).expect(201);

    const page = await send("get", "?limit=1").expect(200);
    expect(page.body.data[0].name).toBe("Billing");
    expect(page.body.pagination).toEqual({ page: 1, limit: 1, total: 2 });

    const found = await send("get", "?search=it").expect(200);
    expect(found.body.data.map((c) => c.name)).toEqual(["IT"]);

    const wildcard = await send("get", "?search=%25").expect(200);
    expect(wildcard.body.data).toEqual([]);
  });

  it("changes only the fields sent", async () => {
    const { body } = await createIT();
    const res = await send("patch", `/${body.id}`)
      .send({ description: "Computers" })
      .expect(200);
    expect(res.body).toMatchObject({ name: "IT", description: "Computers" });
  });

  it("rejects invalid input", async () => {
    await send("post").send({ name: " " }).expect(400);
    await send("patch", "/1").send({}).expect(400);
    await send("get", "/abc").expect(400);
    await send("get", "?limit=101").expect(400);
  });

  it("deletes an unused category", async () => {
    const { body } = await createIT();
    await send("delete", `/${body.id}`).expect(204);
    await send("get", `/${body.id}`).expect(404);
  });

  it("keeps a category used by a ticket", async () => {
    const { body } = await createIT();
    await pool.query(
      `INSERT INTO tickets (customer_id, category_id, subject, description)
       VALUES ($1, $2, 'Test', 'Test')`,
      [adminId, body.id], // any user ID works for this database test
    );
    const res = await send("delete", `/${body.id}`).expect(409);
    expect(res.body.error.code).toBe("RESOURCE_IN_USE");
  });
});
