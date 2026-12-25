import express from "express";
import {
  createPerson,
  downloadBackup,
  handle,
  listPeople,
  newLink,
  readSettings,
  readSystem,
  signOutEverywhere,
  testService,
  updatePerson,
  updateService,
  updateSettings,
} from "../controllers/admin.js";
import { handleAuthError, requireInstanceAdmin, requireSignin } from "../middlewares/index.js";

const router = express.Router();

router.use("/admin", requireSignin, requireInstanceAdmin);
router.get("/admin/people", handle(listPeople));
router.post("/admin/people", handle(createPerson));
router.patch("/admin/people/:id", handle(updatePerson));
router.post("/admin/people/:id/link", handle(newLink));
router.post("/admin/people/:id/sign-out", handle(signOutEverywhere));
router.get("/admin/settings", handle(readSettings));
router.patch("/admin/settings", handle(updateSettings));
router.put("/admin/services/:key", handle(updateService));
router.post("/admin/services/:key/test", handle(testService));
router.get("/admin/system", handle(readSystem));
router.get("/admin/backup", handle(downloadBackup));
router.use(handleAuthError);

export default router;
