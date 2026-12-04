import { Check, Copy, Link2, Send, Share2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { AlbumSummary } from "../../hooks/useAlbums";
import { createShare, isLive, listShares, revokeShare, SHARE_DAYS, type Share, type ShareDays } from "../../lib/cloud/shares";
import { Dialog } from "../studio/Dialog";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";
import { Envelope } from "./Envelope";

const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Share an account album: pick how long, get a link in a doodle envelope, see and turn off links. */
export function ShareDialog({ open, album, onClose }: { open: boolean; album: AlbumSummary; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={`Share “${album.name}”`} testId="share-dialog">
      <ShareBody album={album} />
    </Dialog>
  );
}

function ShareBody({ album }: { album: AlbumSummary }) {
  const [days, setDays] = useState<ShareDays>(7);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [shares, setShares] = useState<Share[] | null>(null);

  const refresh = useCallback(() => {
    listShares(album.id).then(setShares, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [album.id]);
  useEffect(refresh, [refresh]);

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await createShare(album.id, days);
      setLink(r.link);
      setCopied(false);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  const message = `I made you a little Christmas album on MistleDraw ✉ “${album.name}”`;
  const live = (shares ?? []).filter((s) => isLive(s));

  return (
    <div className="mt-3 flex flex-col gap-4">
      <Envelope open={!link} label={link ? "Your album, sealed in an envelope and ready to send" : "An envelope with your album inside"} width={230} className="mt-24">
        {album.coverThumb ? (
          <img src={album.coverThumb} alt="" className="mx-auto h-full w-auto border-2 border-ink object-contain" />
        ) : (
          <span className="hand grid h-full place-items-center text-center text-lg text-ink/60">{album.name}</span>
        )}
      </Envelope>

      {link ? (
        <div className="flex flex-col gap-2" data-testid="share-ready">
          <p className="hand text-center text-2xl font-semibold text-berry">sealed and ready to send ✦</p>
          <label className="text-sm font-medium text-ink/75">
            Your link
            <input readOnly value={link} onFocus={(e) => e.target.select()} className="focus-ring mt-1 block w-full rounded-full border-2 border-ink/60 bg-paper-light px-3 py-2 text-sm" data-testid="share-link" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <SecondaryButton onClick={copy} className="!px-3 !py-2 text-sm">
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy link"}
            </SecondaryButton>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}`}
              target="_blank"
              rel="noreferrer"
              className="focus-ring flex items-center justify-center gap-2 rounded-full bg-[var(--color-whatsapp)] px-3 py-2 text-sm font-semibold text-white hover:brightness-95"
            >
              <Send className="size-4" /> WhatsApp
            </a>
          </div>
          {typeof navigator.share === "function" && (
            <SecondaryButton onClick={() => void navigator.share({ title: album.name, text: message, url: link }).catch(() => {})} className="!py-2 text-sm">
              <Share2 className="size-4" /> More ways to send
            </SecondaryButton>
          )}
          <p className="text-xs text-ink/60">
            Copy it now: for your privacy the link isn't stored anywhere, so it can't be shown again. You can always make a new one.
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-ink/75">
            Anyone with the link can see this album's photos, without an account. They can't change anything or see your other albums. Turn the link off any
            time.
          </p>
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mb-1 text-sm font-medium text-ink/75">The link works for</legend>
            {SHARE_DAYS.map((d) => (
              <label key={d} className={`focus-within:ring-2 focus-within:ring-berry cursor-pointer rounded-full border-2 px-3 py-1 text-sm font-semibold ${days === d ? "border-ink bg-ink text-paper-light" : "border-ink/40 text-ink/75"}`}>
                <input type="radio" name="share-days" className="sr-only" checked={days === d} onChange={() => setDays(d)} />
                {d === 1 ? "1 day" : `${d} days`}
              </label>
            ))}
          </fieldset>
          <PrimaryButton onClick={make} disabled={busy}>
            <Link2 className="size-5" /> {busy ? "Making a link…" : "Make a link"}
          </PrimaryButton>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-berry">
          {error}
        </p>
      )}

      {shares && shares.length > 0 && (
        <section aria-label="Links for this album" className="border-t-2 border-dashed border-ink/20 pt-3">
          <h3 className="text-sm font-semibold text-ink">
            Links for this album <span className="font-normal text-ink/60">({live.length} working)</span>
          </h3>
          <ul className="mt-2 flex flex-col gap-1.5" data-testid="share-list">
            {shares.map((s) => {
              const on = isLive(s);
              return (
                <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className={on ? "text-ink" : "text-ink/45"}>
                    Made {day(s.createdAt)} · {s.revokedAt ? "turned off" : on ? `works until ${day(s.expiresAt)}` : "expired"}
                  </span>
                  {on && (
                    <button
                      onClick={() =>
                        revokeShare(s.id).then(refresh, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
                      }
                      className="focus-ring shrink-0 rounded-full px-2 font-semibold text-berry hover:underline"
                    >
                      Turn off
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
