import argon2 from "argon2";
import { pool } from "./pool.js";

async function seedAdmin() {
  const firstName = process.env.ADMIN_FIRST_NAME?.trim();
  const lastName = process.env.ADMIN_LAST_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!firstName || !lastName || !email || !password) {
    throw new Error("Set all four ADMIN_ variables in .env file.");
  }

  if (password.length < 15 || password.length > 128) {
    throw new Error("ADMIN_PASSWORD must be between 15 and 128 characters.");
  }

  const passwordHash = await argon2.hash(password);

  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash, role)
    VALUES ($1, $2, $3, $4, 'admin')
    ON CONFLICT (email) DO NOTHING
    RETURNING id`,
    [firstName, lastName, email, passwordHash],
  );

  if (result.rowCount === 1) {
    console.log("Admin created.");
  } else {
    console.log("Email already exists. Nothing was changed.");
  }
}

try {
  await seedAdmin();
} catch (error) {
  console.error("Seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
