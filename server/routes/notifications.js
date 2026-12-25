import express from "express";
import {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
  deleteNotification,
  getNotificationSettings,
  updateNotificationSettings,
} from "../controllers/notifications.js";
import { requireAuth } from "../middlewares/index.js";

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * @route   GET /api/notifications
 * @desc    Get user notifications with pagination and filtering
 * @access  Private
 */
router.get("/notifications", getUserNotifications);

/**
 * @route   GET /api/notifications/unread-count
 * @desc    Get count of unread notifications
 * @access  Private
 */
router.get("/notifications/unread-count", getUnreadCount);

/**
 * @route   GET /api/notifications/settings
 * @desc    Get user notification settings
 * @access  Private
 */
router.get("/notifications/settings", getNotificationSettings);

/**
 * @route   PUT /api/notifications/settings
 * @desc    Update user notification settings
 * @access  Private
 */
router.put("/notifications/settings", updateNotificationSettings);

/**
 * @route   PUT /api/notifications/read-all
 * @desc    Mark all notifications as read
 * @access  Private
 */
router.put("/notifications/read-all", markAllAsRead);

/**
 * @route   PUT /api/notifications/:id/read
 * @desc    Mark a specific notification as read
 * @access  Private
 */
router.put("/notifications/:id/read", markAsRead);

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Delete a notification
 * @access  Private
 */
router.delete("/notifications/:id", deleteNotification);

export default router;

