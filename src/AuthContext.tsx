import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  ReactNode,
} from 'react';
import { AuthConfig, AuthService, AuthState } from './types';
import { createAuthService } from './authService';

interface AuthContextType<TUser = any> {
  authState: AuthState<TUser>;
  isLoading: boolean;
  login: (
    token: string,
    expiresAt: number,
    sessionId?: string,
    user?: TUser
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshUserData: () => Promise<void>;
  authService: AuthService<TUser>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps<TUser = any> {
  children: ReactNode;
  config: AuthConfig;
  /**
   * Optional: provide your own auth service instance
   * If not provided, one will be created from config
   */
  authService?: AuthService<TUser>;
}

export function AuthProvider<TUser = any>({
  children,
  config,
  authService: providedAuthService,
}: AuthProviderProps<TUser>) {
  const authService = providedAuthService || createAuthService<TUser>(config);

  const [authState, setAuthState] = useState<AuthState<TUser>>({
    isAuthenticated: false,
    isLoading: true,
    user: null,
    token: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      initializeAuthState();
    }
  }, []);

  const initializeAuthState = async () => {
    try {
      const state = await authService.getAuthState();
      setAuthState({ ...state, isLoading: false });

      // If authenticated but no user data, fetch it
      if (state.isAuthenticated && !state.user) {
        await refreshUserData();
      }
    } catch (error) {
      console.error('[vayu-auth] Failed to initialize auth state:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (
    token: string,
    expiresAt: number,
    sessionId?: string,
    user?: TUser
  ) => {
    await authService.storeAuthData(token, expiresAt, sessionId, user);

    setAuthState({
      isAuthenticated: true,
      isLoading: false,
      token,
      user: user || null,
    });

    // If no user data provided, fetch it
    if (!user) {
      await refreshUserData();
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setAuthState({
        isAuthenticated: false,
        isLoading: false,
        user: null,
        token: null,
      });
    }
  };

  const refreshUserData = async () => {
    try {
      const userData = await authService.fetchCurrentUser();
      setAuthState((prevState) => ({
        ...prevState,
        user: userData,
      }));
    } catch (error) {
      console.error('[vayu-auth] Failed to refresh user data:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        authState,
        isLoading,
        login,
        logout,
        refreshUserData,
        authService,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth<TUser = any>(): AuthContextType<TUser> {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context as AuthContextType<TUser>;
}
