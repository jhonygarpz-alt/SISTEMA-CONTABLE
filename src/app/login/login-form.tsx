"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";

export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "No fue posible iniciar sesión");
      setBusy(false);
      return;
    }
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Correo electrónico</label>
        <input id="email" className="input py-2.5" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="usuario@empresa.mx" />
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <div className="relative">
          <input id="password" className="input py-2.5 pr-10" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-petroleo" aria-label="Mostrar contraseña">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <button className="btn btn-primary w-full py-2.5 text-[15px]" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" size={18} /> : <LogIn size={18} />} Ingresar
      </button>
    </form>
  );
}
