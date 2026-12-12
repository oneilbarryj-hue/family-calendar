import { useState } from 'react'
import { supabase } from './supabaseClient'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState(null)

  const handleLogin = async (e) => {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: {
        persistSession: remember,
      }
    })
    if (error) setError(error.message)
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'var(--bg)' }}>
      <div className="card p-8 w-full max-w-sm" style={{ boxShadow: 'var(--shadow)' }}>
        <div className="mx-auto mb-5 w-14 h-14 rounded-2xl flex items-center justify-center text-white font-extrabold text-2xl"
          style={{ background: 'linear-gradient(135deg, #7c83ff, #6366f1)', boxShadow: '0 8px 20px rgba(99,102,241,0.35)' }}>
          O
        </div>
        <h1 className="page-title text-center">ONeil Family</h1>
        <p className="text-center text-sm font-semibold mb-6" style={{ color: 'var(--muted)' }}>Sign in to your calendar</p>
        {error && (
          <p className="text-sm font-semibold mb-4 rounded-2xl px-4 py-3" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
            {error}
          </p>
        )}
        <form onSubmit={handleLogin} className="space-y-3">
          <input className="field" type="email"
            placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
          <input className="field" type="password"
            placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
          <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer" style={{ color: 'var(--muted)' }}>
            <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}
              className="checkbox" style={{ width: 22, height: 22 }} />
            Remember me
          </label>
          <button className="btn btn-primary w-full">Sign in</button>
        </form>
      </div>
    </div>
  )
}
