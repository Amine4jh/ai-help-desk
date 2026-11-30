import argon2 from "argon2";
import { AppError } from "../../errors/AppError.js";
import * as authRepository from "./auth.repository.js";
import { createAccessToken } from "../../utils/token.js";

// Invalid error helper
function invalid(message) {
  return new AppError(400, "VALIDATION_ERROR", message);
}

// Existed email helper
function emailTaken() {
  return new AppError(409, "EMAIL_TAKEN", "This email is already registered.");
}

// Text validation helper
function requireText(value, field, max) {
  if (typeof value !== "string" || !value.trim()) {
    throw invalid(`${field} is required.`);
  }
  const text = value.trim();
  if (text.length > max) {
    throw invalid(`${field} must be at most ${max} characters.`);
  }
  return text;
}

export async function register(data) {
  const firstName = requireText(data.firstName, "firstName", 100);
  const lastName = requireText(data.lastName, "lastName", 100);
  const email = requireText(data.email, "email", 255).toLowerCase();
  const { password } = data;

  // Verify valid email
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw invalid("email is not valid.");
  }

  // Verify valid and strong password
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  ) {
    throw invalid("password must be between 8 and 128 characters.");
  }

  // Look if email already exist
  if (await authRepository.findUserByEmail(email)) {
    throw emailTaken();
  }

  const passwordHash = await argon2.hash(password);

  try {
    const user = await authRepository.create({
      firstName,
      lastName,
      email,
      passwordHash,
    });
    return { ...user, id: Number(user.id) };
  } catch (error) {
    // Two requests can pass the email check at the same time
    if (error.code === "23505" && error.constraint === "users_email_key") {
      throw emailTaken();
    }
    throw error;
  }
}

// create dummy password hash for making unknown email go through password verification
const dummyHash = await argon2.hash("dummy-password-for-timing");

export async function login(data) {
  const { email, password } = data;

  // Verify email and password
  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password ||
    password.length > 128
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Email and password are required.",
    );
  }

  const user = await authRepository.findUserByEmail(email.trim().toLowerCase());

  // Password hash match
  const passwordMatches = await argon2.verify(
    user?.password_hash ?? dummyHash,
    password,
  );

  if (!user || !passwordMatches) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Wrong email or password.");
  }

  const { password_hash, ...safeUser } = user;

  return {
    accessToken: await createAccessToken(user.id),
    user: { ...safeUser, id: Number(user.id) },
  };
}
