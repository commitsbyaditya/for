import { useState } from 'react';

interface Props {
  disabled: boolean;
  onUpload: (doc: File | null, tx: File | null) => void;
  onDemo: (key: 'clean' | 'contradiction' | 'inflated') => void;
}

export default function UploadPanel({ disabled, onUpload, onDemo }: Props) {
  const [doc, setDoc] = useState<File | null>(null);
  const [tx, setTx] = useState<File | null>(null);

  return (
    <div className="rounded-xl border border-edge bg-panel/60 p-4">
      <h2 className="font-semibold mb-3">Case file</h2>

      <label className="block text-xs text-slate-400 mb-1">Property / legal document (image or PDF)</label>
      <input
        type="file"
        accept="image/*,application/pdf"
        disabled={disabled}
        onChange={(e) => setDoc(e.target.files?.[0] ?? null)}
        className="block w-full text-sm text-slate-300 mb-3 file:mr-3 file:rounded-md file:border-0 file:bg-edge file:px-3 file:py-1.5 file:text-slate-200"
      />

      <label className="block text-xs text-slate-400 mb-1">Bank transaction statement (CSV)</label>
      <input
        type="file"
        accept=".csv,text/csv"
        disabled={disabled}
        onChange={(e) => setTx(e.target.files?.[0] ?? null)}
        className="block w-full text-sm text-slate-300 mb-4 file:mr-3 file:rounded-md file:border-0 file:bg-edge file:px-3 file:py-1.5 file:text-slate-200"
      />

      <button
        disabled={disabled || (!doc && !tx)}
        onClick={() => onUpload(doc, tx)}
        className="w-full rounded-lg bg-brand py-2 font-semibold text-white disabled:opacity-40 hover:bg-blue-500 transition"
      >
        {disabled ? 'Analyzing…' : 'Run Forensic Analysis'}
      </button>

      <div className="mt-4 border-t border-edge pt-3">
        <p className="text-xs text-slate-400 mb-2">Or run a seeded demo case:</p>
        <div className="grid grid-cols-3 gap-2">
          <DemoBtn label="Clean" sub="genuine" disabled={disabled} onClick={() => onDemo('clean')} />
          <DemoBtn label="Contradiction" sub="owner / GIS" disabled={disabled} onClick={() => onDemo('contradiction')} />
          <DemoBtn label="Inflated" sub="value / income" disabled={disabled} onClick={() => onDemo('inflated')} />
        </div>
      </div>
    </div>
  );
}

function DemoBtn({ label, sub, disabled, onClick }: { label: string; sub: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className="rounded-lg border border-edge bg-ink/60 px-2 py-2 text-center hover:border-brand disabled:opacity-40 transition"
    >
      <div className="text-xs font-semibold text-slate-200">{label}</div>
      <div className="text-[10px] text-slate-500">{sub}</div>
    </button>
  );
}
