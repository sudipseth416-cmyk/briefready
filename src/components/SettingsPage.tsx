import { useState } from 'react'
import type { FormEvent } from 'react'
import { updatePassword } from '../api'
import type { ApiUser } from '../api'
import { getSupabase } from '../supabase'

export default function SettingsPage({ user, isDemo, onSaved, onToast }: { user: ApiUser; isDemo: boolean; onSaved: (name: string) => void; onToast: (message: string) => void }) {
  const [name, setName] = useState(user.name)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const saveName = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return onToast('Name cannot be empty')
    setBusy(true)
    try {
      if (!isDemo) {
        const { error } = await getSupabase().auth.updateUser({ data: { name: name.trim() } })
        if (error) throw error
      }
      onSaved(name.trim())
      onToast(isDemo ? 'Name changed for this demo only' : 'Name saved')
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Unable to save name')
    } finally { setBusy(false) }
  }

  const savePassword = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await updatePassword(password)
      setPassword('')
      onToast('Password updated')
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Unable to update password')
    } finally { setBusy(false) }
  }

  return (
    <div className="content-column narrow-column">
      <section className="page-heading">
        <div>
          <div className="section-kicker">Account / Settings</div>
          <h1>Settings</h1>
          <p className="lede">Manage your profile and password.</p>
        </div>
      </section>

      <section className="panel form-panel">
        <h3>Profile</h3>
        <form className="auth-form" onSubmit={saveName}>
          <label className="field-label">Your name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field-label">Email<input value={user.email} readOnly /></label>
          <button className="primary-button" disabled={busy}>Save name</button>
        </form>
      </section>

      <section className="panel form-panel" style={{ marginTop: 20 }}>
        <h3>Password</h3>
        {isDemo ? <p>Sign in with a real account to change your password.</p> : (
          <form className="auth-form" onSubmit={savePassword}>
            <label className="field-label">New password<input type="password" minLength={8} autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <button className="primary-button" disabled={busy}>Update password</button>
          </form>
        )}
      </section>
    </div>
  )
}
