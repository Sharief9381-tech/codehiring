export interface GenericPlatformStats {
  username: string
  platformName: string
  platformUrl: string
  isCustomPlatform: true
  stats?: Record<string, unknown>
  lastSync?: string
}

/**
 * Custom platforms have no verified adapter. Never fabricate profile statistics
 * or infer metrics from a URL; return null until a real provider integration exists.
 */
export async function fetchGenericPlatformStats(
  _platformId: string,
  _username: string,
  _platformUrl?: string
): Promise<GenericPlatformStats | null> {
  return null
}
