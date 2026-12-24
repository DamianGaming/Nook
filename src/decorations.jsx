/* Avatar decorations: illustrated artwork that frames the picture. Each image is a 512px transparent canvas with the
   avatar circle in the middle, so the picture is drawn at `ratio` of the canvas and the art is scaled to match.
   Files live in /public/decorations: <id>.webp (still, 256px) and <id>-a.webp (animated, only for some).
   Stored on the profile as 'none', '<id>' (still) or '<id>~a' (animated). */
// [id, name, collection, avatar ratio, has an animated version]
export const DECO_LIST = [
  ['celestial-wings', "Celestial Wings", 'Celestial', 0.68, true],
  ['cosmic-voyage', "Cosmic Voyage", 'Celestial', 0.6797, true],
  ['moonlit-dream', "Moonlit Dream", 'Celestial', 0.6797, true],
  ['starfall', "Starfall", 'Celestial', 0.68, true],
  ['bunny-bows', "Bunny Bows", 'Cozy', 0.6632, false],
  ['catnap', "Catnap", 'Cozy', 0.6797, true],
  ['cocoa-season', "Cocoa Season", 'Cozy', 0.6797, false],
  ['fox-dreams', "Fox Dreams", 'Cozy', 0.68, false],
  ['ribbon-kitty', "Ribbon Kitty", 'Cozy', 0.6797, false],
  ['rainy-mood', "Rainy Mood", 'Elemental', 0.6797, false],
  ['wildfire', "Wildfire", 'Elemental', 0.6797, false],
  ['captains-charm', "Captain’s Charm", 'Fantasy', 0.68, false],
  ['crimson-imp', "Crimson Imp", 'Fantasy', 0.6797, false],
  ['fern-dragon', "Fern Dragon", 'Fantasy', 0.6797, false],
  ['glacier-gems', "Glacier Gems", 'Fantasy', 0.6797, true],
  ['little-phantom', "Little Phantom", 'Fantasy', 0.6797, false],
  ['magic-elixir', "Magic Elixir", 'Fantasy', 0.68, true],
  ['midnight-rose', "Midnight Rose", 'Fantasy', 0.68, false],
  ['raven-feathers', "Raven Feathers", 'Fantasy', 0.6451, false],
  ['starweaver', "Starweaver", 'Fantasy', 0.6108, false],
  ['sunblade', "Sunblade", 'Fantasy', 0.6797, false],
  ['arcade-glow', "Arcade Glow", 'Gaming', 0.68, true],
  ['beat-drop', "Beat Drop", 'Gaming', 0.68, false],
  ['neon-visor', "Neon Visor", 'Gaming', 0.68, false],
  ['night-shift', "Night Shift", 'Gaming', 0.6797, false],
  ['coral-kingdom', "Coral Kingdom", 'Nature', 0.6486, false],
  ['forest-lantern', "Forest Lantern", 'Nature', 0.68, false],
  ['koi-blossom', "Koi Blossom", 'Nature', 0.68, false],
  ['petal-drift', "Petal Drift", 'Nature', 0.6797, false],
  ['pond-pal', "Pond Pal", 'Nature', 0.6797, false],
  ['sunflower-buzz', "Sunflower Buzz", 'Nature', 0.68, false],
  ['gilded-crown', "Gilded Crown", 'Royal', 0.6797, false],
]

export const DECO_COLLECTIONS = [...new Set(DECO_LIST.map((d) => d[2]))]
const BY_ID = Object.fromEntries(DECO_LIST.map((d) => [d[0], d]))

export const decoIds = () => DECO_LIST.map((d) => d[0])
export const decoInfo = (id) => BY_ID[id] || null
// Split a stored value into its decoration id and whether the animated version is chosen.
export function parseDeco(value) {
  const animated = typeof value === 'string' && value.endsWith('~a')
  const id = animated ? value.slice(0, -2) : value
  const d = BY_ID[id]
  return d ? { id, animated: animated && d[4], info: d } : { id: 'none', animated: false, info: null }
}
export const makeDeco = (id, animated) => (id === 'none' || !BY_ID[id] ? 'none' : animated && BY_ID[id][4] ? `${id}~a` : id)

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/* Sits inside the avatar wrapper. The wrapper is the avatar size; the art is larger by 1 / ratio and centred. */
export function Deco({ value, animate = true }) {
  const { id, animated, info } = parseDeco(value)
  if (!info) return null
  const scale = 100 / info[3]
  const style = { width: `${scale}%`, height: `${scale}%`, left: `${(100 - scale) / 2}%`, top: `${(100 - scale) / 2}%` }
  const still = `/decorations/${id}.webp`
  return animated && animate ? (
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
      <img className="deco" style={style} src={`/decorations/${id}-a.webp`} alt="" aria-hidden="true" draggable="false" decoding="async" loading="lazy" />
    </picture>
  ) : (
    <img className="deco" style={style} src={still} alt="" aria-hidden="true" draggable="false" decoding="async" loading="lazy" />
  )
}
