// Nooky: the Nook mascot, a sprout-topped purple blob. Artwork lives in /public/mascot (256px WebP).
// `mood` picks a sticker; with `animated` a few moods play a short loop (a still image if the person prefers reduced motion).
const STILL = {
  happy: 'classic', wink: 'thumbs-up', wave: 'wave', sleepy: 'sleepy', oops: 'error', wow: 'surprised',
  love: 'love', celebrate: 'celebrate', laugh: 'laugh', sad: 'sad', angry: 'angry', thinking: 'thinking',
  gaming: 'gaming', music: 'music', reading: 'reading', cosy: 'cosy', error: 'error', classic: 'classic',
}
const LOOP = { happy: 'bounce', wink: 'chat', wave: 'wave', love: 'heart', celebrate: 'celebrate' }

export const MASCOT_MOODS = Object.keys(STILL)

export default function Mascot({ mood = 'happy', size = 96, animated = false, className = '', title }) {
  const still = `/mascot/${STILL[mood] || 'classic'}.webp`
  const loop = animated && size >= 48 && LOOP[mood] ? `/mascot/a-${LOOP[mood]}.webp` : null
  const img = <img className="mascot-img" src={loop || still} width={size} height={size} alt={title || ''} aria-hidden={title ? undefined : true} decoding="async" draggable="false" />
  return (
    <span className={`mascot ${animated && !loop ? 'm-anim' : ''} ${className}`} style={{ width: size, height: size }}>
      {loop ? <picture><source media="(prefers-reduced-motion: reduce)" srcSet={still} />{img}</picture> : img}
    </span>
  )
}

// Square logo tile: the mascot on a dark tile. Used for the home button, sign-in and app icons.
export function Logo({ size = 32 }) {
  return (
    <span className="logo-mark" style={{ width: size, height: size, borderRadius: size * 0.3 }} aria-hidden="true">
      <img src="/mascot/classic.webp" width={Math.round(size * 0.92)} height={Math.round(size * 0.92)} alt="" decoding="async" draggable="false" />
    </span>
  )
}
