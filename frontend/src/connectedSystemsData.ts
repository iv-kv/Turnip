// Systems the user's company connects Turnip to. Example data for the prototype: there
// are no real Dalux, Tripletex or BIM connections yet, like the example company on the
// profile. One system in each state, so the profile shows all three.

export type ConnectionStatus = 'connected' | 'not_connected' | 'error'

export type ConnectedSystem = {
  name: string
  /** What Turnip uses it for. */
  purpose: string
  status: ConnectionStatus
  /** For a connection error: how long ago the last check failed. */
  checkedMinutesAgo?: number
}

export const exampleConnectedSystems: ConnectedSystem[] = [
  { name: 'Dalux', purpose: 'Drawings and BIM models', status: 'connected' },
  {
    name: 'Tripletex',
    purpose: 'Hours and invoicing',
    status: 'error',
    checkedMinutesAgo: 12,
  },
  { name: 'BIM viewer', purpose: 'IFC model checks', status: 'not_connected' },
]

/** Label, icon and chip colour for each status: never colour alone. */
export const connectionStatusInfo: Record<
  ConnectionStatus,
  { label: string; icon: string; tone: string }
> = {
  connected: { label: 'Connected', icon: '✓', tone: 'handled' },
  not_connected: { label: 'Not connected', icon: '○', tone: 'off' },
  error: { label: 'Connection error', icon: '!', tone: 'error' },
}
