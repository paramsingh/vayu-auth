/**
 * Configuration for the auth service
 */
export interface AuthConfig {
  /**
   * Base URL for auth API endpoints
   * e.g., 'https://api.myapp.com'
   */
  apiBaseUrl: string;

  /**
   * Endpoint paths (relative to apiBaseUrl)
   */
  endpoints: {
    /** POST endpoint to refresh token. Should accept Authorization header with current token */
    refresh: string;
    /** POST endpoint to logout. Should accept Authorization header */
    logout: string;
    /** GET endpoint to fetch current user. Should accept Authorization header */
    me: string;
  };

  /**
   * Storage key prefix for namespacing
   * @default 'auth'
   */
  storagePrefix?: string;

  /**
   * Grace period in seconds before token expiry to trigger refresh
   * @default 60
   */
  refreshGracePeriod?: number;

  /**
   * Transform the user data from API response
   * Use this to convert snake_case to camelCase, etc.
   */
  transformUser?: (data: any) => any;
}

/**
 * Token data stored in secure storage
 */
export interface TokenData {
  token: string;
  expiresAt: number; // Unix timestamp in seconds
  sessionId?: string;
}

/**
 * Authentication state
 */
export interface AuthState<TUser = any> {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: TUser | null;
  token: string | null;
}

/**
 * Auth service interface
 */
export interface AuthService<TUser = any> {
  /**
   * Store authentication data after login
   */
  storeAuthData(
    token: string,
    expiresAt: number,
    sessionId?: string,
    user?: TUser
  ): Promise<void>;

  /**
   * Get the current auth token, refreshing if expired
   */
  getAuthToken(): Promise<string | null>;

  /**
   * Get the current auth state
   */
  getAuthState(): Promise<AuthState<TUser>>;

  /**
   * Get stored user data
   */
  getUserData(): Promise<TUser | null>;

  /**
   * Fetch fresh user data from the API
   */
  fetchCurrentUser(): Promise<TUser | null>;

  /**
   * Refresh the auth token
   */
  refreshToken(): Promise<boolean>;

  /**
   * Logout and clear all auth data
   */
  logout(): Promise<boolean>;

  /**
   * Clear all stored auth data
   */
  clearAuthData(): Promise<void>;

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): Promise<boolean>;
}
