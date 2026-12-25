import axios from 'axios';

import { API_BASE_URL } from "../config/api";

// Configure axios defaults
axios.defaults.withCredentials = true;

/**
 * Task Service
 * Handles all task-related API calls
 */
export const taskService = {
  // Get all tasks in workspace
  getWorkspaceTasks: async (workspaceId, filters = {}) => {
    try {
      const queryParams = new URLSearchParams(filters).toString();
      const response = await axios.get(`${API_BASE_URL}/workspaces/${workspaceId}/tasks${queryParams ? `?${queryParams}` : ''}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Get tasks by project
  getProjectTasks: async (projectId, filters = {}) => {
    try {
      const queryParams = new URLSearchParams(filters).toString();
      const response = await axios.get(`${API_BASE_URL}/projects/${projectId}/tasks${queryParams ? `?${queryParams}` : ''}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Get single task
  getTask: async (taskId) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/tasks/${taskId}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Create many tasks from the text of a CSV file
  importTasks: async (projectId, csv) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/projects/${projectId}/tasks/import`, { csv });
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Create task
  createTask: async (projectId, taskData) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/projects/${projectId}/tasks`, taskData);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Activity timeline for a task
  getTaskActivity: async (taskId) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/tasks/${taskId}/activity`);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Update task
  updateTask: async (taskId, taskData) => {
    try {
      const response = await axios.put(`${API_BASE_URL}/tasks/${taskId}`, taskData);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Delete task
  deleteTask: async (taskId) => {
    try {
      const response = await axios.delete(`${API_BASE_URL}/tasks/${taskId}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Change a task's status (also moves it to the matching board column)
  updateTaskStatus: async (taskId, status, columnId) => {
    try {
      const response = await axios.put(`${API_BASE_URL}/tasks/${taskId}/status`, { status, columnId });
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },

  // Subtask operations
  createSubtask: async (taskId, subtaskData) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/tasks/${taskId}/subtasks`, subtaskData);
      return response.data;
    } catch (error) {
      throw error.response?.data || error;
    }
  },
};

export default taskService;

