// The two SVG filters of the reading modes, drawn once for the whole app.
import type { ContrastColors } from '../../shared/settings-schema'
import { CONTRAST, SEPIA, duotoneMatrix } from './readingModes'

export function ReadingFilters({ colors }: { colors: ContrastColors }): React.JSX.Element {
  const { ink, paper } = CONTRAST[colors]
  return (
    <svg width={0} height={0} aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <filter id="reading-sepia" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={duotoneMatrix(SEPIA.ink, SEPIA.paper)} />
      </filter>
      <filter id="reading-contrast" colorInterpolationFilters="sRGB">
        {/* Pushes greys apart first, so anti-aliased text keeps its weight. */}
        <feComponentTransfer>
          <feFuncR type="linear" slope={1.5} intercept={-0.25} />
          <feFuncG type="linear" slope={1.5} intercept={-0.25} />
          <feFuncB type="linear" slope={1.5} intercept={-0.25} />
        </feComponentTransfer>
        <feColorMatrix type="matrix" values={duotoneMatrix(ink, paper)} />
      </filter>
    </svg>
  )
}
