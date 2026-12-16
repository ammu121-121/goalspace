const MAX_IMAGE_DIMENSION = 960
const JPEG_QUALITY = 0.82

export function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'))
      return
    }

    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the selected image.'))
    reader.onload = () => {
      const rawResult = reader.result
      if (typeof rawResult !== 'string') {
        reject(new Error('Could not read the selected image.'))
        return
      }

      const img = new Image()
      img.onerror = () => resolve(rawResult)
      img.onload = () => {
        const { width, height } = img
        const scale = Math.min(
          1,
          MAX_IMAGE_DIMENSION / Math.max(width, height, 1),
        )
        const targetWidth = Math.max(1, Math.round(width * scale))
        const targetHeight = Math.max(1, Math.round(height * scale))

        const canvas = document.createElement('canvas')
        canvas.width = targetWidth
        canvas.height = targetHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(rawResult)
          return
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight)
        const outputType =
          file.type === 'image/png' && scale === 1 && rawResult.length < 250_000
            ? 'image/png'
            : 'image/jpeg'
        try {
          const compressed = canvas.toDataURL(outputType, JPEG_QUALITY)
          resolve(compressed.length < rawResult.length ? compressed : rawResult)
        } catch {
          resolve(rawResult)
        }
      }
      img.src = rawResult
    }
    reader.readAsDataURL(file)
  })
}
