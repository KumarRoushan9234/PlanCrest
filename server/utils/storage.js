import fs from "node:fs/promises";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { dataDir } from "../config/env.js";
import Attachment from "../models/attachment.js";
import StoredFile from "../models/storedFile.js";

/*
 * Uploaded files go to a folder on this server, or to Cloudinary when its keys
 * are set. Every upload has a StoredFile record; attachments refer to it by url.
 */

const filesDir = path.join(dataDir, "files");

const usesCloudinary = () => Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

const cloud = () => {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return cloudinary;
};

export const storageName = () => (usesCloudinary() ? "Cloudinary" : "This server");

/** The ID is a database ObjectId, so the path can't be steered anywhere else. */
export const diskPath = (id) => path.join(filesDir, String(id).slice(-2), String(id));

const saveToDisk = async (file, id, name) => {
  const target = diskPath(id);
  await fs.mkdir(path.dirname(target), { recursive: true });
  // Copy rather than rename: the upload folder may be on another disk
  await fs.copyFile(file.path, target);
  return { url: `/api/files/${id}/${encodeURIComponent(name)}`, publicId: String(id), provider: "local", resourceType: file.mimetype.startsWith("image/") ? "image" : "raw" };
};

const saveToCloudinary = async (file, kind) => {
  const options = { resource_type: file.mimetype.startsWith("image/") ? "image" : "raw", folder: `plancrest/${kind}` };
  if (kind === "avatar") options.transformation = [{ width: 512, height: 512, crop: "fill", gravity: "face" }];
  const result = await cloud().uploader.upload(file.path, options);
  return { url: result.secure_url, publicId: result.public_id, provider: "cloudinary", resourceType: result.resource_type };
};

/** Store an upload that multer wrote to a temporary file, and return what an attachment needs. */
export const saveFile = async (file, { kind, uploadedBy }) => {
  // Browsers send UTF-8 names that multer reads as latin1
  const utf8 = Buffer.from(file.originalname, "latin1").toString("utf8");
  const name = (utf8.includes("\uFFFD") ? file.originalname : utf8).slice(0, 200);
  try {
    const record = new StoredFile({ name, mimeType: file.mimetype, size: file.size, kind, uploadedBy });
    record.set(await (usesCloudinary() ? saveToCloudinary(file, kind) : saveToDisk(file, record._id, name)));
    await record.save();
    return fileFields(record);
  } finally {
    await fs.rm(file.path, { force: true });
  }
};

const fileFields = ({ name, mimeType, size, url, provider, publicId, resourceType }) => ({
  filename: name,
  originalName: name,
  mimeType,
  size,
  bytes: size,
  url,
  thumbnailUrl: url,
  provider,
  publicId,
  resourceType,
});

/**
 * Attachment fields for something a person says they are attaching. Files are
 * looked up rather than believed, so nobody can attach (and later delete) a
 * file they were never given. Anything else must be a plain https link.
 */
export const attachmentFields = async (input, canOpen) => {
  const url = String(input?.url || "");
  const file = await StoredFile.findOne({ url });
  if (file) return (await canOpen(file)) ? fileFields(file) : null;
  if (!/^https:\/\//i.test(url)) return null;
  const name = String(input.originalName || input.filename || "Link").slice(0, 200);
  return {
    filename: name,
    originalName: name,
    mimeType: String(input.mimeType || "application/octet-stream").slice(0, 100),
    size: Number(input.size) || 0,
    url,
    thumbnailUrl: /^https:\/\//i.test(input.thumbnailUrl || "") ? input.thumbnailUrl : url,
    provider: ["google_drive", "link"].includes(input.provider) ? input.provider : "link",
  };
};

/** Delete the stored file behind a url once nothing shows it any more. */
export const deleteFileIfUnused = async (url) => {
  const file = url && (await StoredFile.findOne({ url }));
  if (!file || (await Attachment.exists({ url, isDeleted: { $ne: true } }))) return;
  try {
    if (file.provider === "local") await fs.rm(diskPath(file._id), { force: true });
    else await cloud().uploader.destroy(file.publicId, { resource_type: file.resourceType });
    await file.deleteOne();
  } catch (error) {
    console.error("A stored file could not be deleted:", error.message);
  }
};

export const checkStorage = async () => {
  if (usesCloudinary()) {
    await cloud().api.ping();
    return "Cloudinary answered";
  }
  await fs.mkdir(filesDir, { recursive: true });
  const probe = path.join(filesDir, ".check");
  await fs.writeFile(probe, "ok");
  await fs.rm(probe);
  return "This server can save files";
};

export const storageUsed = async () => {
  const [total] = await StoredFile.aggregate([{ $group: { _id: null, bytes: { $sum: "$size" }, count: { $sum: 1 } } }]);
  return { bytes: total?.bytes || 0, count: total?.count || 0 };
};
