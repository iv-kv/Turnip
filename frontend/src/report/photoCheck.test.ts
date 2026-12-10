// The check a photo gets in the browser before a case is sent.
import { describe, expect, it } from 'vitest'
import {
  maxPhotoBytes,
  notAnImageMessage,
  photoProblem,
  tooLargeMessage,
  wrongTypeMessage,
} from './photoCheck'

const jpeg = [0xff, 0xd8, 0xff, 0xe0]
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const heic = [0, 0, 0, 24, ...'ftypheic'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c))

function file(bytes: number[], type: string, size = bytes.length) {
  const padding = new Uint8Array(Math.max(0, size - bytes.length))
  return new File([new Uint8Array(bytes), padding], 'photo', { type })
}

describe('photoProblem', () => {
  it('accepts real JPEG, PNG and HEIC photos', async () => {
    expect(await photoProblem(file(jpeg, 'image/jpeg'))).toBe('')
    expect(await photoProblem(file(png, 'image/png'))).toBe('')
    expect(await photoProblem(file(heic, 'image/heic'))).toBe('')
  })

  it('refuses a renamed file that is not an image', async () => {
    const program = [0x4d, 0x5a, 0x90, 0x00] // a Windows .exe renamed to photo.jpg
    expect(await photoProblem(file(program, 'image/jpeg'))).toBe(notAnImageMessage)
    expect(await photoProblem(file([...'hello'].map((c) => c.charCodeAt(0)), 'image/jpeg'))).toBe(
      notAnImageMessage,
    )
    expect(await photoProblem(file(png, 'image/jpeg'))).toBe(notAnImageMessage) // a PNG called .jpg
    expect(await photoProblem(file([], 'image/jpeg'))).toBe(notAnImageMessage) // empty
  })

  it('says the image is too large over 10 MB', async () => {
    expect(await photoProblem(file(jpeg, 'image/jpeg', maxPhotoBytes))).toBe('')
    expect(await photoProblem(file(jpeg, 'image/jpeg', maxPhotoBytes + 1))).toBe(tooLargeMessage)
    expect(tooLargeMessage).toBe('The image is too large (max 10 MB)')
  })

  it('refuses other file types', async () => {
    expect(await photoProblem(file(jpeg, 'image/webp'))).toBe(wrongTypeMessage)
    expect(await photoProblem(file(jpeg, 'application/pdf'))).toBe(wrongTypeMessage)
    expect(await photoProblem(file(jpeg, ''))).toBe(wrongTypeMessage)
  })
})
