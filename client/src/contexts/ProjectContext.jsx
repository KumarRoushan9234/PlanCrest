/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useFeatures } from "../hooks/useFeatures";
import { projectService } from "../services/projectService";
import { useWorkspace } from "./WorkspaceContext";

const ProjectContext = createContext(null);

/** The projects this person can open in the current workspace. */
export const useProject = () => useContext(ProjectContext);

export function ProjectProvider({ children }) {
  const { currentWorkspace } = useWorkspace();
  const has = useFeatures();
  const workspaceId = has("projects") ? currentWorkspace?._id : undefined;
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchWorkspaceProjects = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const { data } = await projectService.getWorkspaceProjects(workspaceId);
      setProjects(data || []);
    } catch {
      toast.error("Couldn't load projects");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    setProjects([]);
    setLoading(true);
    fetchWorkspaceProjects();
  }, [fetchWorkspaceProjects]);

  const value = useMemo(() => ({ projects, loading, fetchWorkspaceProjects }), [projects, loading, fetchWorkspaceProjects]);
  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}
