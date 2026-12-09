import { useEffect } from 'react'
import { useProjects } from './data'

type ProjectPickerProps = {
  id: string
  value: number | null
  onChange: (projectId: number) => void
}

/**
 * The project the deviation belongs to.
 * TEMPORARY: when nothing is chosen yet, a random project is picked. Later, opening
 * Turnip as a plug-in from another program (Dalux, BIM) will give the project.
 */
export default function ProjectPicker({ id, value, onChange }: ProjectPickerProps) {
  const projects = useProjects()

  useEffect(() => {
    if (value === null && Array.isArray(projects) && projects.length > 0) {
      onChange(projects[Math.floor(Math.random() * projects.length)].id)
    }
  }, [value, projects, onChange])

  return (
    <div className="login-field">
      <label htmlFor={id}>Project</label>
      <select
        id={id}
        required
        disabled={!Array.isArray(projects)}
        value={value ?? ''}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {!Array.isArray(projects) || value === null ? (
          <option value="" disabled>
            {projects === 'error' ? 'Could not load projects' : 'Loading projects…'}
          </option>
        ) : null}
        {Array.isArray(projects) &&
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
