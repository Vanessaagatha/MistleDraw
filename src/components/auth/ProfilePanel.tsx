import { Cloud, CloudUpload, LogOut, Pencil } from "lucide-react";
import { requestImport } from "../../lib/cloud/importOffer";
import { useState } from "react";
import { MAX_DISPLAY_NAME, MIN_PASSWORD, useAuth } from "../../hooks/useAuth";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";
import { errorText } from "../../lib/auth/errors";
import { Field, FormMessage } from "./fields";

/** Signed in: who you are, your name, and sign out. */
export function ProfilePanel() {
  const { user, profile, updateDisplayName, signOut } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  if (!user || !profile) return null;

  const initial = profile.displayName.trim().charAt(0).toUpperCase() || "✦";
  const method = user.provider === "google" ? "Google" : "Email and password";

  return (
    <div className="flex flex-col gap-5" data-testid="profile">
      <div className="flex items-center gap-4">
        {profile.avatarUrl ? (
          <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-16 rounded-full border-2 border-ink object-cover" />
        ) : (
          <span aria-hidden className="grid size-16 place-items-center rounded-full border-2 border-ink bg-gold text-2xl font-semibold text-ink">
            {initial}
          </span>
        )}
        <div className="min-w-0">
          <p className="hand text-xl text-berry">hello,</p>
          <h2 className="break-words text-2xl font-semibold leading-tight" data-testid="profile-name">
            {profile.displayName}
          </h2>
        </div>
      </div>

      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            setMsg(null);
            updateDisplayName(name)
              .then(() => {
                setEditing(false);
                setMsg({ tone: "good", text: "Name saved." });
              })
              .catch((err: unknown) => setMsg({ tone: "bad", text: errorText(err) }))
              .finally(() => setBusy(false));
          }}
        >
          <Field label="Your name" autoFocus maxLength={MAX_DISPLAY_NAME} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex gap-2">
            <SecondaryButton type="button" onClick={() => setEditing(false)} className="flex-1">
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" disabled={busy} className="flex-1">
              Save name
            </PrimaryButton>
          </div>
        </form>
      ) : (
        profile.stored && (
          <SecondaryButton
            onClick={() => {
              setName(profile.displayName);
              setEditing(true);
              setMsg(null);
            }}
            className="w-fit !px-4 !py-2 text-sm"
          >
            <Pencil className="size-4" /> Change name
          </SecondaryButton>
        )
      )}
      {msg && <FormMessage tone={msg.tone}>{msg.text}</FormMessage>}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-2xl bg-paper px-4 py-3 text-sm">
        <dt className="text-ink/70">Email</dt>
        <dd className="min-w-0 break-words font-medium" data-testid="profile-email">
          {user.email ?? "–"}
        </dd>
        <dt className="text-ink/70">Signs in with</dt>
        <dd className="font-medium">{method}</dd>
      </dl>

      <p className="flex items-start gap-2 text-sm text-ink/70">
        <Cloud className="mt-0.5 size-4 shrink-0 text-frost-deep" />
        Your albums stay on this device until you choose to back them up.
      </p>
      <SecondaryButton onClick={requestImport} className="w-full">
        <CloudUpload className="size-4" /> Move photos from this device
      </SecondaryButton>

      <SecondaryButton onClick={() => void signOut().catch((err: unknown) => setMsg({ tone: "bad", text: errorText(err) }))} className="w-full">
        <LogOut className="size-4" /> Sign out
      </SecondaryButton>
    </div>
  );
}

/** Arrived from a "reset password" email. */
export function NewPasswordPanel() {
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-4"
      data-testid="new-password"
      onSubmit={(e) => {
        e.preventDefault();
        if (password !== again) return setError("The two passwords don't match.");
        setBusy(true);
        setError(null);
        updatePassword(password)
          .catch((err: unknown) => setError(errorText(err)))
          .finally(() => setBusy(false));
      }}
    >
      <h2 className="text-2xl font-semibold">Choose a new password</h2>
      <Field label="New password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} hint={`At least ${MIN_PASSWORD} characters.`} />
      <Field label="Type it again" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
      {error && <FormMessage tone="bad">{error}</FormMessage>}
      <PrimaryButton type="submit" disabled={busy}>
        Save new password
      </PrimaryButton>
    </form>
  );
}
