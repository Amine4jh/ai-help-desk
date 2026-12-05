import { pool } from "../../db/pool.js";

const COLUMNS = `id, first_name AS "firstName", last_name AS "lastName",
  email, role, created_at AS "createdAt", updated_at AS "updatedAt"`;

const FILTER = `($1::text IS NULL OR role = $1)
  AND ($2::text IS NULL OR first_name ILIKE $2
       OR last_name ILIKE $2 OR email ILIKE $2)`;

export async function findAll({ role, pattern, limit, offset }) {
  const result = await pool.query(
    `SELECT ${COLUMNS} FROM users
     WHERE ${FILTER}
     ORDER BY created_at DESC, id DESC
     LIMIT $3 OFFSET $4`,
    [role, pattern, limit, offset],
  );
  return result.rows;
}

export async function count({ role, pattern }) {
  const result = await pool.query(
    `SELECT COUNT(*) AS total FROM users WHERE ${FILTER}`,
    [role, pattern],
  );
  return Number(result.rows[0].total);
}

export async function findById(id) {
  const result = await pool.query(
    `SELECT ${COLUMNS} FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0];
}

// Locks the row until the transaction ends
export async function findByIdForUpdate(id, db) {
  const result = await db.query(
    `SELECT ${COLUMNS} FROM users WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return result.rows[0];
}

export async function create({
  firstName,
  lastName,
  email,
  passwordHash,
  role,
}) {
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${COLUMNS}`,
    [firstName, lastName, email, passwordHash, role],
  );
  return result.rows[0];
}

export async function update(
  id,
  { firstName, lastName, email, role },
  db = pool,
) {
  const result = await db.query(
    `UPDATE users
     SET first_name = COALESCE($2, first_name),
         last_name = COALESCE($3, last_name),
         email = COALESCE($4, email),
         role = COALESCE($5, role),
         updated_at = now()
     WHERE id = $1
     RETURNING ${COLUMNS}`,
    [id, firstName ?? null, lastName ?? null, email ?? null, role ?? null],
  );
  return result.rows[0];
}

export async function remove(id) {
  const result = await pool.query("DELETE FROM users WHERE id = $1", [id]);
  return result.rowCount > 0;
}

export async function hasTickets(customerId, db) {
  const result = await db.query(
    'SELECT EXISTS (SELECT 1 FROM tickets WHERE customer_id = $1) AS "exists"',
    [customerId],
  );
  return result.rows[0].exists;
}

export async function removeAgentCategories(agentId, db) {
  await db.query("DELETE FROM agent_categories WHERE agent_id = $1", [agentId]);
}

export async function unassignOpenTickets(agentId, db) {
  await db.query(
    `UPDATE tickets SET assigned_agent_id = NULL, updated_at = now()
     WHERE assigned_agent_id = $1 AND status <> 'closed'`,
    [agentId],
  );
}
