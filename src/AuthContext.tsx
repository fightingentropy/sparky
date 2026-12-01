import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import { clearLocalExamProgress, clearLocalExamProgressOnAuthFailure } from "./examProgressSync";
import {
  login as apiLogin,
  signup as apiSignup,
  getMe,
  updateProfile as apiUpdateProfile,
  setToken,
  startLibrarySession,
  endLibrarySession,
  isLibraryMaterialUrl,
  ApiError,
  type ApiUser,
  type LibraryMaterial,
  type ProfileUpdate
} from "./api";

type User = ApiUser;

const NO_MATERIALS: readonly LibraryMaterial[] = [];
const LIBRARY_SESSION_RENEW_MS = 6 * 3600 * 1000;

type AuthState = {
  user: User | null;
  loading: boolean;
  /**
   * The admin's private library, once its books can actually be opened (the
   * reading session is in place). Empty for every other account.
   */
  library: readonly LibraryMaterial[];
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  updateProfile: (update: ProfileUpdate) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  library: NO_MATERIALS,
  login: async () => {},
  signup: async () => {},
  updateProfile: async () => {},
  logout: () => {},
});

function hasStoredToken(): boolean {
  try {
    return localStorage.getItem("sparky-token") !== null;
  } catch {
    return false;
  }
}

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [library, setLibrary] = useState<readonly LibraryMaterial[]>(NO_MATERIALS);

  useEffect(() => {
    if (!hasStoredToken()) {
      setLoading(false);
      return;
    }
    getMe()
      .then((res) => setUser(res.user))
      .catch((err) => {
        // Only clear the token on an explicit auth failure. Network errors,
        // timeouts and 5xx should leave the user signed in so they can retry
        // when the connection comes back.
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setToken(null);
          // The next account to sign in here must not inherit or upload the
          // answers of the session that just expired (logout() does the same).
          try {
            clearLocalExamProgressOnAuthFailure(err.status, localStorage);
          } catch {}
        }
      })
      .finally(() => setLoading(false));
  }, []);

  // Books open in their own tab, which needs the reading cookie. The shelf and
  // the question links only appear once it is set, so a link never dead-ends.
  const userId = user?.id ?? null;
  const userMaterials = user?.materials;
  useEffect(() => {
    const materials = (userMaterials ?? []).filter((material) => isLibraryMaterialUrl(material?.url));
    if (!userId || materials.length === 0) {
      setLibrary(NO_MATERIALS);
      return;
    }
    let cancelled = false;
    let startedAt = 0;
    const start = () => {
      startedAt = Date.now();
      startLibrarySession()
        .then(() => {
          if (!cancelled) setLibrary(materials);
        })
        .catch(() => {
          if (!cancelled) setLibrary(NO_MATERIALS);
        });
    };
    start();
    // The cookie lasts 12 hours and an installed app can stay open for days:
    // renew it when the app comes back into view after a long while.
    const renew = () => {
      if (document.visibilityState === "visible" && Date.now() - startedAt > LIBRARY_SESSION_RENEW_MS) start();
    };
    document.addEventListener("visibilitychange", renew);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", renew);
    };
  }, [userId, userMaterials]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiLogin(email, password);
    setUser(res.user);
  }, []);

  const signup = useCallback(async (email: string, password: string) => {
    const res = await apiSignup(email, password);
    setUser(res.user);
  }, []);

  const updateProfile = useCallback(async (update: ProfileUpdate) => {
    const res = await apiUpdateProfile(update);
    setUser(res.user);
  }, []);

  const logout = useCallback(() => {
    // While the token is still there: the cookie is cleared for whoever asks.
    void endLibrarySession();
    setToken(null);
    setUser(null);
    // Answers stored on this device belong to the account that just left; the
    // server keeps them. Without this the next account to sign in here would
    // inherit and upload them.
    try {
      clearLocalExamProgress(localStorage);
    } catch {}
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, library, login, signup, updateProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
