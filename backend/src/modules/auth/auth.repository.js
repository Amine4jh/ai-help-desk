import { pool } from "../../db/pool.js";

export async function findUserByEmail(email) {
  const result = await pool.query("SELECT * FROM users WHERE email = $1", [
    email,
  ]);
  return result.rows[0];
}

export async function create(
  first_name,
  last_name,
  email,
  password_hash,
  role,
) {
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash, role)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, first_name, last_name, email, role`,
    [first_name, last_name, email, password_hash, role],
  );
  return result.rows[0];
}
