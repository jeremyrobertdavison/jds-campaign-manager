import type { AppInfo } from '../../../preload/index.d'

export default function Versions({ info }: { info: AppInfo }): React.JSX.Element {
  return <dl className="details">
    <dt>Application version</dt><dd>{info.version}</dd>
    <dt>Electron runtime</dt><dd>{info.electron}</dd>
    <dt>Software license</dt><dd>AGPL-3.0-only</dd>
  </dl>
}
