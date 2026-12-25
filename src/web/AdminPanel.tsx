import { type FormEvent, useState } from 'react'
import { type Monitor, adminRequest } from './api.ts'

type Props = { monitors: Monitor[]; onChange: () => Promise<void> }

export function AdminPanel({ monitors, onChange }: Props) {
  // Kept in memory only, so closing or reloading the tab forgets the token.
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')

  async function run(method: string, path: string, done: string, body?: object): Promise<boolean> {
    try {
      await adminRequest(token, method, path, body)
      setMessage(done)
      await onChange()
      return true
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Request failed')
      return false
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = String(data.get('name'))
    const added = await run('POST', '/api/monitors', `Added ${name}`, { name, url: String(data.get('url')) })
    if (added) form.reset()
  }

  return (
    <details className="admin">
      <summary>Manage services</summary>
      <label>
        Admin token
        <input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
      </label>

      <form onSubmit={add}>
        <label>
          Name
          <input name="name" required maxLength={80} />
        </label>
        <label>
          URL
          <input name="url" type="url" required placeholder="https://" />
        </label>
        <button>Add service</button>
      </form>

      <p role="status">{message}</p>

      <ul>
        {monitors.map(({ id, name, paused }) => (
          <li key={id}>
            <span>{name}</span>
            <button
              aria-label={`Check ${name} now`}
              onClick={() => run('POST', `/api/monitors/${id}/check`, `Checked ${name}`)}
            >
              Check now
            </button>
            <button
              aria-label={`${paused ? 'Resume' : 'Pause'} ${name}`}
              onClick={() =>
                run('PATCH', `/api/monitors/${id}`, `${paused ? 'Resumed' : 'Paused'} ${name}`, { paused: !paused })
              }
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              aria-label={`Remove ${name}`}
              onClick={() => {
                if (confirm(`Remove ${name} and its history?`)) {
                  void run('DELETE', `/api/monitors/${id}`, `Removed ${name}`)
                }
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
