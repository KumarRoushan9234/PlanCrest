import mongoose from "mongoose";
const { Schema } = mongoose;

const workspaceSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    logo: {
      type: String,
      default: null,
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    companyInfo: {
      industry: { type: String, trim: true },
      size: {
        type: String,
        enum: ["1-10", "11-50", "51-200", "201-500", "500+"],
      },
      website: { type: String, trim: true },
    },
    settings: {
      defaultPermissions: {
        canCreateProjects: { type: Boolean, default: true },
        canInviteMembers: { type: Boolean, default: true },
        canManageBilling: { type: Boolean, default: false },
      },
      // Feature keys (utils/features.js) this workspace has switched off
      disabledFeatures: [String],
      // Admin-specific feature controls (Owner can toggle for Admins)
      adminPermissions: {
        canCreateProjects: { type: Boolean, default: true },
        canDeleteProjects: { type: Boolean, default: false },
        canManageEmployees: { type: Boolean, default: true },
        canManageClients: { type: Boolean, default: true },
        canManageIntegrations: { type: Boolean, default: true },
        canAccessAnalytics: { type: Boolean, default: true },
        canManageBilling: { type: Boolean, default: false },
      },
      // Employee-specific feature controls (Owner and Admin can toggle)
      employeePermissions: {
        canCreateTasks: { type: Boolean, default: true },
        canDeleteTasks: { type: Boolean, default: false },
        canCreateDocs: { type: Boolean, default: true },
        canDeleteDocs: { type: Boolean, default: false },
        canUseChat: { type: Boolean, default: true },
        canTrackTime: { type: Boolean, default: true },
        canUploadFiles: { type: Boolean, default: true },
        canInviteClients: { type: Boolean, default: false },
        canViewAnalytics: { type: Boolean, default: false },
      },
      // Client-specific feature controls (Owner and Admin can toggle)
      clientPermissions: {
        canViewTasks: { type: Boolean, default: true },
        canCommentOnTasks: { type: Boolean, default: true },
        canCreateTasks: { type: Boolean, default: false },
        canViewDocs: { type: Boolean, default: true },
        canCommentOnDocs: { type: Boolean, default: true },
        canUploadFiles: { type: Boolean, default: true },
        canUseChat: { type: Boolean, default: false },
        canViewProgress: { type: Boolean, default: true },
      },
      branding: {
        primaryColor: { type: String, default: "#6366f1" },
        accentColor: { type: String, default: "#8b5cf6" },
        logo: { type: String, default: null },
      },
    },
    // Calendar settings
    calendarSettings: {
      enabled: { type: Boolean, default: true },
      defaultView: { type: String, enum: ["month", "week", "day", "list"], default: "month" },
      workingDays: {
        type: [String],
        default: ["monday", "tuesday", "wednesday", "thursday", "friday"],
      },
      workingHours: {
        start: { type: String, default: "09:00" },
        end: { type: String, default: "17:00" },
      },
      timezone: { type: String, default: "UTC" },
      allowExternalIntegrations: { type: Boolean, default: true },
    },
    status: {
      type: String,
      enum: ["active", "suspended", "archived"],
      default: "active",
    },
  },
  { timestamps: true }
);

// Indexes for better query performance
workspaceSchema.index({ owner: 1 });
// Index already defined in schema with unique: true
workspaceSchema.index({ status: 1 });
workspaceSchema.index({ createdAt: -1 });

export default mongoose.model("Workspace", workspaceSchema);
