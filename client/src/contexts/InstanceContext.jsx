/* eslint-disable react-refresh/only-export-components */
import axios from "axios";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { API_BASE_URL } from "../config/api";

const InstanceContext = createContext(null);

/** How this installation is set up: `config` is null while loading, `failed` when the server can't be reached. */
export const useInstance = () => useContext(InstanceContext);

export function InstanceProvider({ children }) {
  const [config, setConfig] = useState(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      setConfig((await axios.get(`${API_BASE_URL}/auth/config`, { timeout: 15000 })).data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);

  const value = useMemo(() => ({ config, failed, reload }), [config, failed, reload]);
  return <InstanceContext.Provider value={value}>{children}</InstanceContext.Provider>;
}
