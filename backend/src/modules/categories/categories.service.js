import { AppError } from "../../errors/AppError.js";
import * as categoryRepository from "./categories.repository.js";

// Errors helpers
const invalid = (message) => new AppError(400, "VALIDATION_ERROR", message);
const notFound = () => new AppError(404, "NOT_FOUND", "Category not found.");
const format = (category) => ({ ...category, id: Number(category.id) });

function validateId(id) {
  if (!/^[1-9]\d{0,14}$/.test(id)) throw invalid("Invalid category ID.");
  return id;
}

function validateName(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw invalid("name is required.");
  }
  const name = value.trim();
  if (name.length > 255) throw invalid("name must be at most 255 characters.");
  return name;
}

function validateDescription(value) {
  if (value === null) return null;
  if (typeof value !== "string")
    throw invalid("description must be text or null.");
  return value.trim() || null;
}

function positiveInteger(value, fallback, field, max) {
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

function handleDatabaseError(error) {
  if (error.code === "23505") {
    throw new AppError(
      409,
      "CATEGORY_NAME_TAKEN",
      "This category name already exists.",
    );
  }
  throw error;
}

export async function getCategories(query) {
  const page = positiveInteger(query.page, 1, "page", 1000000);
  const limit = positiveInteger(query.limit, 20, "limit", 100);
  const { search = "" } = query;

  if (typeof search !== "string" || search.length > 255) {
    throw invalid("search is not valid.");
  }
  // Treat %, _ and \ as normal characters
  const pattern = search.trim()
    ? `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`
    : null;

  const [rows, total] = await Promise.all([
    categoryRepository.findAll({ pattern, limit, offset: (page - 1) * limit }),
    categoryRepository.count(pattern),
  ]);

  return { data: rows.map(format), pagination: { page, limit, total } };
}

export async function getCategory(id) {
  const category = await categoryRepository.findById(validateId(id));
  if (!category) throw notFound();
  return format(category);
}

export async function createCategory(data) {
  const name = validateName(data.name);
  const description = validateDescription(data.description ?? null);

  try {
    return format(await categoryRepository.create({ name, description }));
  } catch (error) {
    handleDatabaseError(error);
  }
}

export async function updateCategory(id, data) {
  validateId(id);
  const changes = {};
  if (data.name !== undefined) changes.name = validateName(data.name);
  if (data.description !== undefined) {
    changes.description = validateDescription(data.description);
  }
  if (Object.keys(changes).length === 0) {
    throw invalid("Send a name or description.");
  }

  let category;
  try {
    category = await categoryRepository.update(id, changes);
  } catch (error) {
    handleDatabaseError(error);
  }
  if (!category) throw notFound();
  return format(category);
}

export async function deleteCategory(id) {
  let deleted;
  try {
    deleted = await categoryRepository.destroy(id);
  } catch (error) {
    if (error.code === "23001" || error.code === "23503") {
      throw new AppError(409, "RESOURCE_IN_USE", "Tickets use this category.");
    }
    throw error;
  }
  if (!deleted) throw notFound();
}
