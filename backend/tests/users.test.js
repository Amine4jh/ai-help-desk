import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { pool } from "../src/db/pool.js";
import { createAccessToken } from "../src/utils/token.js";

const BASE = "/api/v1/users";
let admin;
let customer;
let categoryId;

async function createUser(role, email = `${role}@example.com`) {
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash, role)
     VALUES ('Test', 'User', $1, 'unused', $2) RETURNING id`,
    [email, role],
  );
  const id = Number(result.rows[0].id);
  return { id, token: await createAccessToken(id) };
}

const send = (method, path = "", token = admin.token) =>
  request(app)
    [method](BASE + path)
    .set("Authorization", `Bearer ${token}`);

const newUser = {
  firstName: "Ali",
  lastName: "Idrissi",
  email: "Ali@Example.com",
  password: "a-long-test-password",
  role: "agent",
};

async function createTicket(
  customerId,
  { agentId = null, status = "open" } = {},
) {
  await pool.query(
    `INSERT INTO tickets
       (customer_id, assigned_agent_id, category_id, subject, description, status)
     VALUES ($1, $2, $3, 'Test', 'Test', $4)`,
    [customerId, agentId, categoryId, status],
  );
}

beforeEach(async () => {
  await pool.query("TRUNCATE users, categories RESTART IDENTITY CASCADE");
  admin = await createUser("admin");
  customer = await createUser("customer");
  const result = await pool.query(
    `INSERT INTO categories (name) VALUES ('IT') RETURNING id`,
  );
  categoryId = result.rows[0].id;
});

afterAll(async () => {
  await pool.end();
});

describe("list", () => {
  it("is admin only", async () => {
    await send("get", "", customer.token).expect(403);
  });

  it("filters, searches and paginates", async () => {
    await createUser("agent");

    const all = await send("get").expect(200);
    expect(all.body.pagination).toEqual({ page: 1, limit: 20, total: 3 });

    const agents = await send("get", "?role=agent").expect(200);
    expect(agents.body.data.map((u) => u.role)).toEqual(["agent"]);

    const found = await send("get", "?search=agent").expect(200);
    expect(found.body.data).toHaveLength(1);

    await send("get", "?role=boss").expect(400);
    expect(all.body.data[0]).not.toHaveProperty("passwordHash");
  });
});

describe("create", () => {
  it("lets an admin create an agent who can log in", async () => {
    const res = await send("post").send(newUser).expect(201);
    expect(res.body).toMatchObject({ email: "ali@example.com", role: "agent" });
    expect(res.body).not.toHaveProperty("passwordHash");

    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ali@example.com", password: newUser.password })
      .expect(200);
  });

  it("is admin only", async () => {
    await send("post", "", customer.token).send(newUser).expect(403);
  });

  it("rejects a taken email and invalid input", async () => {
    await send("post").send(newUser).expect(201);
    const res = await send("post").send(newUser).expect(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");

    await send("post")
      .send({ ...newUser, email: "b@example.com", role: "boss" })
      .expect(400);
    await send("post")
      .send({ ...newUser, email: "b@example.com", password: "short" })
      .expect(400);
  });
});

describe("read", () => {
  it("lets users read themselves and admins read anyone", async () => {
    const other = await createUser("customer", "other@example.com");

    await send("get", `/${customer.id}`, customer.token).expect(200);
    await send("get", `/${other.id}`, customer.token).expect(403);
    await send("get", `/${other.id}`).expect(200);
    await send("get", "/999999").expect(404);
    await send("get", "/abc").expect(400);
  });
});

describe("update", () => {
  it("lets a user edit their name but not their role", async () => {
    const other = await createUser("customer", "other@example.com");

    const res = await send("patch", `/${customer.id}`, customer.token)
      .send({ firstName: "Sara" })
      .expect(200);
    expect(res.body.firstName).toBe("Sara");

    await send("patch", `/${customer.id}`, customer.token)
      .send({ role: "agent" })
      .expect(403);
    await send("patch", `/${other.id}`, customer.token)
      .send({ firstName: "X" })
      .expect(403);
  });

  it("lets an admin change another role, but not their own", async () => {
    const res = await send("patch", `/${customer.id}`)
      .send({ role: "agent" })
      .expect(200);
    expect(res.body.role).toBe("agent");

    const own = await send("patch", `/${admin.id}`)
      .send({ role: "customer" })
      .expect(409);
    expect(own.body.error.code).toBe("ACTION_NOT_ALLOWED");
  });

  it("keeps the role of a customer who owns tickets", async () => {
    await createTicket(customer.id);
    const res = await send("patch", `/${customer.id}`)
      .send({ role: "agent" })
      .expect(409);
    expect(res.body.error.code).toBe("ACTION_NOT_ALLOWED");
  });

  it("removes categories and open tickets when an agent changes role", async () => {
    const agent = await createUser("agent");
    await pool.query(
      "INSERT INTO agent_categories (agent_id, category_id) VALUES ($1, $2)",
      [agent.id, categoryId],
    );
    await createTicket(customer.id, { agentId: agent.id, status: "open" });
    await createTicket(customer.id, { agentId: agent.id, status: "closed" });

    await send("patch", `/${agent.id}`).send({ role: "customer" }).expect(200);

    const links = await pool.query(
      "SELECT 1 FROM agent_categories WHERE agent_id = $1",
      [agent.id],
    );
    expect(links.rowCount).toBe(0);

    const tickets = await pool.query(
      "SELECT status, assigned_agent_id FROM tickets ORDER BY id",
    );
    expect(tickets.rows[0].assigned_agent_id).toBeNull(); // open: unassigned
    expect(tickets.rows[1].assigned_agent_id).toBe(String(agent.id)); // closed: kept
  });

  it("rejects a taken email and an empty update", async () => {
    await createUser("customer", "other@example.com");
    const res = await send("patch", `/${customer.id}`)
      .send({ email: "OTHER@example.com" })
      .expect(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");

    await send("patch", `/${customer.id}`).send({}).expect(400);
  });
});

describe("delete", () => {
  it("is admin only", async () => {
    await send("delete", `/${customer.id}`, customer.token).expect(403);
  });

  it("deletes a user with no history", async () => {
    await send("delete", `/${customer.id}`).expect(204);
    await send("get", `/${customer.id}`).expect(404);
  });

  it("keeps a user who has tickets", async () => {
    await createTicket(customer.id);
    const res = await send("delete", `/${customer.id}`).expect(409);
    expect(res.body.error.code).toBe("RESOURCE_IN_USE");
  });

  it("stops admins deleting themselves", async () => {
    const res = await send("delete", `/${admin.id}`).expect(409);
    expect(res.body.error.code).toBe("ACTION_NOT_ALLOWED");
  });
});
