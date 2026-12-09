import { sharedRequiredFields } from './options'

// Progress of a voice report, counted like the image flow in ImageFlow.tsx:
// filled-in required fields plus finished steps.
// Voice fields: source, title, date and time, recording (Voice note 1) and transcript
// (Voice note 2); then the required fields of the shared details and action steps.
// Optional fields (additional note, regulation, follow-up actions) don't count. Nor does
// the project, which is filled in for the user.
export const voiceOwnFields = 5
const voiceSteps = 4

/** Percentage for the progress circle, from 0 to 100. */
export function voiceProgress(filledFields: number, finishedSteps: number) {
  return Math.round(
    ((filledFields + finishedSteps) / (voiceOwnFields + sharedRequiredFields + voiceSteps)) * 100,
  )
}
