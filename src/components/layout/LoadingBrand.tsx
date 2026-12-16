import brandLogo from '../../assets/brand-logo.png'

export function LoadingBrand({ label = 'Loading page', inline = false }: { label?: string; inline?: boolean }) {
  return (
    <div className={`logo-loader${inline ? ' logo-loader--inline' : ''}`} role="status">
      <img className="logo-loader-mark" src={brandLogo} alt="" width="80" height="80" />
      <span>{label}</span>
    </div>
  )
}
