export function RawJsonPanel({ data }: { data: unknown }) {
  return (
    <details className="mt-8 rounded-xl border border-slate-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">
        Raw API JSON
      </summary>
      <pre className="max-h-[28rem] overflow-auto border-t border-slate-100 p-4 text-xs leading-5 text-slate-600">
        {JSON.stringify(data ?? null, null, 2)}
      </pre>
    </details>
  );
}
