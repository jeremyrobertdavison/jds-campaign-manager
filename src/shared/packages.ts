// SPDX-License-Identifier: AGPL-3.0-only
import type { RestorePreview } from './backup'
export interface PackageMetadata { id:string; name:string; author:string; version:string; description:string; license:string; publisherInstallationId:string }
export interface PackageInput { id?:string; name:string; author:string; version:string; description:string; license:string }
export interface PackagePreview extends RestorePreview { metadata:PackageMetadata }
