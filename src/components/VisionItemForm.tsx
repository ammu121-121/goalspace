import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { VisionItemDraft } from '../types/vision'
import { readImageAsDataUrl } from '../utils/image'
import { ImageIcon } from './Icons'

interface VisionItemFormProps {
  initialValues?: VisionItemDraft
  formTitle: string
  submitLabel: string
  onSubmit: (draft: VisionItemDraft) => void
  onCancel: () => void
}

export function VisionItemForm({
  initialValues,
  formTitle,
  submitLabel,
  onSubmit,
  onCancel,
}: VisionItemFormProps) {
  const [imageDataUrl, setImageDataUrl] = useState(
    initialValues?.imageDataUrl ?? '',
  )
  const [caption, setCaption] = useState(initialValues?.caption ?? '')
  const [description, setDescription] = useState(
    initialValues?.description ?? '',
  )
  const [isProcessingImage, setIsProcessingImage] = useState(false)
  const [error, setError] = useState('')

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setError('')
    setIsProcessingImage(true)
    try {
      const dataUrl = await readImageAsDataUrl(file)
      setImageDataUrl(dataUrl)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to process image file.',
      )
    } finally {
      setIsProcessingImage(false)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!imageDataUrl) {
      setError('Please upload an image for your vision board.')
      return
    }
    const trimmedCaption = caption.trim()
    if (!trimmedCaption) {
      setError('Please enter a caption.')
      return
    }

    onSubmit({
      imageDataUrl,
      caption: trimmedCaption,
      description: description.trim(),
    })
  }

  return (
    <form className="vision-form-card" onSubmit={handleSubmit} noValidate>
      <h3 className="vision-form-title">{formTitle}</h3>

      <div className="vision-form-fields">
        <div className="vision-field">
          <label htmlFor="vision-image-input" className="vision-label">
            Image
          </label>
          <div className="vision-upload-area">
            {imageDataUrl ? (
              <div className="vision-preview-wrap">
                <img
                  src={imageDataUrl}
                  alt={caption || 'Vision preview'}
                  className="vision-preview-img"
                />
              </div>
            ) : (
              <div className="vision-upload-empty">
                <ImageIcon size={22} />
                <span>Choose an image from your device</span>
              </div>
            )}

            <label
              htmlFor="vision-image-input"
              className="vision-btn vision-btn-secondary vision-upload-trigger"
            >
              {isProcessingImage
                ? 'Processing...'
                : imageDataUrl
                  ? 'Change image'
                  : 'Upload image'}
            </label>
            <input
              id="vision-image-input"
              type="file"
              accept="image/*"
              className="vision-file-input"
              onChange={(e) => void handleFileChange(e)}
            />
          </div>
        </div>

        <div className="vision-field">
          <label htmlFor="vision-caption" className="vision-label">
            Caption
          </label>
          <input
            id="vision-caption"
            type="text"
            className="vision-input"
            placeholder="e.g., Calm morning workspace"
            value={caption}
            onChange={(e) => {
              setCaption(e.target.value)
              if (error) setError('')
            }}
            required
          />
        </div>

        <div className="vision-field">
          <label htmlFor="vision-description" className="vision-label">
            Description (optional)
          </label>
          <textarea
            id="vision-description"
            className="vision-input vision-textarea"
            placeholder="Why this inspires you or what it represents..."
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {error && <p className="vision-error">{error}</p>}
      </div>

      <div className="vision-form-actions">
        <button
          type="button"
          className="vision-btn vision-btn-secondary"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="vision-btn vision-btn-primary"
          disabled={isProcessingImage}
        >
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
