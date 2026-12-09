export type ReportSource =
  | 'own_observation'
  | 'letter_or_email'
  | 'colleague'
  | 'client'
  | 'audit'
  | 'other'

export const sourceOptions: { value: ReportSource; label: string }[] = [
  { value: 'own_observation', label: 'Own observation' },
  { value: 'letter_or_email', label: 'Letter or email' },
  { value: 'colleague', label: 'Colleague' },
  { value: 'client', label: 'Client' },
  { value: 'audit', label: 'Audit' },
  { value: 'other', label: 'Other' },
]
