import { createNamespacedStorage, Storage } from 'vayu-storage';
import { AuthConfig, AuthService, AuthState, TokenData } from './types';

const STORAGE_KEYS = {
  TOKEN: 'token',
  SESSION_ID: 'session_id',
  USER_DATA: 'user_data',
  TOKEN_EXPIRY: 'token_expiry',
} as const;

/**
 * Create an auth service with the given configuration
 */
export function createAuthService<TUser = any>(
  config: AuthConfig
): AuthService<TUser> {
  const {
    apiBaseUrl,
    endpoints,
    storagePrefix = 'auth',
    refreshGracePeriod = 60,
    transformUser = (data: any) => data,
  } = config;

  const storage: Storage = createNamespacedStorage(storagePrefix);

  const service: AuthService<TUser> = {
    async storeAuthData(
      token: string,
      expiresAt: number,
      sessionId?: string,
      user?: TUser
    ): Promise<void> {
      const promises: Promise<void>[] = [
        storage.setItem(STORAGE_KEYS.TOKEN, token),
        storage.setItem(STORAGE_KEYS.TOKEN_EXPIRY, expiresAt.toString()),
      ];

      if (sessionId) {
        promises.push(storage.setItem(STORAGE_KEYS.SESSION_ID, sessionId));
      }

      if (user) {
        promises.push(
          storage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(user))
        );
      }

      await Promise.all(promises);
    },

    async getAuthToken(): Promise<string | null> {
      try {
        const token = await storage.getItem(STORAGE_KEYS.TOKEN);

        if (!token) {
          return null;
        }

        // Check if token is expired
        const expiryStr = await storage.getItem(STORAGE_KEYS.TOKEN_EXPIRY);
        if (expiryStr) {
          const expiry = parseInt(expiryStr, 10);
          const now = Math.floor(Date.now() / 1000);

          if (now >= expiry + refreshGracePeriod) {
            // Token expired, try to refresh
            const refreshed = await service.refreshToken();
            return refreshed ? await storage.getItem(STORAGE_KEYS.TOKEN) : null;
          }
        }

        return token;
      } catch (error) {
        console.error('[vayu-auth] Failed to get auth token:', error);
        return null;
      }
    },

    async getUserData(): Promise<TUser | null> {
      try {
        const userDataStr = await storage.getItem(STORAGE_KEYS.USER_DATA);
        return userDataStr ? JSON.parse(userDataStr) : null;
      } catch (error) {
        console.error('[vayu-auth] Failed to get user data:', error);
        return null;
      }
    },

    async getAuthState(): Promise<AuthState<TUser>> {
      try {
        const [token, user] = await Promise.all([
          service.getAuthToken(),
          service.getUserData(),
        ]);

        return {
          isAuthenticated: !!token,
          isLoading: false,
          user,
          token,
        };
      } catch (error) {
        console.error('[vayu-auth] Failed to get auth state:', error);
        return {
          isAuthenticated: false,
          isLoading: false,
          user: null,
          token: null,
        };
      }
    },

    async fetchCurrentUser(): Promise<TUser | null> {
      try {
        const token = await service.getAuthToken();
        if (!token) {
          return null;
        }

        const response = await fetch(`${apiBaseUrl}${endpoints.me}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          return null;
        }

        const data = await response.json();
        const user = transformUser(data) as TUser;

        // Update stored user data
        await storage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(user));

        return user;
      } catch (error) {
        console.error('[vayu-auth] Failed to fetch current user:', error);
        return null;
      }
    },

    async refreshToken(): Promise<boolean> {
      try {
        const currentToken = await storage.getItem(STORAGE_KEYS.TOKEN);
        if (!currentToken) {
          return false;
        }

        const response = await fetch(`${apiBaseUrl}${endpoints.refresh}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${currentToken}`,
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          // Only clear auth data for authentication errors
          if (response.status === 401 || response.status === 403) {
            await service.clearAuthData();
          }
          return false;
        }

        const data = await response.json();

        // Store new token data
        // Expects response: { jwt_token, session_id?, expires_at }
        await service.storeAuthData(
          data.jwt_token || data.token,
          data.expires_at || data.expiresAt,
          data.session_id || data.sessionId
        );

        return true;
      } catch (error) {
        console.error('[vayu-auth] Failed to refresh token:', error);
        return false;
      }
    },

    async logout(): Promise<boolean> {
      try {
        const token = await storage.getItem(STORAGE_KEYS.TOKEN);

        if (token) {
          try {
            await fetch(`${apiBaseUrl}${endpoints.logout}`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
            });
          } catch (error) {
            console.warn(
              '[vayu-auth] Backend logout failed, continuing with local cleanup:',
              error
            );
          }
        }

        await service.clearAuthData();
        return true;
      } catch (error) {
        console.error('[vayu-auth] Logout failed:', error);
        return false;
      }
    },

    async clearAuthData(): Promise<void> {
      await Promise.all([
        storage.removeItem(STORAGE_KEYS.TOKEN),
        storage.removeItem(STORAGE_KEYS.SESSION_ID),
        storage.removeItem(STORAGE_KEYS.USER_DATA),
        storage.removeItem(STORAGE_KEYS.TOKEN_EXPIRY),
      ]);
    },

    async isAuthenticated(): Promise<boolean> {
      const token = await service.getAuthToken();
      return !!token;
    },
  };

  return service;
}
