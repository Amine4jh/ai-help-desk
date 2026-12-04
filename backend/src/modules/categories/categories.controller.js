import * as categoryService from "./categories.service.js";

export async function list(req, res) {
  res.json(await categoryService.getCategories(req.query));
}

export async function getOne(req, res) {
  res.json(await categoryService.getCategory(req.params.id));
}

export async function create(req, res) {
  const category = await categoryService.createCategory(req.body ?? {});
  res.status(201).json(category);
}

export async function update(req, res) {
  res.json(await categoryService.updateCategory(req.params.id, req.body ?? {}));
}

export async function remove(req, res) {
  await categoryService.deleteCategory(req.params.id);
  res.status(204).end();
}
