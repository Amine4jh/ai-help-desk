import { AppError } from "../errors/AppError.js";

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, "FORBIDDEN", "You are not allowed to do this.");
    }
    next();
  };
}
