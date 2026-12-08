// Progress of a voice report, counted like the image flow in ImageFlow.tsx:
// filled-in fields plus finished steps.
// Fields: source, title, date and time, recording (Voice note 1) and transcript (Voice note 2).
// The additional note is optional, so it doesn't count.
const voiceFields = 5
const voiceSteps = 2

/** Percentage for the progress circle, from 0 to 100. */
export function voiceProgress(filledFields: number, finishedSteps: number) {
  return Math.round(((filledFields + finishedSteps) / (voiceFields + voiceSteps)) * 100)
}
