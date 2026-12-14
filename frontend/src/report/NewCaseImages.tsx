import { useEffect, useRef } from 'react'
import ImageAnnotator from '../ImageAnnotator'
import '../ImageFlow.css'

/** One added image. `original` keeps the unmarked version so markings can be removed. */
export type PickedImage = { id: number; file: File; original: File | null }

type NewCaseImagesProps = {
  images: PickedImage[]
  maxImages: number
  /** The image whose markings editor is open, if any. */
  markingId: number | null
  isAnalysing: boolean
  onAddMore: () => void
  onStartMarking: (id: number) => void
  onSaveMarking: (id: number, marked: File) => void
  onCancelMarking: () => void
  onRemoveMarkings: (id: number) => void
  onRemove: (id: number) => void
}

/** The images on "New case": thumbnails with markings, or the markings editor. */
export default function NewCaseImages({
  images,
  maxImages,
  markingId,
  isAnalysing,
  onAddMore,
  onStartMarking,
  onSaveMarking,
  onCancelMarking,
  onRemoveMarkings,
  onRemove,
}: NewCaseImagesProps) {
  const marking = images.find((item) => item.id === markingId)

  if (marking) {
    return (
      <ImageAnnotator
        file={marking.file}
        onSave={(marked) => onSaveMarking(marking.id, marked)}
        onCancel={onCancelMarking}
      />
    )
  }

  return (
    <>
      <ul className="image-flow-gallery">
        {images.map((item, index) => (
          <li className="image-flow-gallery-item" key={item.id}>
            <ImagePreview file={item.file} label={`Image ${index + 1}`} />
            {index === 0 && images.length > 1 && (
              <span className="image-flow-suggested image-flow-first">Used for suggestions</span>
            )}
            <div className="image-flow-image-actions">
              <button
                className="text-button"
                type="button"
                disabled={isAnalysing}
                onClick={() => onStartMarking(item.id)}
              >
                {item.original ? 'Add more markings' : 'Add markings'}
              </button>
              {item.original && (
                <button className="text-button" type="button" onClick={() => onRemoveMarkings(item.id)}>
                  Remove markings
                </button>
              )}
              <button className="text-button" type="button" onClick={() => onRemove(item.id)}>
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>

      {images.length < maxImages && (
        <button className="text-button image-flow-add-more" type="button" onClick={onAddMore}>
          + Add another image
        </button>
      )}
    </>
  )
}

/** Shows a picked file without uploading it, and frees the memory when it changes. */
export function ImagePreview({ file, label }: { file: File; label?: string }) {
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (imageRef.current) imageRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  return <img ref={imageRef} alt={`${label ?? 'Selected image'}: ${file.name}`} />
}
