import type { PropLanguageCode, PropSectionKey, PropSiteConfigDocument, PropSiteLocalizedPayload } from '@/pages/admin/propConfig/model'
import { wave3Get, wave3Mutate } from '@/services/api/security/http'

export interface SavePropSectionPayload<K extends PropSectionKey = PropSectionKey> {
  language: PropLanguageCode
  section: K
  data: PropSiteLocalizedPayload[K]
}

export interface TranslatePropSectionPayload {
  sourceLanguage: PropLanguageCode
  targetLanguages: PropLanguageCode[]
  section: PropSectionKey
  fields: Record<string, unknown>
}

export interface TranslatePropSectionResult {
  translated: Partial<Record<PropLanguageCode, Record<string, unknown>>>
}

export async function getPropSiteConfig() {
  return wave3Get<PropSiteConfigDocument>('/api/blade-resource/prop-site-config/detail')
}

export async function savePropSiteSection<K extends PropSectionKey>(payload: SavePropSectionPayload<K>) {
  return wave3Mutate<PropSiteConfigDocument>('/api/blade-resource/prop-site-config/section/save', 'POST', payload)
}

export async function publishPropSiteConfig() {
  return wave3Mutate<{ publishedAt: string; version: string }>('/api/blade-resource/prop-site-config/publish', 'POST', {})
}

export async function previewPropSiteConfig(language: PropLanguageCode) {
  return wave3Get<PropSiteLocalizedPayload>('/api/blade-resource/prop-site-config/preview', { language })
}

export async function machineTranslatePropSection(payload: TranslatePropSectionPayload) {
  return wave3Mutate<TranslatePropSectionResult>('/api/blade-resource/prop-site-config/translate', 'POST', payload)
}
