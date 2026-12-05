import { AppError } from "../errors/AppError.js";

export const invalid = (message) =>
  new AppError(400, "VALIDATION_ERROR", message);

export function validateId(id) {
  if (!/^[1-9]\d{0,14}$/.test(id)) throw invalid("Invalid ID.");
  return id;
}

export function requireText(value, field, max) {
  if (typeof value !== "string" || !value.trim()) {
    throw invalid(`${field} is required.`);
  }
  const text = value.trim();
  if (text.length > max) {
    throw invalid(`${field} must be at most ${max} characters.`);
  }
  return text;
}

export function validateEmail(value) {
  const email = requireText(value, "email", 255).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw invalid("email is not valid.");
  }
  return email;
}

export function validatePassword(value) {
  if (typeof value !== "string" || value.length < 8 || value.length > 128) {
    throw invalid("password must be between 8 and 128 characters.");
  }
  return value;
}

export function positiveInteger(value, fallback, field, max) {
  if (value === undefined) return fallback;
  if (
    typeof value !== "string" ||
    !/^[1-9]\d*$/.test(value) ||
    Number(value) > max
  ) {
    throw invalid(`${field} must be a whole number from 1 to ${max}.`);
  }
  return Number(value);
}

// Turns a search text into an ILIKE pattern where %, _ and \ are plain characters
export function likePattern(search) {
  if (search === undefined) return null;
  if (typeof search !== "string" || search.length > 255) {
    throw invalid("search is not valid.");
  }
  const text = search.trim();
  return text ? `%${text.replace(/[\\%_]/g, "\\$&")}%` : null;
}
