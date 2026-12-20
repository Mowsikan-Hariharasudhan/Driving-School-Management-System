/**
 * Sleek animated brand emblem for the FirstGear topbar:
 * Cycles a crisp Car, Bike, and Scooty silhouette smoothly along a mini dashed road lane.
 */
export default function BrandMotionLogo() {
  return (
    <span className="brand-motion-badge" aria-hidden="true">
      {/* Subtle moving dashed lane */}
      <span className="brand-road-line" />

      {/* 1. Car */}
      <svg className="brand-vehicle v-car" viewBox="0 0 36 18" fill="none">
        <path
          d="M5 12h26v-2.2c0-1.1-.8-2-1.9-2.2l-3.9-.7-3.4-3.2A2.4 2.4 0 0 0 20.1 3H12a2.4 2.4 0 0 0-2 .9L7.4 7.1l-1.5.5A2 2 0 0 0 4.5 9.5V11a1 1 0 0 0 .5 1Z"
          fill="#ffffff"
          fillOpacity="0.95"
        />
        <path d="M12.2 4.6h7.2l2.1 2.2H10.1l2.1-2.2Z" fill="#5b3d59" />
        <circle cx="10.5" cy="12.5" r="2.6" fill="#2fa86e" stroke="#ffffff" strokeWidth="1.2" />
        <circle cx="25.5" cy="12.5" r="2.6" fill="#2fa86e" stroke="#ffffff" strokeWidth="1.2" />
        <circle cx="31" cy="9.4" r="1.2" fill="#fde68a" />
      </svg>

      {/* 2. Motorcycle / Bike */}
      <svg className="brand-vehicle v-bike" viewBox="0 0 36 18" fill="none">
        <circle cx="9.5" cy="12.4" r="3" stroke="#ffffff" strokeWidth="1.8" />
        <circle cx="26" cy="12.4" r="3" stroke="#ffffff" strokeWidth="1.8" />
        <path
          d="M9.5 12.4l5.2-5.4h6.8l4.5 5.4M15.8 7l-1.4-2.2M21.5 7l2.1-3.2h2.2"
          stroke="#ffffff"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M13.5 7.4h7.2l2.2 2.2h-6.6l-2.8-2.2Z" fill="#a7f3d0" />
        <circle cx="27.2" cy="6.2" r="1.2" fill="#fde68a" />
      </svg>

      {/* 3. Scooty / Scooter */}
      <svg className="brand-vehicle v-scooty" viewBox="0 0 36 18" fill="none">
        <circle cx="9.5" cy="12.6" r="2.5" fill="#2fa86e" stroke="#ffffff" strokeWidth="1.3" />
        <circle cx="25.5" cy="12.6" r="2.5" fill="#2fa86e" stroke="#ffffff" strokeWidth="1.3" />
        <path
          d="M7 11.2c0-2.6 2.1-4.2 5.2-4.2h2.2c1.1 0 2 .9 2 2v2h4.2l1.8-6.4h3.1l-.7 2.2h-1.1l-1.5 4.9a2.4 2.4 0 0 1-2.3 1.7H9.2A2.2 2.2 0 0 1 7 11.2Z"
          fill="#ffffff"
          fillOpacity="0.96"
        />
        <path d="M9.5 6.8h4.8" stroke="#a7f3d0" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="26.2" cy="6.1" r="1.15" fill="#fde68a" />
      </svg>
    </span>
  );
}
