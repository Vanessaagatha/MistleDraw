import { useAuth } from "../../hooks/useAuth";
import { Snowfall } from "../effects/Snowfall";
import { MainNav, type NavTarget } from "../ui/MainNav";
import { FormMessage } from "./fields";
import { NewPasswordPanel, ProfilePanel } from "./ProfilePanel";
import { SignInPanel } from "./SignInPanel";

/** #/account: sign in / create an account, or your profile. Guests never have to come here. */
export function AccountPage({ onGo }: { onGo: (to: NavTarget) => void }) {
  const auth = useAuth();
  const signedIn = auth.status === "signed-in";

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-paper pb-28 lg:pb-12">
      <div className="pointer-events-none fixed inset-0">
        <Snowfall density={0.25} tone="light" />
      </div>
      <MainNav current="account" onGo={onGo} />

      <main className="relative z-10 mx-auto max-w-md px-4 pt-8 sm:pt-12">
        <p className="hand text-2xl font-semibold text-berry">{signedIn ? "your account" : "come on in"}</p>
        <h1 className="mt-1 text-3xl font-semibold text-ink sm:text-4xl">{signedIn ? "Profile" : "Sign in"}</h1>
        {!signedIn && auth.status !== "disabled" && (
          <p className="mt-2 text-ink/70">An account will let you back up your albums and open them on any device. MistleDraw works fine without one.</p>
        )}

        {auth.notice && (
          <div className="mt-5" data-testid="auth-notice">
            <FormMessage tone={auth.notice.tone}>
              {auth.notice.text}{" "}
              <button onClick={auth.clearNotice} className="ml-1 text-xs font-semibold underline underline-offset-2">
                OK
              </button>
            </FormMessage>
          </div>
        )}

        <section className="paper mt-6 rounded-[28px] p-6 sm:p-7">
          {auth.status === "disabled" ? (
            <p className="text-ink/75">Accounts aren't switched on for this copy of MistleDraw. Everything else works without one.</p>
          ) : auth.status === "loading" ? (
            <p className="text-ink/70">Checking your account…</p>
          ) : auth.recovery && signedIn ? (
            <NewPasswordPanel />
          ) : signedIn ? (
            <ProfilePanel />
          ) : (
            <SignInPanel onGuest={() => onGo("home")} />
          )}
        </section>
      </main>
    </div>
  );
}
