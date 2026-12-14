import type { ReactNode } from 'react'
import { useProjects } from './data'

type ProjectPickerProps = {
  id: string
  value: number | null
  onChange: (projectId: number) => void
  /** Optional pill next to the "Project" label, e.g. "Most recent". */
  badge?: ReactNode
}

/**
 * The project the deviation belongs to, chosen on the location screen.
 * Later, opening Turnip as a plug-in from another program (Dalux, BIM) could give the project.
 */
export default function ProjectPicker({ id, value, onChange, badge }: ProjectPickerProps) {
  const projects = useProjects()
  const isLoaded = Array.isArray(projects)

  return (
    <div className="login-field">
      <label htmlFor={id}>
        Project
        {badge}
      </label>
      <select
        id={id}
        required
        disabled={!isLoaded}
        value={value ?? ''}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {(!isLoaded || value === null) && (
          <option value="" disabled>
            {projects === 'error'
              ? 'Could not load projects'
              : isLoaded
                ? 'Choose a project…'
                : 'Loading projects…'}
          </option>
        )}
        {isLoaded &&
          projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
      </select>
      {projects === 'error' && (
        <p className="image-flow-error" role="alert">
          Could not load the projects. Reload the page to try again.
        </p>
      )}
    </div>
  )
}