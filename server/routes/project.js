import express from "express";
const router = express.Router();

import {
  getArchivedProjects,
  restoreProject,
  createProject,
  getWorkspaceProjects,
  getProject,
  updateProject,
  deleteProject,
  getProjectMembers,
  addProjectMembers,
  updateProjectMember,
  removeProjectMember,
  getProjectBoards,
  createBoard,
  getBoardColumns,
  createColumn,
  updateColumn,
  deleteColumn,
  getProjectTemplates,
  getPreMadeProjects,
  createProjectFromTemplate,
  updateProjectSettings,
  createWorkspaceTemplate,
  getProjectActivity,
  getProjectStats,
} from "../controllers/project.js";

import { requireSignin, handleAuthError } from "../middlewares/index.js";
import {
  requireWorkspaceMember,
  requireWorkspaceAdmin,
  requireProjectAccess,
  requireProjectAdmin,
  requireWorkspaceOwnerOrAdmin,
} from "../middlewares/permissions.js";
import {
  requireBoardAccess,
  requireColumnAccess,
} from "../middlewares/resourceAccess.js";

// Project CRUD
router.post(
  "/workspaces/:workspaceId/projects",
  requireSignin,
  requireWorkspaceMember,
  createProject,
  handleAuthError
);
router.get(
  "/workspaces/:workspaceId/projects",
  requireSignin,
  requireWorkspaceMember,
  getWorkspaceProjects,
  handleAuthError
);
router.get(
  "/projects/:projectId",
  requireSignin,
  requireProjectAccess,
  getProject,
  handleAuthError
);
router.put(
  "/projects/:projectId",
  requireSignin,
  requireProjectAccess,
  requireWorkspaceOwnerOrAdmin,
  updateProject,
  handleAuthError
);
router.delete(
  "/projects/:projectId",
  requireSignin,
  requireProjectAccess,
  requireWorkspaceOwnerOrAdmin,
  deleteProject,
  handleAuthError
);

// Project Members
router.get(
  "/projects/:projectId/members",
  requireSignin,
  requireProjectAccess,
  getProjectMembers,
  handleAuthError
);
router.post(
  "/projects/:projectId/members",
  requireSignin,
  requireProjectAccess,
  requireProjectAdmin,
  addProjectMembers,
  handleAuthError
);
router.put(
  "/projects/:projectId/members/:userId",
  requireSignin,
  requireProjectAccess,
  requireProjectAdmin,
  updateProjectMember,
  handleAuthError
);
router.delete(
  "/projects/:projectId/members/:userId",
  requireSignin,
  requireProjectAccess,
  requireProjectAdmin,
  removeProjectMember,
  handleAuthError
);

// Boards and Columns
router.get(
  "/projects/:projectId/boards",
  requireSignin,
  requireProjectAccess,
  getProjectBoards,
  handleAuthError
);
router.post(
  "/projects/:projectId/boards",
  requireSignin,
  requireProjectAccess,
  requireProjectAdmin,
  createBoard,
  handleAuthError
);
router.get(
  "/boards/:boardId/columns",
  requireSignin,
  requireBoardAccess,
  getBoardColumns,
  handleAuthError
);
router.post(
  "/boards/:boardId/columns",
  requireSignin,
  requireBoardAccess,
  requireProjectAdmin,
  createColumn,
  handleAuthError
);
router.put(
  "/columns/:columnId",
  requireSignin,
  requireColumnAccess,
  requireProjectAdmin,
  updateColumn,
  handleAuthError
);
router.delete(
  "/columns/:columnId",
  requireSignin,
  requireColumnAccess,
  requireProjectAdmin,
  deleteColumn,
  handleAuthError
);

// Templates
router.get(
  "/workspaces/:workspaceId/templates",
  requireSignin,
  requireWorkspaceMember,
  getProjectTemplates,
  handleAuthError
);
router.get(
  "/templates",
  requireSignin,
  getPreMadeProjects,
  handleAuthError
);
router.post(
  "/workspaces/:workspaceId/templates",
  requireSignin,
  requireWorkspaceMember,
  requireWorkspaceOwnerOrAdmin,
  createWorkspaceTemplate,
  handleAuthError
);
router.post(
  "/workspaces/:workspaceId/projects/template",
  requireSignin,
  requireWorkspaceMember,
  createProjectFromTemplate,
  handleAuthError
);

// Project Settings
router.put(
  "/projects/:projectId/settings",
  requireSignin,
  requireProjectAccess,
  requireWorkspaceOwnerOrAdmin,
  updateProjectSettings,
  handleAuthError
);

// Bulk Add Members
router.post(
  "/projects/:projectId/members/bulk",
  requireSignin,
  requireProjectAccess,
  requireProjectAdmin,
  addProjectMembers,
  handleAuthError
);

// Activity and Stats
router.get(
  "/projects/:projectId/activity",
  requireSignin,
  requireProjectAccess,
  getProjectActivity,
  handleAuthError
);

router.get(
  "/projects/:projectId/stats",
  requireSignin,
  requireProjectAccess,
  getProjectStats,
  handleAuthError
);

router.get("/workspaces/:workspaceId/projects/archived", requireSignin, requireWorkspaceMember, requireWorkspaceAdmin, getArchivedProjects);
router.post("/projects/:projectId/restore", requireSignin, requireProjectAccess, requireProjectAdmin, restoreProject);

router.use(handleAuthError);

export default router;

