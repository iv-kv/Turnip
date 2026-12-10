// Photos the backend accepts (routers/attachments.py): the same types, size and first bytes.
export const photoTypes = ['image/jpeg', 'image/png', 'image/heic', 'image/heif']
export const photoAccept = 'image/jpeg,image/png,image/heic,image/heif,.heic,.heif'
export const maxPhotoBytes = 10 * 1024 * 1024

export const wrongTypeMessage = 'Choose a JPEG, PNG or HEIC image.'
export const tooLargeMessage = 'The image is too large (max 10 MB)'
export const notAnImageMessage = 'This file is not a real image. Choose a JPEG, PNG or HEIC photo.'

// Brands in an HEIC/HEIF file's "ftyp" header.
const heifBrands = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1', 'heif']

/**
 * What is wrong with a chosen photo, or '' when it can be uploaded. Reads the file's first
 * bytes, so a renamed file (a program called photo.jpg) is caught before the case is sent.
 * The backend checks all of this again.
 */
export async function photoProblem(file: Blob): Promise<string> {
  const type = file.type.toLowerCase()
  if (!photoTypes.includes(type)) return wrongTypeMessage
  if (file.size > maxPhotoBytes) return tooLargeMessage

  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const text = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to))
  const isReal =
    type === 'image/jpeg'
      ? head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
      : type === 'image/png'
        ? text(0, 8) === '\x89PNG\r\n\x1a\n'
        : text(4, 8) === 'ftyp' && heifBrands.includes(text(8, 12))
  return isReal ? '' : notAnImageMessage
}
