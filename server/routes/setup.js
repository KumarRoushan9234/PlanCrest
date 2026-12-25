import express from "express";
import { authConfig, completeSetup, demoSignIn, readSignInLink, useSignInLink } from "../controllers/setup.js";
import { authLimiter } from "../middlewares/security.js";

const router = express.Router();

router.get("/auth/config", authConfig);
router.post("/setup", authLimiter, completeSetup);
router.post("/demo/sign-in", authLimiter, demoSignIn);
router.get("/welcome/:token", authLimiter, readSignInLink);
router.post("/welcome/:token", authLimiter, useSignInLink);

export default router;
