import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import * as userController from "./users.controller.js";

const router = Router();
const adminOnly = authorize("admin");

router.use(authenticate);

router.get("/", adminOnly, userController.list);
router.post("/", adminOnly, userController.create);
router.get("/:id", userController.getOne);
router.patch("/:id", userController.update);
router.delete("/:id", adminOnly, userController.remove);

export default router;
