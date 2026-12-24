/* The toolkit written out as plain text, so it can be pasted into an AI assistant or kept beside an editor. */
export const TOOLKIT_GUIDE = `Nook code app toolkit

An app is ONE file of HTML, CSS and JavaScript. It runs in a sandboxed frame: no network, no outside scripts or images,
no frames, no password boxes, no redirects. The browser's confirm() and prompt() do nothing. Write readable code.

Start with nook.ready(callback). nook.user = {id, name}. nook.group = {id, name}. All calls return promises.

WHERE TO KEEP DATA (the database enforces who can read and write; the screen cannot)
1. Private records - tickets, applications, appeals, reports, anything about one person. Permission "records".
   nook.records.add(kind, data)        creates one owned by the current person
   nook.records.list(kind)             a member gets only their own; a group manager gets all
   nook.records.update(id, data)       only the person who made it
   nook.records.reply(id, reply)       managers only; the owner can read it (use it for status and answers)
   nook.records.note(id, internal)     managers only; the owner never receives it
   nook.records.remove(id)             the owner or a manager
   Each record: {id, kind, owner, ownerName, mine, data, reply, internal (managers only), at, updated}
   data, reply and internal are objects up to 8000 characters each; 100 records per person.
2. Settings - everyone reads, only managers write. Permission "storage".
   nook.settings.get(key), set(key, value), delete(key), list()
3. Shared data - EVERYONE in the group can read and write it. Scores, counters, polls. Permission "storage".
   nook.storage.get(key), set(key, value), delete(key), list()
4. Personal - private to one person, managers cannot see it. Permission "personal".
   nook.my.get(key), set(key, value), delete(key), list()

nook.isManager only says what to SHOW. It is not security. Never keep private data in nook.storage and filter it on screen.

Other: nook.members() (permission "members"), nook.post(text) (permission "post", the person confirms, 500 characters),
nook.toast(text), nook.confirm(text), nook.on('storage' | 'records' | 'settings', callback).

Submission is blocked for: private data in shared storage, settings protected only by isManager, password boxes, frames,
redirects, preconnect, hidden or obfuscated access to the page address, tracking or mining services, and asking for passwords or codes.
`
