// The plain screen shown when Shelfie can't start: a build without its Supabase settings, or an
// error while drawing the page. Wordmark, the jar, one sentence; never technical text, variable
// names or error details (those go to the console only, for the owner).

import { LogoJar } from './Header'
import { Leaves } from './Leaves'
import { Mascot } from './Mascot'

export const UNAVAILABLE_MESSAGE = "Shelfie can't start right now. Please try again later."

export function Unavailable() {
  // Centred in the window; with very large text it scrolls in its own region (my-auto keeps the
  // top reachable, where justify-center would push it above the window).
  return (
    <div className="relative flex h-dvh flex-col safe-top safe-x safe-bottom">
      <Leaves />
      <main data-scroll-region className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto my-auto flex max-w-md flex-col items-center gap-6 px-6 py-10 text-center short:gap-4 short:py-6">
          <div className="flex items-center gap-2.5">
            <LogoJar className="size-10" />
            <span className="font-display text-[28px] leading-none font-semibold">Shelfie</span>
          </div>
          <Mascot mood="sleepy" gauge={50} onLedge className="w-[120px] short:w-[80px]" />
          <h1 className="m-0 font-display text-2xl leading-snug font-semibold break-words">
            {UNAVAILABLE_MESSAGE}
          </h1>
        </div>
      </main>
    </div>
  )
}
