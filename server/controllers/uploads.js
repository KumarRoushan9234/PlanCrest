import fs from "node:fs";
import mongoose from "mongoose";
import User from "../models/user.js";
import Attachment from "../models/attachment.js";
import StoredFile from "../models/storedFile.js";
import { HttpError, getAccessibleProjectIds, getWorkspaceAccess } from "../utils/workspaceAccess.js";
import { canOpenFile } from "../utils/fileAccess.js";
import { deleteFileIfUnused, diskPath, saveFile } from "../utils/storage.js";
import { sanitizeUser } from "../utils/accounts.js";

const fail = (res, error, fallback) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  console.error(fallback, error);
  return res.status(500).json({ success: false, message: fallback });
};

const discard = (file) => file && fs.rm(file.path, { force: true }, () => {});

const assertProject = async (workspaceId, projectId, userId, access) => {
  const allowed = await getAccessibleProjectIds(workspaceId, userId, access);
  if (!allowed.some((id) => String(id) === String(projectId))) throw new HttpError(403, "You don't have access to that project");
};

/** GET /api/uploads/status */
export const getStorageStatus = (req, res) => res.json({ success: true, enabled: true });

export const uploadProfilePhoto = async (req, res) => {
  try {
    if (!req.file) throw new HttpError(400, "No file provided");
    const user = await User.findById(req.auth._id);
    if (!user) throw new HttpError(404, "User not found");

    const previous = user.avatar?.url;
    const file = await saveFile(req.file, { kind: "avatar", uploadedBy: user._id });
    user.avatar = { url: file.url, publicId: file.publicId };
    await user.save();
    await deleteFileIfUnused(previous);

    return res.json({ success: true, message: "Profile photo updated", data: { avatar: user.avatar, user: sanitizeUser(user) } });
  } catch (error) {
    discard(req.file);
    return fail(res, error, "Failed to upload profile photo");
  }
};

export const uploadDocument = async (req, res) => {
  try {
    const userId = req.auth._id;
    const { workspaceId, projectId } = req.body;
    if (!req.file) throw new HttpError(400, "No file provided");

    const access = await getWorkspaceAccess(workspaceId, userId);
    if (projectId) await assertProject(workspaceId, projectId, userId, access);

    const file = await saveFile(req.file, { kind: "document", uploadedBy: userId });
    const attachment = await Attachment.create({
      ...file,
      attachedTo: { model: "Document", id: workspaceId },
      project: projectId || null,
      workspace: workspaceId,
      uploadedBy: userId,
    });
    return res.status(201).json({ success: true, message: "Document uploaded successfully", data: attachment });
  } catch (error) {
    discard(req.file);
    return fail(res, error, "Failed to upload document");
  }
};

export const uploadChatAttachment = async (req, res) => {
  try {
    if (!req.file) throw new HttpError(400, "No file provided");
    await getWorkspaceAccess(req.body.workspaceId, req.auth._id);
    const file = await saveFile(req.file, { kind: "chat", uploadedBy: req.auth._id });
    return res.status(201).json({ success: true, message: "Attachment uploaded successfully", data: file });
  } catch (error) {
    discard(req.file);
    return fail(res, error, "Failed to upload attachment");
  }
};

// Types a browser can show without running anything. The rest download.
const SHOWN = /^(image\/(?!svg)[\w.+-]+|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf|text\/(plain|csv))$/;

/** GET /api/files/:id/:name: a file kept on this server, for people allowed to open it */
export const openFile = async (req, res, next) => {
  try {
    const { id } = req.params;
    const file = mongoose.isValidObjectId(id) ? await StoredFile.findById(id).lean() : null;
    if (!file || file.provider !== "local" || !(await canOpenFile(file, req.auth._id))) {
      return res.status(404).json({ error: "File not found" });
    }
    const shown = SHOWN.test(file.mimeType) && req.query.download === undefined;
    res.set({
      "Content-Type": /^text\//.test(file.mimeType) ? "text/plain; charset=utf-8" : file.mimeType,
      "Content-Disposition": `${shown ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    });
    // Chrome's PDF viewer doesn't work in a sandbox
    if (file.mimeType !== "application/pdf") res.set("Content-Security-Policy", "default-src 'none'; sandbox");
    return res.sendFile(diskPath(id), { headers: { "Content-Type": res.get("Content-Type") }, dotfiles: "allow" }, (error) => {
      if (!error || res.headersSent) return;
      res.status(404).json({ error: "File not found" });
    });
  } catch (error) {
    return next(error);
  }
};

export const listDocuments = async (req, res) => {
  try {
    const userId = req.auth._id;
    const { workspaceId, projectId } = req.query;

    const access = await getWorkspaceAccess(workspaceId, userId);
    const allowed = await getAccessibleProjectIds(workspaceId, userId, access);

    const filter = {
      workspace: workspaceId,
      "attachedTo.model": "Document",
      isDeleted: { $ne: true },
      // Workspace-wide files, plus files in projects this person can open
      $or: [{ project: null }, { project: { $exists: false } }, { project: { $in: allowed } }],
    };

    if (projectId) {
      if (!allowed.some((id) => String(id) === String(projectId))) {
        throw new HttpError(403, "You don't have access to that project");
      }
      delete filter.$or;
      filter.project = projectId;
    }

    const documents = await Attachment.find(filter)
      .populate("uploadedBy", "name email avatar")
      .populate("project", "name key")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, data: documents, canManageAll: access.isManager });
  } catch (error) {
    return fail(res, error, "Failed to fetch documents");
  }
};

const loadOwnedDocument = async (documentId, userId, verb) => {
  if (!mongoose.Types.ObjectId.isValid(documentId)) throw new HttpError(404, "Document not found");
  const document = await Attachment.findOne({ _id: documentId, "attachedTo.model": "Document" });
  if (!document || document.isDeleted) throw new HttpError(404, "Document not found");

  const access = await getWorkspaceAccess(document.workspace, userId);
  if (!access.isManager && String(document.uploadedBy) !== String(userId)) {
    throw new HttpError(403, `Only the uploader or a workspace admin can ${verb} this file`);
  }
  return document;
};

export const deleteDocument = async (req, res) => {
  try {
    const document = await loadOwnedDocument(req.params.documentId, req.auth._id, "delete");
    await document.deleteOne();
    await deleteFileIfUnused(document.url);
    return res.json({ success: true, message: "Document deleted" });
  } catch (error) {
    return fail(res, error, "Failed to delete document");
  }
};

export const updateDocumentMetadata = async (req, res) => {
  try {
    const { name, description } = req.body;
    const document = await loadOwnedDocument(req.params.documentId, req.auth._id, "edit");

    if (name?.trim()) {
      document.originalName = name.trim();
      document.filename = name.trim();
    }
    if (description !== undefined) document.description = description;
    await document.save();

    return res.json({ success: true, message: "Document updated", data: document });
  } catch (error) {
    return fail(res, error, "Failed to update document");
  }
};
