// SPDX-License-Identifier: AGPL-3.0-only
import type { CampaignStatus } from './campaign'
export interface RevisionSummary {
  id:string; parents:string[]; date:string; sequence:number; name:string; description:string;
  status:CampaignStatus; bannerAssetId:string|null; active:boolean; tip:boolean; mechanics?:import('./mechanics').Mechanics
}
export interface RevisionHistory { recordId:string; kind:string; token:string; revisions:RevisionSummary[] }
export interface RevisionRequest { token:string; selectedId:string; mode:'restore'|'resolve'; manual?:{name:string;description:string} }
