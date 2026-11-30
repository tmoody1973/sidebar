// The Aside: Sidebar's mark, drawn as in the brand set (viewBox and paths unchanged; scale it, never redraw it).
// Decorative: the visible word "Sidebar" next to it is the accessible name. Brand minimum height is 24 px.
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" data-brand-mark viewBox="6 4 20 24" className={`h-6 w-5 shrink-0 ${className}`} xmlns="http://www.w3.org/2000/svg">
      <g fill="none" strokeWidth="4" strokeLinejoin="miter" strokeLinecap="butt" stroke="#1F4FD8">
        <path d="M20 6H8V18H16" />
        <path d="M16 14H24V26H12" />
      </g>
    </svg>
  );
}
