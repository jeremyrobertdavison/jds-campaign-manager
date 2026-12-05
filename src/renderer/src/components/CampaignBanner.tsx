// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react'
import type { CampaignSummary } from '../../../shared/campaign'

export function BookMark(): React.JSX.Element {
  return <svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M24 13c-6-5-13-6-20-4v27c7-2 14-1 20 4 6-5 13-6 20-4V9c-7-2-14-1-20 4zM24 13v27M10 16c4-.5 7 .5 10 2M10 23c4-.5 7 .5 10 2M28 18c3-1.5 6-2.5 10-2M28 25c3-1.5 6-2.5 10-2"/></svg>
}
export default function CampaignBanner({ campaign, preview, wide = false }: { campaign?: CampaignSummary; preview?: string | null; wide?: boolean }): React.JSX.Element {
  const id = campaign?.id, assetId = campaign?.bannerAssetId
  const [loaded, setLoaded] = useState<{ id: string; assetId: string; url: string | null } | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  useEffect(() => {
    if (preview !== undefined || !id || !assetId) return
    let active = true
    void window.jdcm.getCampaignBanner(id, assetId).then(url => { if (active) setLoaded({ id, assetId, url }) }).catch(() => { if (active) setLoaded({ id, assetId, url: null }) })
    return () => { active = false }
  }, [id, assetId, preview])
  const current = loaded && loaded.id === id && loaded.assetId === assetId ? loaded : null
  const url = preview !== undefined ? preview : current?.url
  return <div className={`campaign-cover${wide ? ' campaign-cover-wide' : ''}`}>
    {url && url !== failedUrl ? <img src={url} alt="" onError={() => setFailedUrl(url)} /> : <div className="campaign-cover-placeholder"><BookMark />{preview === undefined && assetId && (current?.url === null || !!failedUrl && failedUrl === url) && <small>Banner unavailable</small>}</div>}
  </div>
}
