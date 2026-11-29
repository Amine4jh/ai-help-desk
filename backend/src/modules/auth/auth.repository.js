import { pool } from "../../db/pool.js";

export async function findUserByEmail(email) {
  const result = await pool.query("SELECT * FROM users WHERE email = $1", [
    email,
  ]);
  return result.rows[0];
}

export async function create({ firstName, lastName, email, passwordHash }) {
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash, role)
    VALUES ($1, $2, $3, $4, 'customer')
    RETURNING id, first_name AS "firstName", last_name  AS "lastName", email, role, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [firstName, lastName, email, passwordHash],
  );
  return result.rows[0];
}

export async function findUserById(userId) {
  const result = await pool.query(
    `SELECT id, first_name AS "firstName", last_name AS "lastName", email, role 
    FROM users 
    WHERE id = $1`,
    [userId],
  );
  return result.rows[0];
}
