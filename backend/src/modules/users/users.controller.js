import * as userService from "./users.service.js";

export async function list(req, res) {
  res.json(await userService.getUsers(req.query));
}

export async function getOne(req, res) {
  res.json(await userService.getUser(req.user, req.params.id));
}

export async function create(req, res) {
  res.status(201).json(await userService.createUser(req.body ?? {}));
}

export async function update(req, res) {
  res.json(
    await userService.updateUser(req.user, req.params.id, req.body ?? {}),
  );
}

export async function remove(req, res) {
  await userService.deleteUser(req.user, req.params.id);
  res.status(204).end();
}
