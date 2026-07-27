import type { SVGProps } from "react";

/**
 * Compact armored personnel carrier silhouette used consistently across
 * military inventory and trade menus.
 */
export function ArmoredVehicleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 32 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Zırhlı araç"
      role="img"
      {...props}
    >
      <path
        d="M3 16.5V10.8C3 9.8 3.8 9 4.8 9H19.5L24.5 12H28C28.55 12 29 12.45 29 13V16.5H3Z"
        fill="currentColor"
        fillOpacity=".24"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M18.5 9V6.5H25L28 12M11 9V6.5H19"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M4 16.5H28" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="8" cy="17.5" r="3" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="24" cy="17.5" r="3" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="8" cy="17.5" r="1" fill="currentColor" fillOpacity=".35" />
      <circle cx="24" cy="17.5" r="1" fill="currentColor" fillOpacity=".35" />
    </svg>
  );
}