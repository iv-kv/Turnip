import { connectionStatusInfo, exampleConnectedSystems } from './connectedSystemsData'

/**
 * Profile card: the systems the company connects Turnip to, and whether each works.
 * Read-only: only a company admin can connect systems (not built yet).
 */
export default function ConnectedSystems() {
  return (
    <section
      className="workspace-reports home-profile-systems"
      aria-labelledby="profile-systems-title"
    >
      <h2 id="profile-systems-title">Connected systems</h2>
      <ul className="connected-systems">
        {exampleConnectedSystems.map((system) => {
          const info = connectionStatusInfo[system.status]
          return (
            <li key={system.name} className="connected-system">
              <div className="connected-system-copy">
                <strong>{system.name}</strong>
                <span>{system.purpose}</span>
                {system.status === 'error' && (
                  <span className="connected-system-error">
                    Last check failed
                    {system.checkedMinutesAgo !== undefined &&
                      ` ${system.checkedMinutesAgo} min ago`}
                    . Contact your company admin.
                  </span>
                )}
              </div>
              <span className="solution-status" data-status={info.tone}>
                <span aria-hidden="true">{info.icon}</span> {info.label}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="home-profile-note">
        Example connections for now. Your company admin manages them.
      </p>
    </section>
  )
}
