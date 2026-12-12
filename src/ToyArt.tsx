import { useId, type ReactNode } from 'react'
import type { ToyShape } from '../shared/products.ts'

const GOLD = '#e0a526'

/** Петелька и колпачок, за которые игрушку вешают на ёлку. */
function Cap({ y }: { y: number }) {
  return (
    <>
      <circle cx="60" cy={y - 5} r="5" fill="none" stroke={GOLD} strokeWidth="2" />
      <rect x="52" y={y} width="16" height="10" rx="2" fill={GOLD} />
    </>
  )
}

/** a и b — цвета игрушки, shade — объёмная заливка основным цветом. */
function draw(shape: ToyShape, a: string, b: string, shade: string): ReactNode {
  switch (shape) {
    case 'ball':
      return (
        <>
          <Cap y={22} />
          <circle cx="60" cy="70" r="40" fill={shade} />
          <path d="M34 62a28 28 0 0 1 20-20" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity=".55" />
          <circle cx="68" cy="80" r="5" fill={b} />
        </>
      )
    case 'stripedBall':
      return (
        <>
          <Cap y={22} />
          <circle cx="60" cy="70" r="40" fill={shade} />
          <path d="M23 56q37 14 74 0M23 84q37 14 74 0" fill="none" stroke={b} strokeWidth="5" />
          <path d="M24 70l9-7 9 7 9-7 9 7 9-7 9 7 9-7 9 7" fill="none" stroke={b} strokeWidth="3" />
        </>
      )
    case 'star':
      return (
        <>
          <path d="M60 10l14 33 36 3-27 24 8 35-31-19-31 19 8-35-27-24 36-3z" fill={shade} stroke={b} strokeWidth="4" strokeLinejoin="round" />
          <circle cx="60" cy="62" r="9" fill="#fff" opacity=".6" />
        </>
      )
    case 'spire':
      return (
        <>
          <path d="M60 6l8 46H52z" fill={shade} />
          <circle cx="60" cy="68" r="22" fill={shade} />
          <path d="M39 68h42" stroke={b} strokeWidth="6" />
          <circle cx="60" cy="96" r="10" fill={b} />
          <rect x="52" y="104" width="16" height="12" rx="2" fill={a} />
        </>
      )
    case 'bell':
      return (
        <>
          <circle cx="60" cy="98" r="9" fill={a} />
          <path d="M60 26c-24 0-24 28-27 46-1 9-9 14-11 22h76c-2-8-10-13-11-22-3-18-3-46-27-46z" fill={shade} />
          <path d="M60 26L40 14v22zM60 26l20-12v22z" fill={b} />
          <circle cx="60" cy="26" r="7" fill={b} />
        </>
      )
    case 'snowman':
      return (
        <>
          <Cap y={10} />
          <circle cx="60" cy="85" r="29" fill="#fff" stroke="#c9d6e6" strokeWidth="2" />
          <circle cx="60" cy="42" r="22" fill="#fff" stroke="#c9d6e6" strokeWidth="2" />
          <path d="M41 56q19 11 38 0l-2 10q-17 8-34 0z" fill={a} />
          <path d="M70 64l8 24h-11l-4-22z" fill={a} />
          <circle cx="52" cy="37" r="3" fill={b} />
          <circle cx="68" cy="37" r="3" fill={b} />
          <path d="M60 43l16 4-16 3z" fill="#f08a2c" />
          <circle cx="56" cy="82" r="3" fill={b} />
          <circle cx="56" cy="96" r="3" fill={b} />
        </>
      )
    case 'house':
      return (
        <>
          <Cap y={14} />
          <rect x="30" y="56" width="60" height="52" rx="3" fill={shade} />
          <path d="M18 62L60 24l42 38z" fill={b} stroke="#c9d6e6" strokeWidth="3" strokeLinejoin="round" />
          <rect x="40" y="70" width="18" height="16" rx="2" fill="#ffd76a" />
          <path d="M64 108V80a8 8 0 0 1 16 0v28z" fill="#6d3b1c" />
        </>
      )
    case 'candy':
      return (
        <>
          <path d="M70 108V44a20 20 0 0 0-40 0v8" fill="none" stroke={b} strokeWidth="16" strokeLinecap="round" />
          <path d="M70 108V44a20 20 0 0 0-40 0v8" fill="none" stroke={a} strokeWidth="16" strokeDasharray="11 11" />
          <path d="M70 80l-18-9v18zM70 80l18-9v18z" fill="#1f7a52" />
        </>
      )
    case 'tree':
      return (
        <>
          <rect x="52" y="96" width="16" height="16" fill="#7a4a24" />
          <path d="M60 16l28 36H74l24 30H80l24 20H16l24-20H22l24-30H32z" fill={shade} />
          <circle cx="60" cy="16" r="8" fill={b} />
          <circle cx="50" cy="52" r="4" fill="#c8203a" />
          <circle cx="72" cy="70" r="4" fill={b} />
          <circle cx="46" cy="82" r="4" fill="#3f82c4" />
          <circle cx="70" cy="92" r="4" fill="#c8203a" />
        </>
      )
    case 'garland':
      return (
        <>
          <path d="M6 34q27 34 54 8t54 8M6 78q27 34 54 8t54 8" fill="none" stroke="currentColor" strokeWidth="3" />
          {[
            [20, 50],
            [40, 54],
            [60, 42],
            [80, 56],
            [100, 55],
            [20, 94],
            [40, 98],
            [60, 86],
            [80, 100],
            [100, 99],
          ].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y + 8} r="11" fill={i % 2 ? b : a} opacity=".25" />
              <ellipse cx={x} cy={y + 8} rx="5" ry="8" fill={i % 2 ? b : a} />
            </g>
          ))}
        </>
      )
  }
}

export function ToyArt({ shape, colors }: { shape: ToyShape; colors: [string, string] }) {
  const id = useId()
  const [a, b] = colors

  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true" style={{ display: "block", color: "var(--mui-palette-secondary-main)" }}>
      <defs>
        <radialGradient id={id} cx="35%" cy="30%" r="75%">
          <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${a}, white 38%)` }} />
          <stop offset="0.5" style={{ stopColor: a }} />
          <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${a}, black 32%)` }} />
        </radialGradient>
      </defs>
      {draw(shape, a, b, `url(#${id})`)}
    </svg>
  )
}
