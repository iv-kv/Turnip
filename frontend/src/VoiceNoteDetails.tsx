import VoiceNoteTranscript from './VoiceNoteTranscript'

type VoiceNoteDetailsProps = {
  description: string
  onDescriptionChange: (value: string) => void
}

export default function VoiceNoteDetails({
  description,
  onDescriptionChange,
}: VoiceNoteDetailsProps) {
  return (
    <>
      <h2>Voice note details</h2>
      <VoiceNoteTranscript
        value={description}
        onChange={onDescriptionChange}
      />
    </>
  )
}