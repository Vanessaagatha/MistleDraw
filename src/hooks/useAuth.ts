import { createContext, useContext } from "react";

export interface Profile {
  displayName: string;
  avatarUrl: string | null;
  /** False when the profiles table isn't set up yet: the name then comes from the account itself. */
  stored: boolean;
}

export interface AccountUser {
  id: string;
  email: string | null;
  /** "google", "email", … */
  provider: string;
}

export type AuthStatus = "disabled" | "loading" | "signed-out" | "signed-in";

/** A message to show once, for example after coming back from an email link. */
export interface AuthNotice {
  tone: "good" | "bad";
  text: string;
}

export interface AuthApi {
  status: AuthStatus;
  user: AccountUser | null;
  profile: Profile | null;
  /** Arrived from a "reset password" email: ask for the new password. */
  recovery: boolean;
  notice: AuthNotice | null;
  clearNotice: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  /** Resolves to "confirm" when an email must be confirmed first. */
  signUp: (email: string, password: string) => Promise<"confirm" | "signed-in">;
  resendConfirmation: (email: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const off = () => Promise.reject(new Error("Accounts aren't set up."));

export const DISABLED_AUTH: AuthApi = {
  status: "disabled",
  user: null,
  profile: null,
  recovery: false,
  notice: null,
  clearNotice: () => {},
  signInWithGoogle: off,
  signInWithEmail: off,
  signUp: off,
  resendConfirmation: off,
  sendPasswordReset: off,
  updatePassword: off,
  updateDisplayName: off,
  signOut: off,
};

export const AuthContext = createContext<AuthApi>(DISABLED_AUTH);

export const useAuth = () => useContext(AuthContext);

export const MIN_PASSWORD = 8;
export const MAX_DISPLAY_NAME = 40;
