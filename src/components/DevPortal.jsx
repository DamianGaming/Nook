import AppLibrary from './AppLibrary.jsx'

/* The old developer portal entry now opens the App Library. */
export default function DevPortal({ onClose }) {
  return <AppLibrary onClose={onClose} />
}
