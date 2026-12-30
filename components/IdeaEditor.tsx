export function IdeaEditor({
  label,
  value,
  change,
  busy,
}: {
  label: string;
  value: string;
  change: (text: string) => void;
  busy: boolean;
}) {
  return (
    <label className="w-full block mt-3 text-sm font-bold">
      AI draft · edit before saving
      <textarea
        aria-label={label}
        disabled={busy}
        rows={7}
        className="mt-2 w-full rounded-xl border-2 border-black p-3 bg-white text-base font-normal"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
