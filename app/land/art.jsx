import { memo } from 'react'
import { bounds } from '../../lib/land/options.mjs'
export const colours = {
  Occupied: '#71b394',
  Partial: '#7cacc7',
  Construction: '#e8b264',
  Vacant: '#d8cbbb',
  Unoccupied: '#c7b5da',
  Commercial: '#e38970',
  Other: '#a6afb4',
}
const terrain = {
  Standard: ['#eaece4', '#faf8f0', '#d0d8c6', '#b7d5ac', '#90c6d7', '#e8cbbb', '#c6baa7', '#587859'],
  Paper: ['#efe7d9', '#fffdf5', '#d7cdb8', '#d3d7b8', '#9bbfc5', '#dfc4ac', '#bcac95', '#6c7853'],
  Blueprint: ['#233749', '#45617a', '#617d91', '#486f70', '#387792', '#c9ab98', '#9dafb9', '#a0cca9'],
}

export function Definitions({ style }) {
  const [ground, road, , park, water, facility, edge, leaf] = terrain[style]
  return (
    <defs>
      <pattern id="lmGrid" width="29" height="29" patternUnits="userSpaceOnUse">
        <rect width="29" height="29" fill={ground} />
        <circle cx="1" cy="1" r=".9" fill={edge} opacity=".55" />
      </pattern>
      <pattern id="lmTree" width="58" height="66" patternUnits="userSpaceOnUse">
        <rect width="58" height="66" fill={park} />
        {[
          [14, 13, 8],
          [41, 42, 10],
          [17, 51, 5],
          [47, 11, 4],
        ].map(([x, y, r]) => (
          <g key={x}>
            <circle cx={x + 2} cy={y + 3} r={r} fill="#355032" opacity=".14" />
            <circle cx={x} cy={y} r={r} fill={leaf} opacity=".58" />
            <circle cx={x - 2} cy={y - 2} r={r * 0.72} fill={park} opacity=".42" />
          </g>
        ))}
      </pattern>
      <pattern id="lmLake" width="32" height="26" patternUnits="userSpaceOnUse">
        <rect width="32" height="26" fill={water} />
        <path d="M2 7q4 2 8 0t8 0m-5 12h12" fill="none" stroke="white" strokeWidth="1.6" opacity=".4" />
      </pattern>
      <pattern
        id="lmBuilding"
        width="8"
        height="8"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(35)"
      >
        <rect width="8" height="8" fill={facility} />
        <path d="M0 0V8" stroke={edge} opacity=".6" strokeWidth="2" />
      </pattern>
    </defs>
  )
}
export function Road({ f, style, base }) {
  const [, road, line] = terrain[style]
  const pts = f.points.join(' ')
  return (
    <g data-shape={f.id} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={pts} stroke={base ? line : road} strokeWidth={base ? f.width + 4 : f.width} />
      {!base && f.width >= 20 && (
        <polyline
          points={pts}
          stroke={line}
          strokeWidth={f.width > 32 ? 4 : 1.4}
          strokeDasharray={f.width > 32 ? '18 6' : '8 6'}
        />
      )}
    </g>
  )
}
export const Feature = memo(function Feature({ f, p, parcel, pref, palette, selected, muted }) {
  const { x, y, w, h } = bounds(f.points)
  const { style, labels, footprints } = pref
  const [ground, road, , park, water, facility, edge, leaf] = terrain[style]
  const blue = style === 'Blueprint'
  const { kind: k } = f
  const plot = k === 'Plot',
    text = k === 'Label',
    border = k === 'Boundary',
    zone = k === 'Zone',
    survey = k === 'Parcel'
  const color = palette[p?.color] || palette.Other
  const fill = plot
    ? color
    : {
        Boundary: ground,
        Zone: '#bea2dc',
        Parcel: '#f5a174',
        Park: 'url(#lmTree)',
        Facility: 'url(#lmBuilding)',
        Water: 'url(#lmLake)',
      }[k]
  const label =
    p?.location.Property?.replace(/^(House|Shop|Plot) /i, '') || (parcel ? 'Kh. ' + parcel.khasra : f.name)
  const type = text ? 13 : plot ? 21 : 15
  const fs = text ? type : Math.max(6, Math.min(type, (w * 1.4) / Math.max(1, label.length), h * 0.44))
  const roof = plot && p?.complete && footprints && w > 50 && h > 50
  const stroke = selected
    ? 'var(--accent)'
    : plot
      ? color
      : survey
        ? '#ab6131'
        : zone
          ? '#887399'
          : border
            ? leaf
            : edge
  return (
    <g data-shape={f.id} className={'lm-shape' + (selected ? ' selected' : '')} opacity={muted ? 0.24 : 1}>
      <title>{p?.address || parcel?.label || f.name}</title>
      {!text && (
        <polygon
          className="lm-outline"
          points={f.points.join(' ')}
          fill={fill}
          fillOpacity={border ? 0.33 : survey || zone ? 0.15 : plot ? 0.66 : 1}
          stroke={stroke}
          strokeLinejoin="round"
          strokeWidth={selected ? 4 : survey || border ? 2.8 : 1.7}
          strokeDasharray={survey || zone ? '8 4' : undefined}
        />
      )}
      {roof && (
        <g pointerEvents="none" transform={`translate(${x} ${y}) scale(${Math.min(w / 129, h / 117)})`}>
          <clipPath id={'clip-' + f.id}>
            <polygon
              points={f.points
                .map(([a, b]) => [
                  (a - x) / Math.min(w / 129, h / 117),
                  (b - y) / Math.min(w / 129, h / 117),
                ])
                .join(' ')}
            />
          </clipPath>
          <g clipPath={'url(#clip-' + f.id + ')'}>
            <path d="M-37 -34H24V-17H39V30H-37Z" transform="translate(3 4)" fill="#182f23" opacity=".1" />
            <path
              d="M-37 -34H24V-17H39V30H-37Z"
              fill="white"
              fillOpacity=".46"
              stroke="white"
              strokeOpacity=".82"
              strokeWidth="2"
            />
            <path d="M-37 -34L-25 -22H13L24 -34M-37 30L-25 18H27L39 30" stroke={color} fill="none" />
            <circle cx="45" cy="-37" r="8" fill={leaf} opacity=".65" />
            <circle cx="32" cy="-44" r="5" fill={leaf} opacity=".52" />
          </g>
        </g>
      )}
      {labels && !border && (k !== 'Water' || selected) && (k !== 'Park' || w > 90 || selected) && (
        <g transform={`translate(${x},${y})`} pointerEvents={text ? 'auto' : 'none'}>
          {!plot && !text && (
            <rect
              x={-(label.length * fs * 0.56 + 14) / 2}
              y={-fs * 0.85}
              width={label.length * fs * 0.56 + 14}
              height={fs * 1.65}
              rx={6}
              fill="#fffdf6"
              opacity=".92"
            />
          )}
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontWeight={plot ? 700 : 650}
            fontSize={fs}
            letterSpacing={text ? 1.9 : 0}
            stroke={text ? road : plot ? '#fffcf980' : 'none'}
            strokeWidth={text ? 6 : 2.2}
            paintOrder="stroke"
            fill={text ? (blue ? 'white' : '#716c60') : plot ? '#1f322d' : '#394b3a'}
          >
            {label}
          </text>
        </g>
      )}
    </g>
  )
})
