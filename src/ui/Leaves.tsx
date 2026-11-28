// The Botanical Leaves background, exactly as on the design canvas boards
// ("Shelfie Design: logo, phone screens and motion"): ONE picture of two leaves (teal and sprout),
// drawn in a 220 x 200 box. The top-right corner shows it as is; the bottom-left corner shows the
// same picture turned 180 degrees. Both sit partly off-screen, so only the leaf tips show.
//
// Positions (px) copied from the boards:
//   Phone, corners="both" (Create account / Sign in, A-Welcome-Phone, A-Signin-Phone):
//     top-right    top -40, right -70, 260 wide
//     bottom-left  bottom -50, left -90, 260 wide, turned 180
//   Phone, default (Shelves and other screens, J-Shelves-Phone): top-right only,
//     top -30, right -60, 200 wide
//   Web, md and up (J-Shelves-Web): top-right top -20, right -40, 300 wide;
//     bottom-left bottom -60, left -90, 300 wide, turned 180
//
// Do not replace this with the landing page's three-leaf fan (viewBox 1090 -30 ... / -40 690 ...):
// that is a different picture, and cropped into small boxes it looks scrambled on phones.

type Tone = 'accent' | 'sprout'

// Fill 14%, outline 35%, as on the boards.
const TONE: Record<Tone, string> = {
  accent: 'fill-accent/14 stroke-accent/35',
  sprout: 'fill-sprout/14 stroke-sprout/35',
}

function Leaf({ x, y, angle, tone }: { x: number; y: number; angle: number; tone: Tone }) {
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${angle})`}
      className={`${TONE[tone]} [stroke-width:2]`}
    >
      <path d="M0 0C40-50 110-50 150 0C110 50 40 50 0 0Z" />
      <path className="fill-none" d="M0 0L150 0" />
    </g>
  )
}

/** The two-leaf picture. width/height attributes plus h-auto keep the 220:200 ratio in every
 *  engine, including the iOS and Android web views. */
function Sprig({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 220 200"
      width="220"
      height="200"
      focusable="false"
      className={`absolute block h-auto max-w-none ${className}`}
    >
      <Leaf x={200} y={20} angle={150} tone="accent" />
      <Leaf x={210} y={50} angle={118} tone="sprout" />
    </svg>
  )
}

export function Leaves({ corners = 'default' }: { corners?: 'default' | 'both' }) {
  const both = corners === 'both'
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Top right: on every screen. */}
      <Sprig
        className={
          (both ? 'top-[-40px] right-[-70px] w-[260px]' : 'top-[-30px] right-[-60px] w-[200px]') +
          ' md:top-[-20px] md:right-[-40px] md:w-[300px]'
        }
      />
      {/* Bottom left: the same picture turned 180 degrees. Phone entry page and web only. */}
      <Sprig
        className={
          (both ? 'bottom-[-50px] left-[-90px] block w-[260px]' : 'hidden') +
          ' rotate-180 md:bottom-[-60px] md:left-[-90px] md:block md:w-[300px]'
        }
      />
    </div>
  )
}
