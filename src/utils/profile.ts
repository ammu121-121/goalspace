export function getProfileInitials(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'GS'
  const parts = trimmed.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}
