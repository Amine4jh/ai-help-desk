import { AppError } from "../errors/AppError.js";
import * as authRepository from "../modules/auth/auth.repository.js";
import { verifyAccessToken } from "../utils/token.js";

function unauthorized() {
  return new AppError(401, "UNAUTHORIZED", "Missing or invalid token");
}

export async function authenticate(req, res, next) {
  const [scheme, token, extra] = (req.headers.authorization ?? "").split(" ");

  if (scheme?.toLowerCase() !== "bearer" || !token || extra) {
    throw unauthorized();
  }

  let userId;
  try {
    userId = await verifyAccessToken(token);
  } catch {
    throw unauthorized();
  }

  const user = await authRepository.findUserById(userId);
  if (!user) {
    throw unauthorized();
  }

  req.user = { ...user, id: Number(user.id) };
  next();
}
