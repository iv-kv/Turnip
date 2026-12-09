import { useEffect, useState } from 'react'
import { getPeople, getProjects, type Person, type Project } from '../api'

/** Loads once and shares the result; a failed load is tried again next time. */
function loadOnce<T>(load: () => Promise<T>) {
  let pending: Promise<T> | null = null
  return () => {
    pending ??= load().catch((error) => {
      pending = null
      throw error
    })
    return pending
  }
}

const loadPeople = loadOnce(getPeople)
const loadProjects = loadOnce(getProjects)

/** null while loading, 'error' if it failed. */
export type Loaded<T> = T | null | 'error'

function useLoaded<T>(load: () => Promise<T>): Loaded<T> {
  const [data, setData] = useState<Loaded<T>>(null)

  useEffect(() => {
    let ignore = false
    load()
      .then((result) => !ignore && setData(result))
      .catch(() => !ignore && setData('error'))
    return () => {
      ignore = true
    }
  }, [load])

  return data
}

/** Colleagues for the case officer and action owner dropdowns. */
export function usePeople() {
  return useLoaded<Person[]>(loadPeople)
}

export function useProjects() {
  return useLoaded<Project[]>(loadProjects)
}
