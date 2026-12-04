import { Router } from "express";
import { authorize } from "../../middleware/authorize.js";
import { authenticate } from "../../middleware/authenticate.js";
import * as categoryController from "./categories.controller.js";

const router = Router();
const adminOnly = authorize("admin");

router.use(authenticate);

router.get("/", categoryController.list);
router.get("/:id", categoryController.getOne);
router.post("/", adminOnly, categoryController.create);
router.patch("/:id", adminOnly, categoryController.update);
router.delete("/:id", adminOnly, categoryController.remove);

export default router;
