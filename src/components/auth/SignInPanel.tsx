import { ArrowLeft, MailCheck } from "lucide-react";
import { useState } from "react";
import { MIN_PASSWORD, useAuth } from "../../hooks/useAuth";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";
import { errorCode, errorText } from "../../lib/auth/errors";
import { Field, FormMessage, GoogleG } from "./fields";

type Mode = "sign-in" | "sign-up" | "forgot" | "check-email" | "reset-sent";

/** Signed out: Google first, then email (sign in, create an account, forgot password). */
export function SignInPanel({ onGuest }: { onGuest: () => void }) {
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; code: string | null } | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const go = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
  };

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await work();
    } catch (err) {
      setError({ text: errorText(err), code: errorCode(err) });
    } finally {
      setBusy(false);
    }
  };

  const resend = () =>
    attempt(async () => {
      await auth.resendConfirmation(email);
      setInfo("We sent the confirmation link again.");
    });

  if (mode === "check-email" || mode === "reset-sent") {
    return (
      <div className="text-center" data-testid="check-email">
        <MailCheck className="mx-auto size-12 text-berry" strokeWidth={1.6} />
        <h2 className="mt-3 text-2xl font-semibold">Check your inbox</h2>
        <p className="mt-2 text-ink/75">
          {mode === "check-email" ? (
            <>
              We sent a link to <b className="font-semibold text-ink">{email.trim()}</b>. Open it to confirm your email, then you're in. If that email already has an
              account, sign in instead.
            </>
          ) : (
            <>
              If there's an account for <b className="font-semibold text-ink">{email.trim()}</b>, a link to choose a new password is on its way.
            </>
          )}
        </p>
        <p className="mt-2 text-sm text-ink/55">No email after a few minutes? Check spam.</p>
        <div className="mt-5 flex flex-col gap-2">
          {mode === "check-email" && (
            <SecondaryButton onClick={resend} disabled={busy}>
              Send the link again
            </SecondaryButton>
          )}
          <button onClick={() => go("sign-in")} className="focus-ring rounded-full py-1.5 text-sm font-semibold text-berry hover:underline">
            Back to sign in
          </button>
        </div>
        {info && <div className="mt-3"><FormMessage tone="good">{info}</FormMessage></div>}
        {error && <div className="mt-3"><FormMessage tone="bad">{error.text}</FormMessage></div>}
      </div>
    );
  }

  if (mode === "forgot") {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void attempt(async () => {
            await auth.sendPasswordReset(email);
            go("reset-sent");
          });
        }}
      >
        <button type="button" onClick={() => go("sign-in")} className="focus-ring -ml-1 flex w-fit items-center gap-1 rounded-full px-1 text-sm font-semibold text-ink/70 hover:text-berry">
          <ArrowLeft className="size-4" /> Back
        </button>
        <h2 className="text-2xl font-semibold">Forgot your password?</h2>
        <p className="-mt-2 text-ink/70">We'll email you a link to choose a new one.</p>
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        {error && <FormMessage tone="bad">{error.text}</FormMessage>}
        <PrimaryButton type="submit" disabled={busy}>
          Send reset link
        </PrimaryButton>
      </form>
    );
  }

  const signUp = mode === "sign-up";
  return (
    <div className="flex flex-col gap-5">
      <SecondaryButton onClick={() => attempt(auth.signInWithGoogle)} disabled={busy} className="w-full !py-3 text-base" data-testid="google-sign-in">
        <GoogleG /> Continue with Google
      </SecondaryButton>

      <div className="flex items-center gap-3 text-sm text-ink/50" aria-hidden>
        <span className="h-px flex-1 bg-ink/20" /> or with email <span className="h-px flex-1 bg-ink/20" />
      </div>

      <div role="tablist" aria-label="Email sign-in" className="paper-soft grid grid-cols-2 rounded-full p-1">
        {(
          [
            ["sign-in", "Sign in"],
            ["sign-up", "Create account"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => go(m)}
            className={`focus-ring rounded-full py-1.5 text-sm font-semibold transition ${mode === m ? "bg-ink text-paper-light" : "text-ink/70 hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void attempt(async () => {
            if (signUp) {
              const result = await auth.signUp(email, password);
              if (result === "confirm") go("check-email");
            } else await auth.signInWithEmail(email, password);
          });
        }}
      >
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label="Password"
          type="password"
          autoComplete={signUp ? "new-password" : "current-password"}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={signUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
        />
        {error && (
          <FormMessage tone="bad">
            {error.text}
            {error.code === "email_not_confirmed" && (
              <button type="button" onClick={resend} className="ml-1 font-semibold underline underline-offset-2">
                Send the link again
              </button>
            )}
          </FormMessage>
        )}
        {info && <FormMessage tone="good">{info}</FormMessage>}
        <PrimaryButton type="submit" disabled={busy}>
          {signUp ? "Create account" : "Sign in"}
        </PrimaryButton>
        {!signUp && (
          <button type="button" onClick={() => go("forgot")} className="focus-ring -mt-1 w-fit self-center rounded-full px-2 text-sm font-semibold text-berry hover:underline">
            Forgot password?
          </button>
        )}
      </form>

      <button onClick={onGuest} className="focus-ring hand self-center rounded-full px-2 text-xl font-semibold text-ink/65 underline decoration-wavy decoration-berry/50 underline-offset-4 hover:text-berry">
        or keep going as a guest
      </button>
    </div>
  );
}
