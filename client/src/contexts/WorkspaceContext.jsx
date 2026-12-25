/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { workspaceService } from "../services/workspaceService";
import { useAuth } from "./AuthContext";

const LAST_WORKSPACE = "pc:workspace";

const WorkspaceContext = createContext(null);
export const useWorkspace = () => useContext(WorkspaceContext);

/** The workspaces this person is in, the one that is open, and who is in it. Actions throw the server's `{ error }`. */
export function WorkspaceProvider({ children }) {
  const userId = useAuth().user?._id;
  const [workspaces, setWorkspaces] = useState([]);
  const [currentId, setCurrentId] = useState(() => localStorage.getItem(LAST_WORKSPACE));
  const [workspaceMembers, setWorkspaceMembers] = useState([]);
  const [status, setStatus] = useState("loading"); // of the first fetch: loading | ready | failed

  const currentWorkspace = workspaces.find((w) => w._id === currentId) || workspaces[0] || null;
  const workspaceId = currentWorkspace?._id;

  const switchWorkspace = useCallback((workspace) => {
    localStorage.setItem(LAST_WORKSPACE, workspace._id);
    setCurrentId(workspace._id);
  }, []);

  /** Pass an id to open that workspace, such as one just joined. */
  const fetchUserWorkspaces = useCallback(
    async (openId) => {
      try {
        const { data } = await workspaceService.getUserWorkspaces();
        setWorkspaces(data);
        if (openId) switchWorkspace({ _id: openId });
        setStatus("ready");
      } catch {
        setStatus((s) => (s === "ready" ? s : "failed"));
      }
    },
    [switchWorkspace]
  );

  const fetchWorkspaceMembers = useCallback(async (id) => {
    const { data } = await workspaceService.getWorkspaceMembers(id).catch(() => ({ data: [] }));
    setWorkspaceMembers(data || []);
  }, []);

  useEffect(() => {
    // Signed out: the next person must not see this one's workspaces
    setWorkspaces([]);
    setStatus("loading");
    if (userId) fetchUserWorkspaces();
  }, [userId, fetchUserWorkspaces]);

  useEffect(() => {
    setWorkspaceMembers([]);
    if (workspaceId) fetchWorkspaceMembers(workspaceId);
  }, [workspaceId, fetchWorkspaceMembers]);

  const createWorkspace = useCallback(
    async (form) => {
      const { data } = await workspaceService.createWorkspace(form);
      setWorkspaces((list) => [...list, { ...data, role: "owner" }]);
      switchWorkspace(data);
      return data;
    },
    [switchWorkspace]
  );

  const updateWorkspace = useCallback(async (id, changes) => {
    const { data } = await workspaceService.updateWorkspace(id, changes);
    setWorkspaces((list) => list.map((w) => (w._id === id ? { ...w, name: data.name, settings: data.settings } : w)));
  }, []);

  const value = useMemo(
    () => ({ workspaces, currentWorkspace, workspaceMembers, status, fetchUserWorkspaces, fetchWorkspaceMembers, createWorkspace, updateWorkspace, switchWorkspace }),
    [workspaces, currentWorkspace, workspaceMembers, status, fetchUserWorkspaces, fetchWorkspaceMembers, createWorkspace, updateWorkspace, switchWorkspace]
  );
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
