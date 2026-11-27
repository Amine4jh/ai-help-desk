import * as authService from "./auth.service.js";

export async function register(req, res) {
  const user = await authService.register(req.body ?? {});
  res.status(201).json(user);
}
