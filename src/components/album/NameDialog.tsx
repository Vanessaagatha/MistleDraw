import { useState } from "react";
import { MAX_NAME } from "../../lib/album/albumStore";
import { Dialog } from "../studio/Dialog";
import { PrimaryButton } from "../ui/Buttons";

interface Props {
  open: boolean;
  title: string;
  action: string;
  initial: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}

/** Asks for an album name (create or rename). Shows the store's validation message on failure. */
export function NameDialog(props: Props) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title={props.title} testId="name-dialog">
      {/* The dialog mounts its content only while open, so the form starts fresh each time. */}
      <NameForm {...props} />
    </Dialog>
  );
}

function NameForm({ action, initial, onSubmit }: Props) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="mt-4 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="text-sm font-medium text-ink/75">
        Album name
        <input
          autoFocus
          value={name}
          maxLength={MAX_NAME}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Family Christmas 2026"
          className="focus-ring mt-1 block w-full rounded-2xl border-2 border-ink/60 bg-paper-light px-4 py-2.5 text-base text-ink"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-berry">
          {error}
        </p>
      )}
      <PrimaryButton type="submit" disabled={busy}>
        {action}
      </PrimaryButton>
    </form>
  );
}
