// SPDX-License-Identifier: AGPL-3.0-only
import { BrowserWindow, dialog, nativeImage } from 'electron'
import { basename } from 'node:path'
import { decodeBannerDraft, detectBannerType, readBoundedImage, storeBanner } from './storage/bannerAssets'
import type { ManagedBanner } from './storage/bannerAssets'
import type { BannerDraft, CampaignInput } from '../shared/campaign'

function dimensions(bytes: Buffer): { width: number; height: number } {
  const image = nativeImage.createFromBuffer(bytes)
  if (image.isEmpty()) throw new Error('The image could not be decoded.')
  const size = image.getSize()
  if (size.width < 1 || size.height < 1 || size.width > 8192 || size.height > 8192 || size.width * size.height > 32_000_000) throw new Error('Image must be at most 8192 pixels per side and 32 megapixels.')
  return size
}
export async function chooseBanner(window: BrowserWindow): Promise<BannerDraft | null> {
  const selection = await dialog.showOpenDialog(window, { title: 'Choose a campaign banner', properties: ['openFile'], filters: [{ name: 'Banner images', extensions: ['png', 'jpg', 'jpeg'] }] })
  if (selection.canceled || !selection.filePaths[0]) return null
  const path = selection.filePaths[0], bytes = readBoundedImage(path)
  const mediaType = detectBannerType(bytes)
  dimensions(bytes)
  const draft = { originalName: basename(path), mediaType, base64: bytes.toString('base64') }
  decodeBannerDraft(draft)
  return draft
}
export function prepareBanner(root: string, raw: unknown): ManagedBanner | undefined | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid banner selection.')
  const { kind, draft } = raw as Record<string, unknown>
  if (kind === 'keep') return undefined
  if (kind === 'remove') return null
  if (kind !== 'replace') throw new Error('Invalid banner selection.')
  const { bytes } = decodeBannerDraft(draft)
  const { width, height } = dimensions(bytes)
  return storeBanner(root, draft, width, height)
}
export function settingsInput(raw: unknown): CampaignInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid campaign settings.')
  const { name, description, rulesProfile } = raw as Record<string, unknown>
  if (rulesProfile !== 'dnd-2024' || typeof name !== 'string' || typeof description !== 'string' || Object.keys(raw).some(key => !['name', 'description', 'rulesProfile'].includes(key))) throw new Error('Invalid campaign settings.')
  return { name, description }
}
