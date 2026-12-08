import { useEffect, useRef, useState, type PointerEvent } from 'react'

type ImageAnnotatorProps = {
  /** The image to draw on. */
  file: File
  /** Called with a new image file that has the markings burned in. */
  onSave: (file: File) => void
  /** Leaves the editor without changing the image. */
  onCancel: () => void
}

type Point = { x: number; y: number }

/** One continuous line, in canvas pixels. */
type Stroke = { colour: string; size: number; points: Point[] }

const colours = [
  { value: '#e0262b', label: 'Red' },
  { value: '#f5c400', label: 'Yellow' },
  { value: '#1f6fe5', label: 'Blue' },
]

// Pen sizes in screen pixels; converted to image pixels when a line starts,
// so a line looks equally thick whatever the image's resolution.
const sizes = [
  { value: 4, label: 'Thin' },
  { value: 10, label: 'Thick' },
]

// Very large photos are scaled down so drawing stays smooth and the file stays small.
const maxSide = 2000

/**
 * Free drawing on an image, to highlight where the deviation is.
 * Lines are kept as a list, so the last one can be undone, and are only burned
 * into a new image file when the user saves.
 */
export default function ImageAnnotator({ file, onSave, onCancel }: ImageAnnotatorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const currentStroke = useRef<Stroke | null>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [colour, setColour] = useState(colours[0].value)
  const [size, setSize] = useState(sizes[0].value)
  const [isReady, setIsReady] = useState(false)
  const [loadError, setLoadError] = useState(false)

  // Load the image and size the canvas to it.
  useEffect(() => {
    const url = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      const canvas = canvasRef.current
      if (!canvas) return
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.round(image.naturalWidth * scale)
      canvas.height = Math.round(image.naturalHeight * scale)
      imageRef.current = image
      setIsReady(true)
    }
    // Chrome and Firefox can't show HEIC images, so they can't be drawn on there.
    image.onerror = () => setLoadError(true)
    image.src = url

    return () => URL.revokeObjectURL(url)
  }, [file])

  // Draw the image and every saved line again (after undo, clear or a new line).
  useEffect(() => {
    if (!isReady) return
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    const image = imageRef.current
    if (!canvas || !context || !image) return

    context.fillStyle = '#fff' // transparent PNGs would turn black in the saved JPEG
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    strokes.forEach((stroke) => drawStroke(context, stroke))
  }, [isReady, strokes])

  /** Pointer position in canvas pixels (the canvas is shown smaller than it is). */
  function toCanvasPoint(event: PointerEvent<HTMLCanvasElement>): Point {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) * canvas.width) / rect.width,
      y: ((event.clientY - rect.top) * canvas.height) / rect.height,
    }
  }

  function startLine(event: PointerEvent<HTMLCanvasElement>) {
    if (!isReady) return
    const canvas = event.currentTarget
    canvas.setPointerCapture(event.pointerId) // keep drawing if the pointer leaves the canvas
    const scale = canvas.width / canvas.getBoundingClientRect().width
    const stroke = { colour, size: size * scale, points: [toCanvasPoint(event)] }
    currentStroke.current = stroke
    const context = canvas.getContext('2d')
    if (context) drawStroke(context, stroke) // a dot, for a single click
  }

  function continueLine(event: PointerEvent<HTMLCanvasElement>) {
    const stroke = currentStroke.current
    const context = event.currentTarget.getContext('2d')
    if (!stroke || !context) return

    const previous = stroke.points[stroke.points.length - 1]
    const point = toCanvasPoint(event)
    stroke.points.push(point)
    // Only draw the new piece; the whole picture is redrawn when the line ends.
    drawStroke(context, { ...stroke, points: [previous, point] })
  }

  function endLine() {
    const stroke = currentStroke.current
    if (!stroke) return
    currentStroke.current = null
    setStrokes((list) => [...list, stroke])
  }

  function save() {
    canvasRef.current?.toBlob(
      (blob) => {
        if (!blob) return
        const name = file.name.replace(/\.[^.]+$/, '') + '-marked.jpg'
        onSave(new File([blob], name, { type: 'image/jpeg' }))
      },
      'image/jpeg',
      0.9,
    )
  }

  return (
    <div className="annotator">
      <div className="annotator-toolbar" role="toolbar" aria-label="Drawing tools">
        <div className="annotator-tools">
          {colours.map((item) => (
            <button
              key={item.value}
              type="button"
              className="annotator-colour"
              style={{ background: item.value }}
              aria-label={item.label}
              aria-pressed={colour === item.value}
              onClick={() => setColour(item.value)}
            />
          ))}
        </div>

        <div className="annotator-tools">
          {sizes.map((item) => (
            <button
              key={item.value}
              type="button"
              className="annotator-tool"
              aria-pressed={size === item.value}
              onClick={() => setSize(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="annotator-tools">
          <button
            type="button"
            className="annotator-tool"
            disabled={strokes.length === 0}
            onClick={() => setStrokes((list) => list.slice(0, -1))}
          >
            Undo
          </button>
          <button
            type="button"
            className="annotator-tool"
            disabled={strokes.length === 0}
            onClick={() => setStrokes([])}
          >
            Clear
          </button>
        </div>
      </div>

      {loadError ? (
        <p className="image-flow-error" role="alert">
          This image can't be marked up in this browser (HEIC images only open in Safari).
          Save it as JPEG or PNG and add it again.
        </p>
      ) : (
        <canvas
          ref={canvasRef}
          className="annotator-canvas"
          aria-label="Image to draw on. Draw with the mouse, a pen or a finger."
          onPointerDown={startLine}
          onPointerMove={continueLine}
          onPointerUp={endLine}
          onPointerCancel={endLine}
        />
      )}

      <div className="annotator-actions">
        <button
          className="primary-button"
          type="button"
          disabled={!isReady || strokes.length === 0}
          onClick={save}
        >
          Save markings
        </button>
        <button className="text-button" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}

function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke) {
  const [first, ...rest] = stroke.points
  context.strokeStyle = stroke.colour
  context.lineWidth = stroke.size
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(first.x, first.y)
  // A single point still needs a line to show up as a round dot.
  if (rest.length === 0) context.lineTo(first.x, first.y)
  rest.forEach((point) => context.lineTo(point.x, point.y))
  context.stroke()
}
