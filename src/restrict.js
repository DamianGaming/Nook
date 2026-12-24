/* What is stopping this person from posting right now, in words. The database enforces each of these; this is so
   people are told plainly instead of finding out from a failed send. Returns a list, most serious first. */
const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })
const live = (t, now) => Boolean(t) && new Date(t).getTime() > now

export function restrictions({ profile, group, member, isFounder, now = Date.now() }) {
  const staff = Boolean(profile?.badges?.includes('staff'))
  const out = []
  if (profile?.banned_at) out.push({ id: 'suspended', tone: 'danger', icon: 'ban', title: 'Your account is suspended', text: `You can read but not send anything.${profile.ban_reason ? ` Reason: ${profile.ban_reason}` : ''}` })
  if (!staff && live(profile?.muted_until, now)) out.push({ id: 'muted', tone: 'danger', icon: 'clock', title: 'Nook staff have given you a time-out', text: `You can read but not post until ${when(profile.muted_until)}.` })
  if (group?.frozen_at) {
    const why = group.frozen_note ? ` Reason: ${group.frozen_note}` : ''
    const text = isFounder
      ? `Members can read, but nobody can post or change app data until Nook staff unfreeze it. Check your messages from Nook.${why}`
      : `You can still read. Nobody can post until Nook staff unfreeze it.${why}`
    out.push({ id: 'frozen', tone: 'danger', icon: 'lock', title: isFounder ? 'Nook staff have frozen your group' : 'This group is frozen by Nook staff', text, blocks: !staff })
  }
  if (!staff && live(member?.timeout_until, now)) out.push({ id: 'timeout', tone: 'warn', icon: 'clock', title: 'You are in a time-out in this group', text: `A moderator has paused your messages until ${when(member.timeout_until)}.` })
  return out.map((r) => ({ blocks: true, ...r }))
}
