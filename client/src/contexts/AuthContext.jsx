/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { API_BASE_URL } from "../config/api";
import { getGoogleIdToken } from "../config/firebase";
import { useInstance } from "./InstanceContext";

axios.defaults.withCredentials = true;

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const post = async (path, body) => (await axios.post(`${API_BASE_URL}${path}`, body)).data;
const put = async (path, body) => (await axios.put(`${API_BASE_URL}${path}`, body)).data;

/** Requests throw axios errors. `errorText(error)` turns one into a sentence for the page. */
export const errorText = (error, fallback = "Something went wrong. Please try again.") => error?.response?.data?.error || (error?.response ? fallback : "Can't reach the server. Check your connection.");

export function AuthProvider({ children }) {
  const { config } = useInstance();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreachable, setUnreachable] = useState(false);
  const google = config?.google;

  const checkAuthStatus = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${API_BASE_URL}/current-user`, { timeout: 15000 });
      setUser(data);
      setUnreachable(false);
    } catch (error) {
      // Only a 401 means signed out. A slow or failing API must not send people to the login page.
      setUnreachable(error.response?.status !== 401);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  // The session can end while the app is open: signed out elsewhere, or deactivated by an admin
  useEffect(() => {
    const id = axios.interceptors.response.use(undefined, (error) => {
      if (error.response?.status === 401) setUser(null);
      return Promise.reject(error);
    });
    return () => axios.interceptors.response.eject(id);
  }, []);

  const actions = useMemo(() => {
    const signIn = async (request) => {
      const data = await request;
      setUser(data);
      setUnreachable(false);
      return data;
    };
    return {
      setUserData: setUser,
      login: (email, password) => signIn(post("/login", { email, password })),
      loginToDemo: (person) => signIn(post("/demo/sign-in", { person })),
      completeSetup: (form) => signIn(post("/setup", form)),
      acceptWelcome: (token, password) => signIn(post(`/welcome/${token}`, { password })),
      /** Signs them straight in when there is nothing left to verify. */
      register: async (form) => {
        const data = await post("/register", form);
        if (data.signedIn) setUser(data);
        return data;
      },
      loginWithGoogle: async (invite) => {
        // The server verifies this token; it never trusts profile fields from the browser
        try {
          await signIn(post("/firebase-auth", { idToken: await getGoogleIdToken(google), invite }));
        } catch (error) {
          if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error?.code)) return;
          toast.error(error?.code === "auth/popup-blocked" ? "Your browser blocked Google's window. Allow popups and try again." : errorText(error, "Google sign-in failed"));
        }
      },
      verifyEmail: (email, code) => post("/verify-email", { email, code }),
      resendVerification: (email) => post("/resend-verification", { email }),
      forgotPassword: (email) => post("/forgot-password", { email }),
      resetPassword: (email, code, newPassword) => post("/reset-password", { email, code, newPassword }),
      updateProfile: async (profile) => {
        const data = await put("/update-profile", profile);
        setUser(data.user);
        return data;
      },
      changePassword: (form) => put("/change-password", form),
      logout: async () => {
        // Signed out here even if the server can't be told
        await post("/logout").catch(() => {});
        setUser(null);
      },
    };
  }, [google]);

  const value = useMemo(
    () => ({ user, loading, unreachable, isAuthenticated: Boolean(user), isGoogleSignInEnabled: Boolean(google), checkAuthStatus, ...actions }),
    [user, loading, unreachable, google, checkAuthStatus, actions]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
