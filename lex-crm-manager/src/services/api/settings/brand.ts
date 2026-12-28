import type { BrandSettingsConfig } from '@/pages/admin/settings/brand/model'
import { wave3Get, wave3Mutate } from '@/services/api/security/http'

export async function getBrandSettings() {
  return wave3Get<BrandSettingsConfig>('/api/blade-system/brand/config')
}

export async function saveBrandSettings(payload: BrandSettingsConfig) {
  return wave3Mutate<BrandSettingsConfig>('/api/blade-system/brand/save', 'POST', payload)
}

/**
 * Optional integration with existing `im-manager` `/desk/brand` AI toggle endpoint.
 */
export async function getImDeskBrandStatus(brand: string) {
  return wave3Get<boolean>('/api/im-manager/desk/brand', { brand })
}

export async function saveImDeskBrandStatus(brand: string, enabled: boolean) {
  return wave3Mutate<boolean>('/api/im-manager/desk/brand', 'POST', { brand, enabled })
}
