import { pool } from "../../db/pool.js";

const COLUMNS = `id, name, description,
  created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function findAll({ pattern, limit, offset }) {
  const result = await pool.query(
    `SELECT ${COLUMNS} FROM categories
    WHERE ($1::text IS NULL OR name ILIKE $1)
    ORDER BY name, id
    LIMIT $2 OFFSET $3`,
    [pattern, limit, offset],
  );
  return result.rows;
}

export async function count(pattern) {
  const result = await pool.query(
    `SELECT COUNT(*) AS total FROM categories
     WHERE ($1::text IS NULL OR name ILIKE $1)`,
    [pattern],
  );
  return Number(result.rows[0].total);
}

export async function findById(id) {
  const result = await pool.query(`SELECT ${COLUMNS} FROM categories WHERE id = $1`, [
    id,
  ]);
  return result.rows[0];
}

export async function create({ name, description }) {
  const result = await pool.query(
    `
    INSERT INTO categories (name, description)
    VALUES ($1, $2)
    RETURNING ${COLUMNS}`,
    [name, description],
  );
  return result.rows[0];
}

export async function update(id, { name, description }) {
  const result = await pool.query(
    `
    UPDATE categories
    SET name = COALESCE($2, name),
      description = CASE WHEN $3 THEN $4 ELSE description END,
      updated_at = now()
    WHERE id = $1
    RETURNING ${COLUMNS}`,
    [id, name ?? null, description !== undefined, description ?? null],
  );
  return result.rows[0];
}

export async function destroy(id) {
  const result = await pool.query("DELETE FROM categories WHERE id = $1", [id]);
  return result.rowCount > 0;
}
