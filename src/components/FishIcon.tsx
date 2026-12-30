import type { FishSpecies } from '../game/types';

export function FishPixelIcon({
  species,
  size = 44,
  silhouette = false,
}: {
  species: FishSpecies;
  size?: number;
  silhouette?: boolean;
}) {
  const body = silhouette ? '#8b8373' : species.bodyColor;
  const belly = silhouette ? '#a29a8a' : species.bellyColor;
  const fin = silhouette ? '#6d6658' : species.finColor;
  const stripe = silhouette ? '#787061' : species.stripeColor;

  return (
    <svg
      width={size}
      height={Math.round(size * 0.7)}
      viewBox="0 0 24 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Tail */}
      <rect x="2" y="4" width="3" height="8" fill={fin} />
      <rect x="1" y="3" width="2" height="3" fill={fin} />
      <rect x="1" y="10" width="2" height="3" fill={fin} />
      {/* Dorsal & lower fins */}
      <rect x="8" y="2" width="7" height="2" fill={fin} />
      <rect x="10" y="12" width="5" height="2" fill={fin} />
      {/* Body outline */}
      <rect x="5" y="4" width="14" height="8" fill="#1e221b" />
      <rect x="18" y="5" width="3" height="6" fill="#1e221b" />
      {/* Main body fill */}
      <rect x="5" y="5" width="14" height="4" fill={body} />
      <rect x="18" y="6" width="2" height="4" fill={body} />
      {/* Belly */}
      <rect x="6" y="9" width="12" height="2" fill={belly} />
      {/* Optional markings */}
      {stripe && (
        <>
          <rect x="8" y="5" width="2" height="4" fill={stripe} />
          <rect x="12" y="5" width="2" height="4" fill={stripe} />
        </>
      )}
      {/* Eye */}
      <rect x="16" y="6" width="2" height="2" fill={silhouette ? '#565045' : '#181c16'} />
      {!silhouette && <rect x="16" y="6" width="1" height="1" fill="#f8f5ec" />}
    </svg>
  );
}

export function BrandEmblem() {
  return (
    <div className="flex items-center gap-3.5">
      <svg
        width="54"
        height="54"
        viewBox="0 0 36 36"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
      >
        <rect x="2" y="2" width="32" height="32" rx="6" fill="#213528" stroke="#e4d6b6" strokeWidth="2.5" />
        {/* Water layers */}
        <path d="M5 24 Q12 20 18 24 T31 24 L31 31 L5 31 Z" fill="#2d7b7b" />
        <path d="M7 27 Q13 24 19 27 T29 27" stroke="#8fd3c8" strokeWidth="1.6" fill="none" />
        {/* Ancient canopy silhouette */}
        <circle cx="13" cy="14" r="6" fill="#5c9150" />
        <circle cx="20" cy="12" r="7" fill="#427344" />
        <circle cx="26" cy="15" r="5" fill="#689d58" />
        <rect x="18" y="16" width="2.5" height="8" fill="#6a492e" />
        {/* Curved fishing pole & bobber */}
        <path d="M7 22 Q16 11 26 17" stroke="#f0d9a3" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <line x1="26" y1="17" x2="26" y2="25" stroke="#f5efe2" strokeWidth="1" />
        <circle cx="26" cy="25" r="2.2" fill="#d9534f" stroke="#1e221b" strokeWidth="0.9" />
      </svg>
      <div>
        <h1
          className="font-display text-5xl font-extrabold tracking-tight text-[#f7f2e6] sm:text-6xl"
          style={{
            textShadow: '0 3px 0 #1f2e24, 0 8px 20px rgba(8, 16, 12, 0.72)',
          }}
        >
          Suối Lặng
        </h1>
      </div>
    </div>
  );
}
