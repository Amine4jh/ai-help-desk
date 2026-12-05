import argon2 from "argon2";
import { withTransaction } from "../../db/transaction.js";
import { AppError } from "../../errors/AppError.js";
import {
  invalid,
  likePattern,
  positiveInteger,
  requireText,
  validateEmail,
  validateId,
  validatePassword,
} from "../../utils/validation.js";
import * as userRepository from "./users.repository.js";

const ROLES = ["customer", "agent", "admin"];

const format = (user) => ({ ...user, id: Number(user.id) });
const notFound = () => new AppError(404, "NOT_FOUND", "User not found.");
const forbidden = () =>
  new AppError(403, "FORBIDDEN", "You are not allowed to do this.");
const notAllowed = (message) =>
  new AppError(409, "ACTION_NOT_ALLOWED", message);

function validateRole(role) {
  if (!ROLES.includes(role)) {
    throw invalid(`role must be one of: ${ROLES.join(", ")}.`);
  }
  return role;
}

function assertSelfOrAdmin(actor, id) {
  if (actor.role !== "admin" && String(actor.id) !== id) throw forbidden();
}

function handleEmailConflict(error) {
  if (error.code === "23505") {
    throw new AppError(409, "EMAIL_TAKEN", "This email is already registered.");
  }
  throw error;
}

export async function getUsers(query) {
  const page = positiveInteger(query.page, 1, "page", 1000000);
  const limit = positiveInteger(query.limit, 20, "limit", 100);
  const pattern = likePattern(query.search);
  if (query.role !== undefined) validateRole(query.role);
  const filters = { role: query.role ?? null, pattern };

  const [rows, total] = await Promise.all([
    userRepository.findAll({ ...filters, limit, offset: (page - 1) * limit }),
    userRepository.count(filters),
  ]);
  return { data: rows.map(format), pagination: { page, limit, total } };
}

export async function getUser(actor, id) {
  validateId(id);
  assertSelfOrAdmin(actor, id);
  const user = await userRepository.findById(id);
  if (!user) throw notFound();
  return format(user);
}

export async function createUser(data) {
  const firstName = requireText(data.firstName, "firstName", 100);
  const lastName = requireText(data.lastName, "lastName", 100);
  const email = validateEmail(data.email);
  const password = validatePassword(data.password);
  const role = validateRole(data.role);

  const passwordHash = await argon2.hash(password);
  try {
    return format(
      await userRepository.create({
        firstName,
        lastName,
        email,
        passwordHash,
        role,
      }),
    );
  } catch (error) {
    handleEmailConflict(error);
  }
}

export async function updateUser(actor, id, data) {
  validateId(id);
  assertSelfOrAdmin(actor, id);

  const changes = {};
  if (data.firstName !== undefined) {
    changes.firstName = requireText(data.firstName, "firstName", 100);
  }
  if (data.lastName !== undefined) {
    changes.lastName = requireText(data.lastName, "lastName", 100);
  }
  if (data.email !== undefined) changes.email = validateEmail(data.email);
  if (data.role !== undefined) {
    if (actor.role !== "admin") throw forbidden();
    changes.role = validateRole(data.role);
  }
  if (Object.keys(changes).length === 0) {
    throw invalid("Send at least one field to update.");
  }

  const isSelf = String(actor.id) === id;

  return withTransaction(async (db) => {
    const current = await userRepository.findByIdForUpdate(id, db);
    if (!current) throw notFound();

    if (changes.role !== undefined && changes.role !== current.role) {
      if (isSelf) throw notAllowed("You cannot change your own role.");

      if (
        current.role === "customer" &&
        (await userRepository.hasTickets(id, db))
      ) {
        throw notAllowed(
          "This customer owns tickets, so the role cannot change.",
        );
      }
      if (current.role === "agent") {
        await userRepository.removeAgentCategories(id, db);
        await userRepository.unassignOpenTickets(id, db);
      }
    }

    try {
      return format(await userRepository.update(id, changes, db));
    } catch (error) {
      handleEmailConflict(error);
    }
  });
}

export async function deleteUser(actor, id) {
  validateId(id);
  if (String(actor.id) === id) throw notAllowed("You cannot delete yourself.");

  let deleted;
  try {
    deleted = await userRepository.remove(id);
  } catch (error) {
    if (error.code === "23001" || error.code === "23503") {
      throw new AppError(
        409,
        "RESOURCE_IN_USE",
        "This user has tickets or messages.",
      );
    }
    throw error;
  }
  if (!deleted) throw notFound();
}
