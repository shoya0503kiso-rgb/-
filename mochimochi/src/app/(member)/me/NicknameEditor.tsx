"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { updateNicknameAction } from "../actions";

/** ニックネームを変える（ホームのいちばん下）。ランキングにもこの名前が出る */
export function NicknameEditor({ current }: { current: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) {
    return (
      <div className="text-center">
        {msg?.ok && <p className="mb-1 text-xs font-bold text-emerald-600">{msg.text}</p>}
        <button
          onClick={() => {
            setName(current);
            setMsg(null);
            setOpen(true);
          }}
          className="rounded-full bg-white px-4 py-2 text-sm font-bold text-rose-600 shadow-sm ring-1 ring-rose-200"
        >
          ✏️ 名前を変更する
        </button>
      </div>
    );
  }
  return (
    <form
      className="space-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-rose-100"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const res = await updateNicknameAction(name);
        setBusy(false);
        if (!res.ok) return setMsg({ ok: false, text: res.error });
        setMsg({ ok: true, text: "名前を変更しました" });
        setOpen(false);
        router.refresh();
      }}
    >
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-slate-700">新しい名前</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={20}
          autoFocus
          className="w-full rounded-xl border border-slate-300 px-3 py-3 text-base focus:border-rose-400 focus:outline-none"
        />
      </label>
      <p className="text-xs text-slate-500">ランキングにもこの名前が出ます（20文字まで）</p>
      {msg && !msg.ok && <p className="text-sm text-red-600">{msg.text}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="flex-1 rounded-xl py-3 text-sm font-bold text-slate-500 ring-1 ring-slate-200">
          やめる
        </button>
        <button disabled={busy} className="flex-[2] rounded-xl bg-rose-500 py-3 font-bold text-white disabled:opacity-50">
          変更する
        </button>
      </div>
    </form>
  );
}
