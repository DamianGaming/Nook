import { supabase } from './supabase.js'
import { notify, promptDialog } from './dialog.jsx'

export async function reportApp(app) {
  const reason = await promptDialog({ title: `Report ${app.name}`, body: 'Say what is wrong. Nook staff read every report.', value: '', maxLength: 500, confirmLabel: 'Send report' })
  if (reason === null) return
  if (reason.trim().length < 5) return notify('Say what is wrong in a few words.', 'error')
  const { error } = await supabase.rpc('app_report', { aid: app.id, reason: reason.trim() })
  error ? notify(error.message, 'error') : notify('Report sent.')
}
