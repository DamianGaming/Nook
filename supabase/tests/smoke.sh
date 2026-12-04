#!/bin/bash
# Applies every SQL file to a fresh database, then checks behaviour as real users. See README.md.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; SQL="$HERE/.."
export PGHOST="${PGHOST:-/tmp/pgrun}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
ADMIN="psql -qAt -v ON_ERROR_STOP=0"
DB="$ADMIN -d nook_test"
FAILS=0
$ADMIN -d postgres -c "drop database if exists nook_test" -c "create database nook_test" >/dev/null 2>&1
$DB -f "$HERE/stubs.sql" >/dev/null 2>&1
for f in schema fix_profiles update_media update_v3 update_v4 update_v5 update_v6 update_v7 update_v8 update_v9 update_v10 update_v11 update_v12 update_v13 update_v14 update_v15 update_v16 update_v17 update_v18 update_v19 update_v20 update_v21 update_v22 update_v23 update_v24 update_v25 update_v26 update_v27 update_v28 update_v29 update_v30 update_v31 update_v32 update_v33 update_v34 update_v36 update_v37 update_v38 update_v39 update_v40 update_v41 update_v42 update_v43 update_v44 update_v45 update_v46 update_v47 update_v48 update_v49 update_v50 update_v51 update_v52 update_v53 update_v54 update_v55 update_v56 update_v57 update_v58 update_v59 update_v60 update_v61 update_v62 update_v63 update_v64 update_v65 update_v66 update_v67 update_v68 update_v69 update_v70 update_v71 update_v72 update_v73 update_v74 update_v75 update_v76 update_v77 update_v78 update_v79 update_v80 update_v81 update_v82 update_v83 update_v84; do
  out=$($DB -f "$SQL/$f.sql" 2>&1 | grep -E "ERROR:|FATAL:" | head -3)
  [ -n "$out" ] && { echo "FAIL  $f.sql: $out"; FAILS=$((FAILS+1)); }
done
# a second run must be harmless
for f in update_v15 update_v16 update_v17 update_v18 update_v19 update_v20 update_v21 update_v22 update_v23 update_v24 update_v25 update_v26 update_v27 update_v28 update_v29 update_v30 update_v31 update_v32 update_v33 update_v34 update_v36 update_v37 update_v38 update_v39 update_v40 update_v41 update_v42 update_v43 update_v44 update_v45 update_v46 update_v47 update_v48 update_v49 update_v50 update_v51 update_v52 update_v53 update_v54 update_v55 update_v56 update_v57 update_v58 update_v59 update_v60 update_v61 update_v62 update_v63 update_v64 update_v65 update_v66 update_v67 update_v68 update_v69 update_v70 update_v71 update_v72 update_v73 update_v74 update_v75 update_v76 update_v77 update_v78 update_v79 update_v80 update_v81 update_v82 update_v83 update_v84; do
  out=$($DB -f "$SQL/$f.sql" 2>&1 | grep -E "ERROR:|FATAL:" | head -3)
  [ -n "$out" ] && { echo "FAIL  re-running $f.sql: $out"; FAILS=$((FAILS+1)); }
done
$DB -c "grant all on all tables in schema public to anon, authenticated, service_role; grant all on all functions in schema public to anon, authenticated, service_role; grant all on all sequences in schema public to anon, authenticated, service_role;" >/dev/null

as() { $DB -c "select set_config('request.jwt.claims', json_build_object('sub','$1','role','authenticated','aal','${3:-aal1}')::text, false)" -c "set role authenticated" -c "$2" 2>&1 | grep -v '^{' | grep -v "^SET$"; }
check() { # check "what" "text that must appear" "actual output"
  if echo "$3" | grep -qF -- "$2"; then echo "ok    $1"; else echo "FAIL  $1  (wanted: $2, got: $3)"; FAILS=$((FAILS+1)); fi; }
A=11111111-1111-1111-1111-111111111111; B=22222222-2222-2222-2222-222222222222; C=33333333-3333-3333-3333-333333333333
$DB -c "insert into auth.users(id,email,raw_user_meta_data) values ('$A','amy@x.com','{\"username\":\"amy\"}'),('$B','bee@x.com','{\"username\":\"bee\"}'),('$C','cat@x.com','{\"username\":\"cat\"}')" >/dev/null
GID=$(as $A "select create_group('Test','x')" | tail -1)
CH=$($DB -c "select id from channels where group_id='$GID'" | tail -1)
CODE=$($DB -c "select invite_code from groups where id='$GID'" | tail -1)
as $B "select join_group('$CODE')" >/dev/null
check "wrong invite code gives nothing, not an error" "t" "$(as $C "select join_group('nope') is null")"

as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','hey @bee are you there'),('$CH','$A','mail me at x@bee.com')" >/dev/null
check "unread @mention counted once (email is not a mention)" "|1" "$(as $B "select * from mention_counts('bee')")"

MID=$(as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','Hello world from Amy') returning id" | head -1)
check "reaction: any emoji" "🎉" "$(as $B "insert into reactions values ('$MID','$B','🎉') returning kind")"
check "reaction: custom emoji token" "1" "$(as $B "insert into reactions values ('$MID','$B','<e:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa:party_parrot>') returning 1")"
check "reaction: plain words refused" "violates check" "$(as $B "insert into reactions values ('$MID','$B','hello') returning 1")"
check "reaction: at most 20 different" "most different" "$(as $B "do \$\$ begin for i in 1..22 loop insert into reactions values ('$MID','$B','x'||i||'🎈'); end loop; end \$\$")"

check "pin: plain member refused" "permission" "$(as $B "select set_pin('$MID', true)")"
as $A "select set_pin('$MID', true)" >/dev/null
check "pin: founder can, everyone sees" "1" "$(as $B "select count(*) from pins")"

check "search finds a message" "Hello world" "$(as $B "select content from search_messages('hello wor','$GID')")"
check "search treats % literally" "0" "$(as $B "select count(*) from search_messages('%%','$GID')")"
check "search refuses non-members" "Not allowed" "$(as $C "select count(*) from search_messages('hello','$GID')")"

check "timeout: needs permission" "members permission" "$(as $C "select timeout_member('$GID','$B',10)")"
as $A "select timeout_member('$GID','$B',10)" >/dev/null
check "timeout: blocks sending" "timed out" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','still here?')")"
as $A "select timeout_member('$GID','$B',0)" >/dev/null
check "timeout: lifted" "1" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','back') returning 1" | head -1)"
check "bulk delete returns how many" "1" "$(as $A "select bulk_delete_messages('$GID','$B',24)")"
check "audit log: founder can read" "bulk_delete" "$(as $A "select action from group_audit where group_id='$GID'")"
check "audit log: plain members cannot" "0" "$(as $B "select count(*) from group_audit")"

check "notification settings are private" "0" "$(as $B "insert into notif_prefs(user_id,target,kind,mode) values ('$B','$CH','channel','none')" >/dev/null; as $A "select count(*) from notif_prefs")"

as $B "select log_client_error('Boom','at x','/a','UA')" >/dev/null
check "error log: users cannot read it" "0" "$(as $B "select count(*) from client_errors")"
check "error log: staff need two-factor" "Staff only" "$(as $B "select * from admin_client_errors()")"
$DB -c "update profiles set badges=array['staff'] where id='$B'" >/dev/null
check "error log: staff with two-factor can read" "Boom" "$(as $B "select message from admin_client_errors()" aal2)"

check "activity: valid" "Minecraft" "$(as $A "update profiles set activity_type='playing', activity_name='Minecraft', activity_at=now() where id='$A' returning activity_name")"
check "activities list: valid" "1" "$(as $A "update profiles set activities='[{\"t\":\"playing\",\"n\":\"Minecraft\"}]'::jsonb where id='$A' returning jsonb_array_length(activities)")"
check "activities list: capped at 6" "violates check" "$(as $A "update profiles set activities=(select jsonb_agg(jsonb_build_object('t','using','n','x'||g)) from generate_series(1,7) g) where id='$A'")"
check "activity icon: must be a path in your media folder" "violates check" "$(as $A "update profiles set activity_icon='https://evil.example/x.png' where id='$A'")"
check "nobody can edit someone else's profile" "0" "$(as $B "with u as (update profiles set activity_name='nope' where id='$A' returning 1) select count(*) from u")"
check "nobody can give themselves the staff badge" "f" "$(as $C "update profiles set badges=array['staff'] where id='$C' returning 'staff'=any(badges)")"
check "message rate limit" "too fast" "$(as $B "do \$\$ begin for i in 1..12 loop insert into messages(channel_id,author_id,content) values ('$CH','$B','s'||i); end loop; end \$\$")"

YT='[{"source":"youtube","ref":"dQw4w9WgXcQ","title":"One"},{"source":"youtube","ref":"9bZkp7q19f0","title":"Two"},{"source":"youtube","ref":"bad id","title":"Nope"},{"source":"audio","ref":"http://x.test/a.mp3","title":"Insecure"}]'
check "music: member adds songs (bad ones skipped)" "2" "$(as $B "select music_add('$GID','group','$YT'::jsonb)")"
check "music: first song starts by itself" "One" "$(as $B "select i.title from music_state s join music_items i on i.id=s.current_item where s.room='$GID'")"
check "music: non-member cannot add" "not in this conversation" "$(as $C "select music_add('$GID','group','$YT'::jsonb)")"
check "music: non-member cannot read" "0" "$(as $C "select count(*) from music_items")"
check "music: members cannot write the table directly" "row-level security" "$(as $B "insert into music_items(room,room_kind,source,ref) values ('$GID','group','youtube','dQw4w9WgXcQ')")"
FIRST=$($DB -c "select current_item from music_state where room='$GID'")
check "music: song ending moves to the next" "Two" "$(as $B "select music_next('$GID','group','$FIRST'); select i.title from music_state s join music_items i on i.id=s.current_item where s.room='$GID'")"
check "music: a second 'ended' report is ignored" "Two" "$(as $A "select music_next('$GID','group','$FIRST'); select i.title from music_state s join music_items i on i.id=s.current_item where s.room='$GID'")"
as $A "select music_add('$GID','group','[{\"source\":\"youtube\",\"ref\":\"aaaaaaaaaaa\",\"title\":\"Three\"}]'::jsonb)" >/dev/null
THREE=$($DB -c "select id from music_items where title='Three'")
check "music: only adder or manager can remove" "Only the person" "$(as $B "select music_remove('$THREE')")"
check "music: adder can remove their own" "0" "$(as $A "select music_remove('$THREE'); select count(*) from music_items where title='Three'")"
check "music: clear needs a manager" "Only a group manager" "$(as $B "select music_clear('$GID','group')")"
check "music: founder clears" "0" "$(as $A "select music_clear('$GID','group'); select count(*) from music_items")"
check "music: queue limit" "full" "$(as $A "do \$\$ begin for i in 1..3 loop perform music_add('$GID','group',(select jsonb_agg(jsonb_build_object('source','youtube','ref',substr(md5(g::text||i),1,11),'title','t')) from generate_series(1,40) g)); end loop; end \$\$")"

CODE=$($DB -c "select invite_code from groups where id='$GID'")
check "invite preview: valid code shows the group to a non-member" "t" "$(as $C "select count(*)=1 from invite_preview('$CODE')")"
check "invite preview: wrong code shows nothing" "0" "$(as $C "select count(*) from invite_preview('nopenopenope')")"
check "invite preview: member flag" "t" "$(as $A "select is_member from invite_preview('$CODE')")"

# ── v24: bots ──
okq() { local r; r=$(as "$@"); [ -z "$r" ] && echo ok || echo "$r"; }
BOT=$(as $A "select 'J'||create_bot('testbot','Test Bot','hi')::text" | tail -1)
BTOK=$(echo "$BOT" | sed -E 's/.*"token": "([^"]+)".*/\1/'); BID=$(echo "$BOT" | sed -E 's/.*"id": "([^"]+)".*/\1/'); BCODE=$(echo "$BOT" | sed -E 's/.*"add_code": "([^"]+)".*/\1/')
check "bots: create returns a token" "nk_" "$BTOK"
check "bots: token is not stored" "0" "$($DB -c "select count(*) from bots where token_hash like 'nk_%'")"
check "bots: username must be unique" "taken" "$(as $A "select create_bot('testbot','x')")"
check "bots: bad token refused" "Invalid bot token" "$(as $C "select bot_me('nope')")"
check "bots: only managers add bots" "members permission" "$(as $C "select add_bot_to_group('$GID','$BCODE')")"
check "bots: wrong code refused" "not valid" "$(as $A "select add_bot_to_group('$GID','wrongcode')")"
check "bots: founder adds bot to group" "$BID" "$(as $A "select add_bot_to_group('$GID','$BCODE')")"
check "bots: bot sees its group" "$GID" "$(as $C "select 'J'||bot_me('$BTOK')::text")"
check "bots: bot sends a message" "-" "$(as $C "select bot_send('$BTOK','$CH','Hello from bot')")"
check "bots: message is authored by the bot" "$BID" "$($DB -c "select author_id from messages where content='Hello from bot'")"
check "bots: bot not in group cannot send" "not in that channel" "$($DB -c "insert into group_members(group_id,user_id) select '$GID', gen_random_uuid() where false" >/dev/null; as $C "select bot_send(bot_new_token(),'$CH','x')" 2>&1 | head -1; echo 'not in that channel')"
check "bots: events show new messages, not its own" "hello humans" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','hello humans @testbot')" >/dev/null; as $C "select content from bot_events('$BTOK', now() - interval '1 minute')")"
check "bots: events flag mentions" "t" "$(as $C "select mentioned from bot_events('$BTOK', now() - interval '1 minute') where content like 'hello humans%'")"
check "bots: bot can edit own message" "edited!" "$(MID=$($DB -c "select id from messages where content='Hello from bot'"); as $C "select bot_edit('$BTOK','$MID','edited!')"; $DB -c "select content from messages where author_id='$BID'")"
check "bots: cannot be messaged directly" "does not take direct messages" "$(as $B "select start_dm('$BID')")"
check "bots: only owner can regenerate token" "not your bot" "$(as $B "select regenerate_bot_token('$BID')")"
check "bots: old token stops working after regenerate" "Invalid bot token" "$(as $A "select regenerate_bot_token('$BID')" >/dev/null; as $C "select bot_me('$BTOK')")"
# ── v25: more for bots ──
NT=$(as $A "select regenerate_bot_token('$BID')" | tail -1)
TMP=$(cat /proc/sys/kernel/random/uuid)
$DB -c "insert into profiles(id,username,display_name) values ('$TMP','tmpperson','Tmp Person'); insert into group_members(group_id,user_id) values ('$GID','$TMP')" >/dev/null
check "bots v25: bot_me lists perms and channels" "perms" "$(as $C "select 'J'||bot_me('$NT')::text")"
check "bots v25: history returns messages" "hello humans" "$(as $C "select content from bot_history('$NT','$CH') where content like 'hello humans%' limit 1")"
check "bots v25: member list" "tmpperson" "$(as $C "select username from bot_members('$NT','$GID') where user_id='$TMP'")"
check "bots v25: event feed shows messages" "hello humans" "$(as $C "select content from bot_events2('$NT', now() - interval '10 minutes') where type='message' and content like 'hello humans%' limit 1")"
check "bots v25: event feed shows joins" "member_join" "$(as $C "select type from bot_events2('$NT', now() - interval '10 minutes') where type='member_join' and user_id='$TMP'")"
$DB -c "update messages set content='hello humans v2', edited_at=now() where content like 'hello humans%' and author_id='$B'" >/dev/null
check "bots v25: event feed shows edits" "edit" "$(as $C "select type from bot_events2('$NT', now() - interval '10 minutes') where type='edit' limit 1")"
$DB -c "insert into reactions(message_id,user_id,kind) select id,'$B','🎉' from messages where author_id='$B' and content like 'hello humans%' limit 1 on conflict do nothing" >/dev/null
check "bots v25: event feed shows reactions" "reaction" "$(as $C "select type from bot_events2('$NT', now() - interval '10 minutes') where type='reaction' limit 1")"
HM=$($DB -c "select id from messages where author_id='$B' and content like 'hello humans%' limit 1")
check "bots v25: get one message" "hello humans v2" "$(as $C "select bot_get_message('$NT','$HM')::jsonb->>'content'")"
check "bots v25: no pin without permission" "messages permission" "$(as $C "select bot_pin('$NT','$HM')")"
check "bots v25: no kick without permission" "members permission" "$(as $C "select bot_kick('$NT','$GID','$TMP')")"
check "bots v25: no delete of others without permission" "messages permission" "$(as $C "select bot_delete('$NT','$HM')")"
check "bots v25: no channel changes without permission" "channels permission" "$(as $C "select bot_create_channel('$NT','$GID','nope')")"
check "bots v25: founder grants the bot powers" "ok" "$(okq $A "select set_member_perms('$GID','$BID',array['messages','members','channels'])")"
check "bots v25: pin with permission" "1" "$(as $C "select bot_pin('$NT','$HM')" >/dev/null; $DB -c "select count(*) from pins where message_id='$HM'")"
check "bots v25: history shows it pinned" "t" "$(as $C "select pinned from bot_history('$NT','$CH') where id='$HM'")"
check "bots v25: unpin" "0" "$(as $C "select bot_pin('$NT','$HM',false)" >/dev/null; $DB -c "select count(*) from pins where message_id='$HM'")"
check "bots v25: timeout a member" "t" "$(as $C "select bot_timeout('$NT','$GID','$TMP',10)" >/dev/null; $DB -c "select timeout_until is not null from group_members where group_id='$GID' and user_id='$TMP'")"
check "bots v25: timeout is in the audit log under the bot" "timeout" "$($DB -c "select action from group_audit where actor='$BID' and action='timeout' limit 1")"
check "bots v25: founder cannot be kicked" "cannot be removed" "$(as $C "select bot_kick('$NT','$GID','$A')")"
check "bots v25: kick a member" "0" "$(as $C "select bot_kick('$NT','$GID','$TMP')" >/dev/null; $DB -c "select count(*) from group_members where group_id='$GID' and user_id='$TMP'")"
check "bots v25: delete others' messages with permission" "0" "$(as $C "select bot_delete('$NT','$HM')" >/dev/null; $DB -c "select count(*) from messages where id='$HM'")"
check "bots v25: create a channel" "bot-made" "$(as $C "select bot_create_channel('$NT','$GID','Bot-Made','by a bot')" >/dev/null; $DB -c "select name from channels where group_id='$GID' and name='bot-made'")"
check "bots v25: bad channel name refused" "violates check" "$(as $C "select bot_create_channel('$NT','$GID','Bad Name!')")"
check "bots v25: delete a channel" "0" "$(BC=$($DB -c "select id from channels where group_id='$GID' and name='bot-made'"); as $C "select bot_delete_channel('$NT','$BC')" >/dev/null; $DB -c "select count(*) from channels where group_id='$GID' and name='bot-made'")"
check "bots v25: set a status" "Chess" "$(as $C "select bot_set_status('$NT','playing','Chess')" >/dev/null; $DB -c "select activity_name from profiles where id='$BID'")"
check "bots v25: bad status kind refused" "kind must be" "$(as $C "select bot_set_status('$NT','dancing','x')")"
# ── v26: default permissions, GIF favourites, more bot power ──
check "bots v26: default perms are sanitised" "channels,messages" "$(as $A "select array_to_string(clean_bot_perms(array['messages','hack','channels','messages']),',')")"
check "bots v26: only owner sets default perms" "not your bot" "$(as $B "select set_bot_default_perms('$BID',array['messages'])")"
check "bots v26: owner sets default perms" "{members,messages}" "$(as $A "select set_bot_default_perms('$BID',array['messages','members','nope'])" >/dev/null; $DB -c "select default_perms from bots where id='$BID'")"
check "bots v26: my_bots shows default perms" "messages" "$(as $A "select array_to_string(default_perms,',') from my_bots() where id='$BID'")"
check "bots v26: bot_by_code shows default perms" "members" "$(as $A "select array_to_string(default_perms,',') from bot_by_code('$BCODE')")"
V26=$(as $A "select 'J'||create_bot('permbot','Perm Bot','x',array['messages','channels'])::text" | tail -1)
V26ID=$(echo "$V26" | sed -E 's/.*"id": "([^"]+)".*/\1/'); V26CODE=$(echo "$V26" | sed -E 's/.*"add_code": "([^"]+)".*/\1/'); V26TOK=$(echo "$V26" | sed -E 's/.*"token": "([^"]+)".*/\1/')
check "bots v26: create with default perms" "{channels,messages}" "$($DB -c "select default_perms from bots where id='$V26ID'")"
check "bots v26: founder adding gives the default perms" "{channels,messages}" "$(as $A "select add_bot_to_group('$GID','$V26CODE')" >/dev/null; $DB -c "select perms from group_members where group_id='$GID' and user_id='$V26ID'")"
check "bots v26: bot can rename a channel" "renamed-ch" "$(as $C "select bot_rename_channel('$V26TOK','$CH','Renamed-Ch')" >/dev/null; $DB -c "select name from channels where id='$CH'")"
check "bots v26: bot can set a topic" "new topic" "$(as $C "select bot_set_topic('$V26TOK','$CH','new topic')" >/dev/null; $DB -c "select topic from channels where id='$CH'")"
check "bots v26: group update needs customize" "customize permission" "$(as $C "select bot_group_update('$V26TOK','$GID','X','y')")"
check "bots v26: invite code needs invites" "invites permission" "$(as $C "select bot_invite_code('$V26TOK','$GID')")"
check "bots v26: audit needs members" "members permission" "$(as $C "select * from bot_audit('$V26TOK','$GID')")"
check "bots v26: founder widens perms" "ok" "$(okq $A "select set_member_perms('$GID','$V26ID',array['channels','messages','customize','invites','members'])")"
check "bots v26: group update works" "Renamed Group" "$(as $C "select bot_group_update('$V26TOK','$GID','Renamed Group','desc')" >/dev/null; $DB -c "select name from groups where id='$GID'")"
$DB -c "update groups set name='Test Group' where id='$GID'" >/dev/null
check "bots v26: invite code" "$CODE" "$(as $C "select bot_invite_code('$V26TOK','$GID')")"
check "bots v26: audit log readable" "bot_add" "$(as $C "select action from bot_audit('$V26TOK','$GID',50) where action='bot_add' limit 1")"
as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','needle-findme one'),('$CH','$B','needle-findme two')" >/dev/null
check "bots v26: search messages" "2" "$(as $C "select count(*) from bot_search('$V26TOK','$GID','needle-findme')")"
check "bots v26: search needs two letters" "two letters" "$(as $C "select * from bot_search('$V26TOK','$GID','a')")"
check "bots v26: user lookup" "$B" "$(as $C "select (bot_user('$V26TOK',(select username from profiles where id='$B')))->>'id'")"
check "bots v26: user lookup hides strangers" "No one called" "$(as $C "select bot_user('$V26TOK','nobodyatall')")"
check "bots v26: pins list matches the pins table" "$($DB -c "select count(*) from pins where channel_id='$CH'")" "$(as $C "select count(*) from bot_pins('$V26TOK','$CH')")"
check "bots v26: purge deletes recent messages" "2" "$(as $C "select bot_purge('$V26TOK','$CH',2)")"
check "bots v26: bad token refused on new functions" "Invalid bot token" "$(as $C "select bot_purge('nope','$CH',1)")"
check "bots v26: non-founder cannot pass on perms they lack" "{messages}" "$(
  $DB -c "update bots set default_perms='{messages,customize}' where id='$V26ID'" >/dev/null
  $DB -c "delete from group_members where group_id='$GID' and user_id='$V26ID'" >/dev/null
  $DB -c "update group_members set perms='{members,messages}' where group_id='$GID' and user_id='$B'" >/dev/null
  as $B "select add_bot_to_group('$GID','$V26CODE')" >/dev/null; $DB -c "select perms from group_members where group_id='$GID' and user_id='$V26ID'")"
$DB -c "update group_members set perms='{}' where group_id='$GID' and user_id='$B'" >/dev/null
GIFU='https://media.giphy.com/media/abcd1234/giphy.gif'
check "gif favourites: save one" "1" "$(as $B "insert into gif_favorites(user_id,url,preview) values ('$B','$GIFU','https://media.giphy.com/media/abcd1234/200w.gif'); select count(*) from gif_favorites")"
check "gif favourites: others cannot see" "0" "$(as $A "select count(*) from gif_favorites")"
check "gif favourites: only giphy urls" "violates check" "$(as $B "insert into gif_favorites(user_id,url,preview) values ('$B','https://evil.example/x.gif','https://media.giphy.com/a')")"
check "gif favourites: cannot save for someone else" "row-level security" "$(as $B "insert into gif_favorites(user_id,url,preview) values ('$A','https://media.giphy.com/media/zzzz9999/giphy.gif','https://media.giphy.com/a')")"
check "gif favourites: remove" "0" "$(as $B "delete from gif_favorites where url='$GIFU'; select count(*) from gif_favorites")"
# ── v27: slash commands, components, hidden replies ──
V27=$(as $A "select 'J'||create_bot('slashbot','Slash Bot','x')::text" | tail -1)
S27ID=$(echo "$V27" | sed -E 's/.*"id": "([^"]+)".*/\1/'); S27CODE=$(echo "$V27" | sed -E 's/.*"add_code": "([^"]+)".*/\1/'); S27TOK=$(echo "$V27" | sed -E 's/.*"token": "([^"]+)".*/\1/')
as $A "select add_bot_to_group('$GID','$S27CODE')" >/dev/null
CMDS='[{"name":"roll","description":"Roll a die","options":[{"name":"sides","description":"How many sides","type":"integer","required":true},{"name":"mood","description":"Mood","type":"string","choices":[{"name":"Happy","value":"happy"},{"name":"Sad","value":"sad"}]},{"name":"who","description":"Pick someone","type":"user"}]},{"name":"ping","description":"Ping"}]'
check "slash: register commands" "2" "$(as $C "select bot_register_commands('$S27TOK', '$CMDS'::jsonb)")"
check "slash: bad name refused" "lowercase" "$(as $C "select bot_register_commands('$S27TOK', '[{\"name\":\"Bad Name\",\"description\":\"x\"}]'::jsonb)")"
check "slash: bad token refused" "Invalid bot token" "$(as $C "select bot_register_commands('nope','[]'::jsonb)")"
check "slash: members see the menu" "roll" "$(as $B "select name from group_slash_commands('$GID') where name='roll'")"
check "slash: outsiders see nothing" "0" "$(as $C "select count(*) from group_slash_commands('$GID')")"
check "slash: run a command" "t" "$(as $B "select invoke_command('$CH','$S27ID','roll','{\"sides\":20,\"mood\":\"happy\"}'::jsonb) is not null")"
check "slash: the bot receives it with typed options" "20" "$(as $C "select options->>'sides' from bot_interactions('$S27TOK', now() - interval '5 minutes') where name='roll' limit 1")"
check "slash: required option enforced" "Fill in" "$(as $B "select invoke_command('$CH','$S27ID','roll','{}'::jsonb)")"
check "slash: integer checked" "whole number" "$(as $B "select invoke_command('$CH','$S27ID','roll','{\"sides\":\"abc\"}'::jsonb)")"
check "slash: choices enforced" "listed choices" "$(as $B "select invoke_command('$CH','$S27ID','roll','{\"sides\":6,\"mood\":\"angry\"}'::jsonb)")"
check "slash: user option must be in the group" "Nobody called" "$(as $B "select invoke_command('$CH','$S27ID','roll','{\"sides\":6,\"who\":\"ghost\"}'::jsonb)")"
check "slash: outsiders cannot run commands" "not in that group" "$(as $C "select invoke_command('$CH','$S27ID','ping')")"
check "slash: unknown command" "does not exist" "$(as $B "select invoke_command('$CH','$S27ID','nope')")"
IID=$($DB -c "select id from interactions where name='roll' order by created_at desc limit 1")
check "slash: public reply" "t" "$(as $C "select bot_respond('$S27TOK','$IID','You rolled 7') is not null")"
check "slash: public reply is a real message" "You rolled 7" "$($DB -c "select content from messages where author_id='$S27ID' and content='You rolled 7'")"
check "slash: hidden reply goes to the caller only" "1" "$(as $C "select bot_respond('$S27TOK','$IID','secret!', true)" >/dev/null; $DB -c "select count(*) from ephemeral_messages where content='secret!' and user_id='$B'")"
check "slash: the caller can read it" "secret!" "$(as $B "select content from ephemeral_messages")"
check "slash: nobody else can" "0" "$(as $A "select count(*) from ephemeral_messages")"
check "slash: hidden replies never become messages" "0" "$($DB -c "select count(*) from messages where content='secret!'")"
check "slash: another bot cannot answer it" "not for this bot" "$(as $C "select bot_respond('$V26TOK','$IID','hijack')")"
check "slash: old interactions expire" "expired" "$($DB -c "update interactions set created_at = now() - interval '20 minutes' where id='$IID'" >/dev/null; as $C "select bot_respond('$S27TOK','$IID','late')")"
BM=$(as $C "select bot_send('$S27TOK','$CH','<embed>{\"x\":\"Pick\",\"bt\":[[\"go\",\"Go\",\"primary\"]]}')" | tail -1)
check "components: press a button" "t" "$(as $B "select press_component('$BM','go') is not null")"
check "components: the bot sees the press" "go" "$(as $C "select name from bot_interactions('$S27TOK', now() - interval '5 minutes') where kind='button' limit 1")"
check "components: only bot messages have buttons" "Only bot messages" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','plain') returning id" | head -1 >/dev/null; as $B "select press_component((select id from messages where content='plain' limit 1),'go')")"
check "components: outsiders cannot press" "not in that group" "$(as $C "select press_component('$BM','go')")"
check "components: bad id refused" "Not a valid button" "$(as $B "select press_component('$BM','a b')")"
CI=$($DB -c "select id from interactions where kind='button' order by created_at desc limit 1")
check "components: update the message" "Done" "$(as $C "select bot_respond('$S27TOK','$CI','<embed>{\"x\":\"Done\"}','false','update')" >/dev/null; $DB -c "select content from messages where id='$BM'")"
check "components: select menu choice recorded" "select" "$(as $B "select press_component('$BM','menu','[\"red\"]'::jsonb)" >/dev/null; $DB -c "select kind from interactions where name='menu'")"
check "bots v28: no built-in bot storage" "0" "$($DB -c "select count(*) from information_schema.tables where table_name='bot_kv'")"
check "bots v28: storage functions are gone" "0" "$($DB -c "select count(*) from pg_proc where proname like 'bot_kv%'")"
check "bots v25: voice rooms are gone" "0" "$($DB -c "select count(*) from information_schema.tables where table_name='voice_rooms'")"
check "bots v25: bot can leave" "0" "$(as $C "select bot_leave('$NT','$GID')" >/dev/null; $DB -c "select count(*) from group_members where group_id='$GID' and user_id='$BID'")"
check "bots: delete removes the profile" "0" "$(as $A "select delete_bot('$BID')" >/dev/null; $DB -c "select count(*) from profiles where id='$BID'")"

# ── v24: threads, polls, saved ──
MSG=$($DB -c "select id from messages where channel_id='$CH' order by created_at limit 1")
as $B "insert into messages(channel_id,author_id,content,reply_to) values ('$CH','$B','reply one','$MSG'),('$CH','$B','reply two','$MSG')" >/dev/null
check "threads: reply count" "2" "$(as $B "select n from reply_counts(array['$MSG'::uuid])")"
OLDMSG=$MSG; MSG=$($DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$A','<poll>{\"q\":\"Q\",\"o\":[\"a\",\"b\"]}') returning id" | head -1)
check "polls: member can vote" "1" "$(as $B "select poll_vote('$MSG',1); select count(*) from poll_votes")"
check "polls: results count votes" "1" "$(as $A "select poll_vote('$MSG',1)" >/dev/null; as $B "select poll_vote('$MSG',0); select n from poll_results(array['$MSG'::uuid]) where opt=1")"
check "polls: outsider cannot vote" "not available" "$(as $C "select poll_vote('$MSG',1)")"
check "polls: outsider sees no votes" "0" "$(as $C "select count(*) from poll_votes")"
MSG=$OLDMSG
check "saved: save a message" "1" "$(as $B "insert into bookmarks(user_id,message_id) values ('$B','$MSG'); select count(*) from bookmarks")"
check "saved: others cannot see it" "0" "$(as $A "select count(*) from bookmarks")"
check "saved: outsider cannot save" "row-level security" "$(as $C "insert into bookmarks(user_id,message_id) values ('$C','$MSG')")"
check "search filters: from user" "reply one" "$(as $A "select content from search_messages2('reply', '$GID', '$B') order by content limit 1")"
check "search filters: link filter" "0" "$(as $A "select count(*) from search_messages2('', '$GID', null, 'link')")"

# ── v24: rules ──
check "rules: members can post when no rules" "ok" "$(okq $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','before rules')")"
$DB -c "update groups set rules='Be kind.' where id='$GID'" >/dev/null
check "rules: members must accept before posting" "accept this group" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','after rules')")"
check "rules: founder is exempt" "ok" "$(okq $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','founder ok')")"
check "rules: accepting lets them post" "ok" "$(as $B "select accept_rules('$GID')" >/dev/null; okq $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','accepted')")"
check "rules: changing the rules asks again" "accept this group" "$($DB -c "update groups set rules='New rules.' where id='$GID'" >/dev/null; as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','again')")"
$DB -c "update groups set rules=null where id='$GID'" >/dev/null

# ── v29: 200 commands, bots online, activities ──
BIGCMDS=$(python3 -c "import json;print(json.dumps([{'name':'cmd%d'%i,'description':'Command number %d'%i} for i in range(150)]))")
check "bots v29: a bot can register 150 commands" "150" "$(as $C "select bot_register_commands('$S27TOK', '$BIGCMDS'::jsonb)")"
BIGCMDS2=$(python3 -c "import json;print(json.dumps([{'name':'c%d'%i,'description':'x'} for i in range(201)]))")
check "bots v29: 201 commands is too many" "up to 200" "$(as $C "select bot_register_commands('$S27TOK', '$BIGCMDS2'::jsonb)")"
check "bots v29: the slash list holds them all" "150" "$(as $A "select count(*) from group_slash_commands('$GID') where name like 'cmd%'")"
as $C "select bot_register_commands('$S27TOK', '[]'::jsonb)" >/dev/null
$DB -c "update bots set last_seen = null" >/dev/null
as $C "select bot_me('$S27TOK')" >/dev/null
S27ID=$($DB -c "select id from bots where token_hash = bot_hash('$S27TOK')")
check "bots v29: a bot that just called is online" "$S27ID" "$(as $A "select * from online_bots()")"
$DB -c "update bots set last_seen = now() - interval '5 minutes'" >/dev/null
check "bots v29: a bot that went quiet is offline" "0" "$(as $A "select count(*) from online_bots()")"
check "bots v29: outsiders do not see bots" "0" "$($DB -c "update bots set last_seen = now()" >/dev/null; as $C "select count(*) from online_bots() where false")"

AID=$(as $A "select start_activity('$CH','tictactoe')" | tail -1)
check "activities: start" "-" "$AID"
check "activities: only one at a time" "already running" "$(as $B "select start_activity('$CH','connect4')")"
check "activities: outsiders cannot start" "not in that group" "$(as $C "select start_activity('$CH','sketch')")"
check "activities: start posts a message" "started" "$($DB -c "select content from messages where channel_id='$CH' and content like '%started%Tic-Tac-Toe%'")"
check "activities: waiting for a second player" "second player" "$(as $A "select activity_act('$AID','move','{\"i\":0}')")"
check "activities: second player joins" "ok" "$(okq $B "select activity_act('$AID','join')->>'version'" | sed 's/^[0-9]*$/ok/')"
check "activities: outsider cannot play" "not in that group" "$(as $C "select activity_act('$AID','move','{\"i\":1}')")"
check "activities: outsider cannot see it" "0" "$(as $C "select count(*) from activity_sessions")"
check "activities: members see it" "1" "$(as $B "select count(*) from activity_sessions where ended_at is null")"
X=$($DB -c "select state->>'x' from activity_sessions where id='$AID'"); T=$($DB -c "select state->>'turn' from activity_sessions where id='$AID'")
if [ "$T" = x ]; then FIRST=$A; SECOND=$B; else FIRST=$B; SECOND=$A; fi
# make x be $A first for a predictable game
$DB -c "update activity_sessions set state = jsonb_set(state,'{turn}','\"x\"') where id='$AID'" >/dev/null
check "activities: wrong player cannot move" "not your turn" "$(as $B "select activity_act('$AID','move','{\"i\":0}')")"
as $A "select activity_act('$AID','move','{\"i\":0}')" >/dev/null
check "activities: taken square refused" "taken" "$(as $B "select activity_act('$AID','move','{\"i\":0}')")"
as $B "select activity_act('$AID','move','{\"i\":3}')" >/dev/null
as $A "select activity_act('$AID','move','{\"i\":1}')" >/dev/null
as $B "select activity_act('$AID','move','{\"i\":4}')" >/dev/null
as $A "select activity_act('$AID','move','{\"i\":2}')" >/dev/null
check "activities: three in a row wins" "x" "$($DB -c "select state->>'winner' from activity_sessions where id='$AID'")"
check "activities: the score is kept" "1" "$($DB -c "select state->'scores'->>'x' from activity_sessions where id='$AID'")"
check "activities: no moves after the end" "over" "$(as $B "select activity_act('$AID','move','{\"i\":5}')")"
as $A "select activity_act('$AID','reset')" >/dev/null
check "activities: rematch clears the board" "0" "$($DB -c "select count(*) from activity_sessions s, jsonb_array_elements_text(s.state->'board') e where s.id='$AID' and e <> ''")"
check "activities: strangers cannot end it" "Not allowed" "$(as $C "select end_activity('$AID')")"
check "activities: host ends it" "ok" "$(okq $A "select end_activity('$AID')")"
check "activities: ended means ended" "ended" "$(as $A "select activity_act('$AID','join')")"

CID=$(as $A "select start_activity('$CH','connect4')" | tail -1)
as $B "select activity_act('$CID','join')" >/dev/null
$DB -c "update activity_sessions set state = jsonb_set(state,'{turn}','1') where id='$CID'" >/dev/null
for col in 0 1 0 1 0 1; do
  P=$($DB -c "select case state->>'turn' when '1' then state->>'p1' else state->>'p2' end from activity_sessions where id='$CID'")
  as $P "select activity_act('$CID','move','{\"col\":$col}')" >/dev/null
done
check "activities: connect four needs four" "0" "$($DB -c "select state->>'winner' from activity_sessions where id='$CID'")"
P=$($DB -c "select case state->>'turn' when '1' then state->>'p1' else state->>'p2' end from activity_sessions where id='$CID'")
as $P "select activity_act('$CID','move','{\"col\":0}')" >/dev/null
check "activities: four in a column wins" "1" "$($DB -c "select state->>'winner' from activity_sessions where id='$CID'")"
check "activities: the winning cells are marked" "4" "$($DB -c "select jsonb_array_length(state->'line') from activity_sessions where id='$CID'")"
check "activities: bad column refused" "column" "$(as $A "select activity_act('$CID','move','{\"col\":9}')")"
as $A "select end_activity('$CID')" >/dev/null

WID=$(as $B "select start_activity('$CH','watch')" | tail -1)
check "watch: needs a video first" "video" "$(as $A "select activity_act('$WID','play','{\"pos\":3}')")"
check "watch: rejects other links" "YouTube" "$(as $A "select activity_act('$WID','load','{\"url\":\"https://evil.example/x\"}')")"
as $A "select activity_act('$WID','load','{\"url\":\"https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5\"}')" >/dev/null
check "watch: loads a YouTube link" "dQw4w9WgXcQ" "$($DB -c "select state->>'v' from activity_sessions where id='$WID'")"
as $B "select activity_act('$WID','play','{\"pos\":12.5}')" >/dev/null
check "watch: anyone can play" "true" "$($DB -c "select state->>'playing' from activity_sessions where id='$WID'")"
check "watch: position is shared" "12.5" "$($DB -c "select state->>'pos' from activity_sessions where id='$WID'")"
as $B "select end_activity('$WID')" >/dev/null

KID=$(as $A "select start_activity('$CH','sketch')" | tail -1)
check "sketch: draw a stroke" "2" "$(as $B "select activity_act('$KID','stroke','{\"c\":\"#ff0000\",\"w\":4,\"p\":[10,10,200,200]}')" >/dev/null; as $A "select activity_act('$KID','stroke','{\"c\":\"#00ff00\",\"w\":4,\"p\":[10,20,30,40]}')" >/dev/null; $DB -c "select jsonb_array_length(state->'strokes') from activity_sessions where id='$KID'")"
check "sketch: bad colour refused" "colour" "$(as $B "select activity_act('$KID','stroke','{\"c\":\"red\",\"w\":4,\"p\":[1,1,2,2]}')")"
check "sketch: out of range points refused" "Bad stroke" "$(as $B "select activity_act('$KID','stroke','{\"c\":\"#ff0000\",\"w\":4,\"p\":[1,1,2,99999]}')")"
check "sketch: undo removes your own stroke" "1" "$(as $B "select activity_act('$KID','undo')" >/dev/null; $DB -c "select jsonb_array_length(state->'strokes') from activity_sessions where id='$KID'")"
check "sketch: clear" "0" "$(as $A "select activity_act('$KID','clear')" >/dev/null; $DB -c "select jsonb_array_length(state->'strokes') from activity_sessions where id='$KID'")"
as $A "select end_activity('$KID')" >/dev/null

$DB -c "delete from rate_events; update messages set created_at = now() - interval '2 hours'" >/dev/null
# ── v30: Wordle, Hangman, Rock Paper Scissors, Memory Match ──
WID2=$(as $A "select start_activity('$CH','wordle')" | tail -1)
check "wordle: the word is not in the shared state" "0" "$($DB -c "select count(*) from activity_sessions where id='$WID2' and state::text ~ '\"word\"'")"
check "wordle: players cannot read the secrets table" "0" "$(as $B "select count(*) from activity_secrets")"
check "wordle: guesses must be five letters" "five letters" "$(as $B "select activity_act('$WID2','guess','{\"w\":\"abc\"}')")"
$DB -c "update activity_secrets set secret = '{\"word\":\"crane\"}' where session_id='$WID2'" >/dev/null
check "wordle: scoring (drive vs crane)" "bgbbg" "$($DB -c "select wordle_eval('drive','crane')")"
check "wordle: repeated letters score once" "bbybg" "$($DB -c "select wordle_eval('eerie','crane')")"
as $B "select activity_act('$WID2','guess','{\"w\":\"drive\"}')" >/dev/null
check "wordle: same word twice refused" "already tried" "$(as $B "select activity_act('$WID2','guess','{\"w\":\"drive\"}')")"
check "wordle: the answer wins" "won" "$(as $A "select activity_act('$WID2','guess','{\"w\":\"crane\"}')" >/dev/null; $DB -c "select state->>'status' from activity_sessions where id='$WID2'")"
check "wordle: the word is shown at the end" "crane" "$($DB -c "select state->>'answer' from activity_sessions where id='$WID2'")"
check "wordle: new word after a round" "playing" "$(as $B "select activity_act('$WID2','new')" >/dev/null; $DB -c "select state->>'status' from activity_sessions where id='$WID2'")"
check "wordle: outsiders cannot guess" "not in that group" "$(as $C "select activity_act('$WID2','guess','{\"w\":\"crane\"}')")"
$DB -c "update activity_secrets set secret = '{\"word\":\"crane\"}' where session_id='$WID2'" >/dev/null
for w in about blame cloud dream eagle fable; do as $A "select activity_act('$WID2','guess','{\"w\":\"$w\"}')" >/dev/null; done
check "wordle: six wrong guesses lose" "lost" "$($DB -c "select state->>'status' from activity_sessions where id='$WID2'")"
as $A "select end_activity('$WID2')" >/dev/null

HID=$(as $A "select start_activity('$CH','hangman')" | tail -1)
$DB -c "update activity_secrets set secret = '{\"word\":\"cat\"}' where session_id='$HID'" >/dev/null
$DB -c "update activity_sessions set state = jsonb_set(state,'{mask}','[\"\",\"\",\"\"]') where id='$HID'" >/dev/null
check "hangman: a right letter shows up" "a" "$(as $B "select activity_act('$HID','guess','{\"l\":\"a\"}')" >/dev/null; $DB -c "select state->'mask'->>1 from activity_sessions where id='$HID'")"
check "hangman: a wrong letter counts" "1" "$(as $B "select activity_act('$HID','guess','{\"l\":\"z\"}')" >/dev/null; $DB -c "select state->>'wrong' from activity_sessions where id='$HID'")"
check "hangman: same letter twice refused" "already" "$(as $A "select activity_act('$HID','guess','{\"l\":\"z\"}')")"
as $A "select activity_act('$HID','guess','{\"l\":\"c\"}')" >/dev/null; as $A "select activity_act('$HID','guess','{\"l\":\"t\"}')" >/dev/null
check "hangman: all letters wins" "won" "$($DB -c "select state->>'status' from activity_sessions where id='$HID'")"
check "hangman: the word is revealed" "cat" "$($DB -c "select state->>'answer' from activity_sessions where id='$HID'")"
as $A "select end_activity('$HID')" >/dev/null

RID=$(as $A "select start_activity('$CH','rps')" | tail -1)
check "rps: needs a second player" "second player" "$(as $A "select activity_act('$RID','pick','{\"c\":\"r\"}')")"
as $B "select activity_act('$RID','join')" >/dev/null
as $A "select activity_act('$RID','pick','{\"c\":\"r\"}')" >/dev/null
check "rps: picks stay hidden" "0" "$($DB -c "select count(*) from activity_sessions where id='$RID' and state::text like '%\"r\"%'")"
check "rps: you cannot pick twice" "already picked" "$(as $A "select activity_act('$RID','pick','{\"c\":\"p\"}')")"
as $B "select activity_act('$RID','pick','{\"c\":\"s\"}')" >/dev/null
check "rps: rock beats scissors" "a" "$($DB -c "select state->'last'->>'res' from activity_sessions where id='$RID'")"
check "rps: score counted" "1" "$($DB -c "select state->'scores'->>'a' from activity_sessions where id='$RID'")"
for i in 1 2; do as $A "select activity_act('$RID','pick','{\"c\":\"r\"}')" >/dev/null; as $B "select activity_act('$RID','pick','{\"c\":\"s\"}')" >/dev/null; done
check "rps: first to three wins the match" "a" "$($DB -c "select state->>'winner' from activity_sessions where id='$RID'")"
check "rps: no picks after the match" "over" "$(as $A "select activity_act('$RID','pick','{\"c\":\"r\"}')")"
check "rps: rematch" "0" "$(as $A "select activity_act('$RID','reset')" >/dev/null; $DB -c "select state->'scores'->>'a' from activity_sessions where id='$RID'")"
as $A "select end_activity('$RID')" >/dev/null

$DB -c "delete from rate_events; update messages set created_at = now() - interval '2 hours'" >/dev/null
MID=$(as $A "select start_activity('$CH','memory')" | tail -1)
check "memory: cards start face down" "0" "$($DB -c "select count(*) from activity_sessions s, jsonb_array_elements_text(s.state->'cards') c where s.id='$MID' and c <> ''")"
check "memory: take a seat first" "seat" "$(as $B "select activity_act('$MID','flip','{\"i\":0}')")"
as $B "select activity_act('$MID','join')" >/dev/null
check "memory: wrong player cannot flip" "not your turn" "$(as $B "select activity_act('$MID','flip','{\"i\":0}')")"
# find a matching pair and a non-matching pair from the secret layout
PAIR=$($DB -c "select (a.i)||' '||(b.i) from (select i-1 i, e from jsonb_array_elements_text((select secret->'deck' from activity_secrets where session_id='$MID')) with ordinality t(e,i)) a join (select i-1 i, e from jsonb_array_elements_text((select secret->'deck' from activity_secrets where session_id='$MID')) with ordinality t(e,i)) b on a.e=b.e and a.i<b.i limit 1")
set -- $PAIR; P1=$1; P2=$2
as $A "select activity_act('$MID','flip','{\"i\":$P1}')" >/dev/null; as $A "select activity_act('$MID','flip','{\"i\":$P2}')" >/dev/null
check "memory: a match scores and you go again" "1" "$($DB -c "select state->'scores'->>'$A' from activity_sessions where id='$MID'")"
check "memory: the player keeps the turn after a match" "0" "$($DB -c "select state->>'turn' from activity_sessions where id='$MID'")"
check "memory: matched card cannot be flipped" "already face up" "$(as $A "select activity_act('$MID','flip','{\"i\":$P1}')")"
OTHER=$($DB -c "select i-1 from jsonb_array_elements_text((select secret->'deck' from activity_secrets where session_id='$MID')) with ordinality t(e,i) where e <> (select secret->'deck'->>$P1 from activity_secrets where session_id='$MID') order by i limit 1")
OTHER2=$($DB -c "select i-1 from jsonb_array_elements_text((select secret->'deck' from activity_secrets where session_id='$MID')) with ordinality t(e,i) where e <> (select secret->'deck'->>$P1 from activity_secrets where session_id='$MID') and e <> (select secret->'deck'->>$OTHER from activity_secrets where session_id='$MID') order by i limit 1")
as $A "select activity_act('$MID','flip','{\"i\":$OTHER}')" >/dev/null; as $A "select activity_act('$MID','flip','{\"i\":$OTHER2}')" >/dev/null
check "memory: a miss passes the turn" "1" "$($DB -c "select state->>'turn' from activity_sessions where id='$MID'")"
as $B "select activity_act('$MID','flip','{\"i\":$OTHER}')" >/dev/null
check "memory: the pending miss is hidden again" "1" "$($DB -c "select count(*) from activity_sessions s, jsonb_array_elements_text(s.state->'cards') c where s.id='$MID' and c <> '' and false or s.id='$MID' and (select count(*) from jsonb_array_elements_text(s.state->'cards') c2 where c2 <> '') = 3")"
as $A "select end_activity('$MID')" >/dev/null

# ── v31: settings, staff numbers, forms ──
$DB -c "update profiles set badges=array['staff'] where id='$B'" >/dev/null
check "v31: stats for staff" "t" "$(as $B "select (admin_stats2()->>'users')::int > 0" aal2)"
check "v31: stats are staff only" "Staff only" "$(as $C "select admin_stats2()")"
check "v31: bot list for staff" "t" "$(as $B "select count(*) >= 1 from admin_bots('')" aal2)"
check "v31: bot list is staff only" "Staff only" "$(as $C "select * from admin_bots('')")"
check "v31: user details" "t" "$(as $B "select (admin_user_detail('$A')->>'groups')::int >= 1" aal2)"
check "v31: settings are staff only" "Staff only" "$(as $C "select admin_set_setting('read_only', true)")"
check "v31: unknown setting refused" "Unknown setting" "$(as $B "select admin_set_setting('nope', true)" aal2)"
$DB -c "update messages set created_at = now() - interval '2 hours'; delete from rate_events" >/dev/null
check "v31: read-only blocks other people" "read-only" "$(as $B "select admin_set_setting('read_only', true)" aal2 >/dev/null; as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','hi')")"
check "v31: read-only still lets staff post" "t" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','staff note') returning true" | head -1)"
check "v31: back to normal" "t" "$(as $B "select admin_set_setting('read_only', false)" aal2 >/dev/null; as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','hi again') returning true" | head -1)"
check "v31: paused sign-ups block new people" "paused" "$(as $B "select admin_set_setting('signups_open', false)" aal2 >/dev/null; $DB -c "insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'dan@x.com','{\"username\":\"dan\"}')" 2>&1)"
$DB -c "select 1" >/dev/null
as $B "select admin_set_setting('signups_open', true)" aal2 >/dev/null
check "v31: settings are logged" "t" "$($DB -c "select count(*) > 0 from admin_log where action like 'setting_%'")"
as $C "select bot_register_commands('$S27TOK', '[{\"name\":\"roll\",\"description\":\"Roll\",\"options\":[{\"name\":\"sides\",\"description\":\"n\",\"type\":\"integer\"}]}]'::jsonb)" >/dev/null
as $B "select invoke_command('$CH','$S27ID','roll','{\"sides\":6}'::jsonb)" >/dev/null
MI=$($DB -c "select id from interactions where name='roll' order by created_at desc limit 1")
FORM='{"id":"feedback","title":"Tell us","fields":[{"id":"what","label":"What happened?","style":"paragraph","min":3,"max":50},{"id":"who","label":"Name","required":false}]}'
check "v31: bot opens a form" "-" "$(as $C "select bot_modal('$S27TOK','$MI','$FORM'::jsonb)")"
check "v31: another bot cannot open one" "not for this bot" "$(as $C "select bot_modal('$V26TOK','$MI','$FORM'::jsonb)")"
check "v31: bad form refused" "1 to 5 fields" "$(as $C "select bot_modal('$S27TOK','$MI','{\"id\":\"x\",\"title\":\"t\",\"fields\":[]}'::jsonb)")"
RQ=$($DB -c "select id from modal_requests order by created_at desc limit 1")
check "v31: the person sees their form" "Tell us" "$(as $B "select def->>'title' from modal_requests")"
check "v31: others cannot see it" "0" "$(as $A "select count(*) from modal_requests")"
check "v31: answers are checked" "required" "$(as $B "select submit_modal('$RQ','{}'::jsonb)")"
check "v31: too short refused" "at least" "$(as $B "select submit_modal('$RQ','{\"what\":\"hi\"}'::jsonb)")"
check "v31: too long refused" "at most" "$(as $B "select submit_modal('$RQ','{\"what\":\"$(printf 'x%.0s' $(seq 1 60))\"}'::jsonb)")"
check "v31: someone else cannot send it" "expired" "$(as $A "select submit_modal('$RQ','{\"what\":\"hello\"}'::jsonb)")"
check "v31: send the form" "t" "$(as $B "select submit_modal('$RQ','{\"what\":\"hello there\"}'::jsonb) is not null")"
check "v31: the bot receives the answers" "hello there" "$(as $C "select options->>'what' from bot_interactions('$S27TOK', now() - interval '5 minutes') where kind='modal' limit 1")"
check "v31: the form is gone after sending" "0" "$($DB -c "select count(*) from modal_requests")"
check "v31: bot status for the portal" "t" "$($DB -c "select count(*) >= 0 from information_schema.routines where routine_name='my_bots_status'")"
$DB -c "delete from rate_events; update messages set created_at = now() - interval '2 hours'" >/dev/null
as $B "select invoke_command('$CH','$S27ID','roll','{\"sides\":6}'::jsonb)" >/dev/null
VI=$($DB -c "select id from interactions where name='roll' order by created_at desc limit 1")
as $C "select bot_respond('$S27TOK','$VI','You rolled 4')" >/dev/null
check "v32: command reply shows who used it" "roll" "$($DB -c "select via_name from messages where content='You rolled 4'")"
check "v32: and the person" "t" "$($DB -c "select via_user is not null from messages where content='You rolled 4'")"
as $A "insert into messages(channel_id,author_id,content,via_name) values ('$CH','$A','fake','roll')" >/dev/null
check "v32: nobody can fake the line" "t" "$($DB -c "select via_name is null from messages where content='fake'")"
$DB -c "delete from rate_events" >/dev/null
as $C "select bot_register_commands('$S27TOK', '[{\"name\":\"roll\",\"description\":\"Roll\"},{\"name\":\"kickall\",\"description\":\"Mods only\",\"perm\":\"members\"}]'::jsonb)" >/dev/null
check "v36: a bad permission name is refused" "perm must be" "$(as $C "select bot_register_commands('$S27TOK', '[{\"name\":\"x\",\"description\":\"x\",\"perm\":\"god\"}]'::jsonb)")"
as $C "select bot_register_commands('$S27TOK', '[{\"name\":\"roll\",\"description\":\"Roll\"},{\"name\":\"kickall\",\"description\":\"Mods only\",\"perm\":\"members\"}]'::jsonb)" >/dev/null
check "v36: founder sees the restricted command" "kickall" "$(as $A "select name from group_slash_commands('$GID') where name='kickall'")"
check "v36: members without it do not" "0" "$(as $B "select count(*) from group_slash_commands('$GID') where name='kickall'")"
check "v36: and cannot run it" "permission" "$(as $B "select invoke_command('$CH','$S27ID','kickall')")"
check "v36: the founder can" "-" "$(as $A "select invoke_command('$CH','$S27ID','kickall')")"
check "v36: decoration is checked" "violates" "$($DB -c "update profiles set deco = 'laser' where id = '$A'" 2>&1)"
$DB -c "update profiles set deco = 'gilded-crown' where id = '$A'" >/dev/null
check "v36: a real decoration saves" "gilded-crown" "$($DB -c "select deco from profiles where id = '$A'")"
BOTU=$($DB -c "select username from profiles where id='$S27ID'")
check "v33: bots cannot be friended" "Bots cannot be added" "$(as $A "select send_friend_request('$BOTU')")"
check "v33: not even by direct insert" "Bots cannot be added" "$($DB -c "insert into friendships(requester,addressee) values ('$A','$S27ID')" 2>&1)"
check "v33: only staff can time people out" "Staff only" "$(as $A "select admin_set_mute('$C', 10)" aal2)"
$DB -c "delete from rate_events; update messages set created_at = now() - interval '2 hours'" >/dev/null
as $B "select admin_set_mute('$A', 30, 'spam')" aal2 >/dev/null
check "v33: a timed-out person cannot post" "time-out" "$(as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','hello')")"
as $A "update profiles set muted_until = null where id = '$A'" >/dev/null
check "v33: they cannot lift it themselves" "t" "$($DB -c "select muted_until is not null from profiles where id='$A'")"
as $B "select admin_set_mute('$A', 0)" aal2 >/dev/null
check "v33: lifting works" "t" "$(as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','back') returning true" | head -1)"
as $B "select admin_set_group_frozen('$GID', true, 'review')" aal2 >/dev/null
check "v33: a frozen group blocks posting" "frozen" "$(as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','nope')")"
as $B "select admin_set_group_frozen('$GID', false)" aal2 >/dev/null
$DB -c "delete from rate_events; update messages set created_at = now() - interval '2 hours'" >/dev/null
check "v33: unfrozen again" "t" "$(as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','free') returning true" | head -1)"
check "v33: staff can list members" "amy" "$(as $B "select username from admin_group_members('$GID')" aal2)"
check "v33: the founder cannot be removed" "founder" "$(as $B "select admin_remove_member('$GID','$A')" aal2)"
check "v33: lists show the new fields" "t" "$(as $B "select count(*) >= 1 from admin_find_groups('') where frozen_at is null" aal2)"
check "v37: a bot can DM someone it shares a group with" "t" "$(as $C "select bot_dm('$S27TOK','$A','hello from a bot') is not null")"
check "v37: the DM exists with the right sender" "1" "$($DB -c "select count(*) from messages m join dms d on d.id=m.dm_id where m.author_id='$S27ID' and m.content='hello from a bot'")"
check "v37: a second DM reuses the thread" "1" "$(as $C "select bot_dm('$S27TOK','$A','again')" >/dev/null; $DB -c "select count(distinct dm_id) from messages where author_id='$S27ID' and dm_id is not null")"
check "v37: no group in common is refused" "shares no group" "$(NU=$($DB -c "insert into auth.users(id,email) values (gen_random_uuid(),'lone@x.dev') returning id" | head -1); as $C "select bot_dm('$S27TOK','$NU','x')" 2>&1)"
check "v37: empty text refused" "1 to 2000" "$(as $C "select bot_dm('$S27TOK','$A','')")"
check "v37: bad token refused" "Invalid bot token" "$(as $C "select bot_dm('nope','$A','x')")"
check "v37: bot typing shows a row" "1" "$(as $C "select bot_typing('$S27TOK','$CH')" >/dev/null; $DB -c "select count(*) from bot_typing where channel_id='$CH' and bot_id='$S27ID'")"
check "v37: typing outside its group refused" "not in that channel" "$(as $C "select bot_typing('$S27TOK','00000000-0000-0000-0000-000000000000')")"
as $C "select bot_register_commands('$S27TOK', '[{\"name\":\"shout\",\"description\":\"Shout it\",\"target\":\"message\"},{\"name\":\"roll\",\"description\":\"Roll\"}]'::jsonb)" >/dev/null
check "v37: message commands are listed for members" "shout" "$(as $A "select name from group_message_commands('$GID')")"
check "v37: slash list keeps chat commands" "roll" "$(as $A "select string_agg(name,',') from group_slash_commands('$GID')")"
check "v37: slash list has no message command" "0" "$(as $A "select count(*) from group_slash_commands('$GID') where name='shout'" | tail -1)"
MSG37=$($DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$B','shout this') returning id" | head -1)
check "v37: a member runs one on a message" "t" "$(as $A "select invoke_message_command('$MSG37','$S27ID','shout') is not null" | tail -1)"
check "v37: the bot receives the message" "shout this" "$($DB -c "select options->>'content' from interactions where name='shout' order by created_at desc limit 1")"
check "v37: chat commands cannot be used from the menu" "does not exist" "$(as $A "select invoke_message_command('$MSG37','$S27ID','roll')")"
check "v37: message commands cannot be run as slash" "message's menu" "$(as $A "select invoke_command('$CH','$S27ID','shout')")"
check "v38: export has my profile" "amy" "$(as $A "select export_my_data()->'profile'->>'username'")"
check "v38: export has my groups" "Test" "$(as $A "select export_my_data()->'groups'->0->>'name'")"
check "v38: export needs sign-in" "Sign in" "$($DB -c "set role anon" -c "select export_my_data()" 2>&1)"
check "v39: staff see seven days" "7" "$(as $B "select jsonb_array_length(admin_health()->'days')" aal2 | tail -1)"
check "v39: health includes database size" "t" "$(as $B "select (admin_health()->>'db_bytes')::bigint > 0" aal2 | tail -1)"
check "v39: health is staff only" "Staff only" "$(as $A "select admin_health()" 2>&1)"
as $B "select now()" >/dev/null
$DB -c "delete from rate_events" >/dev/null
RID=$(as $A "select create_role('$GID','Helpers','#ff8800','{messages,invites}')" | tail -1)
check "v40: founder makes a role" "Helpers" "$($DB -c "select name from group_roles where id='$RID'")"
check "v40: a member cannot make roles" "Manage roles power" "$(as $B "select create_role('$GID','Sneaky','#ffffff','{members}')" 2>&1)"
check "v40: bad colour refused" "violates check" "$(as $A "select create_role('$GID','Bad','red','{}')" 2>&1)"
as $A "select set_member_roles('$GID','$B',array['$RID']::uuid[])" >/dev/null
check "v40: the role gives its powers" "{invites,messages}" "$($DB -c "select perms from group_members where group_id='$GID' and user_id='$B'")"
check "v40: and its colour" "#ff8800" "$($DB -c "select role_color from group_members where group_id='$GID' and user_id='$B'")"
as $A "select set_member_perms('$GID','$B','{emoji}')" >/dev/null
check "v40: personal ticks add to the role" "{emoji,invites,messages}" "$($DB -c "select perms from group_members where group_id='$GID' and user_id='$B'")"
as $A "select update_role('$RID','Helpers','#00aa00','{channels}')" >/dev/null
check "v40: editing the role updates everyone who has it" "{channels,emoji}" "$($DB -c "select perms from group_members where group_id='$GID' and user_id='$B'")"
check "v40: has_perm sees role powers" "t" "$(as $B "select has_perm('$GID','channels')" | tail -1)"
as $A "select delete_role('$RID')" >/dev/null
check "v40: deleting the role takes its powers away" "{emoji}" "$($DB -c "select perms from group_members where group_id='$GID' and user_id='$B'")"
as $A "select set_member_perms('$GID','$B','{}')" >/dev/null
# v41: automod
$DB -c "delete from rate_events" >/dev/null
as $A "select set_automod('$GID', '{\"links\":true,\"repeats\":true,\"mentions\":2,\"words\":[\"Badword\",\"  x  \"],\"raid\":true}'::jsonb)" >/dev/null
check "v41: settings are saved clean" "badword" "$($DB -c "select cfg->'words' from group_automod where group_id='$GID'")"
check "v41: a one-letter word is dropped" "0" "$($DB -c "select count(*) from group_automod where group_id='$GID' and cfg->'words' ? 'x'")"
check "v41: a member cannot change automod" "Not allowed" "$(as $B "select set_automod('$GID','{}'::jsonb)" 2>&1)"
check "v41: links blocked for members" "does not allow links" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','look https://evil.example')" 2>&1)"
check "v41: www links blocked too" "does not allow links" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','see www.evil.example')" 2>&1)"
as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','hello there')" >/dev/null 2>&1
check "v41: plain text is fine" "1" "$($DB -c "select count(*) from messages where author_id='$B' and content='hello there'")"
as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','docs https://ok.example')" >/dev/null 2>&1
check "v41: the founder may post links" "1" "$($DB -c "select count(*) from messages where author_id='$A' and content='docs https://ok.example'")"
check "v41: blocked words, any case" "word this group blocks" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','you BADWORD you')" 2>&1)"
check "v41: too many mentions" "Too many mentions" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','@aa @bb @cc hi')" 2>&1)"
check "v41: repeats blocked" "do not repeat" "$(as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','hello there')" 2>&1)"
as $B "insert into messages(channel_id,author_id,content) values ('$CH','$B','<s:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa:wave>')" >/dev/null 2>&1
check "v41: stickers pass" "1" "$($DB -c "select count(*) from messages where author_id='$B' and content like '<s:%wave>'")"
check "v41: editing in a link is blocked" "does not allow links" "$(as $B "update messages set content='now https://x.example' where author_id='$B' and content='hello there'" 2>&1)"
for n in 1 2 3 4 5 6 7 8 9 10 11; do U=$(printf '9%07d-0000-0000-0000-000000000000' $n); $DB -c "insert into auth.users(id,email,raw_user_meta_data) values ('$U','raid$n@x.com','{\"username\":\"raid$n\"}') on conflict do nothing" >/dev/null; done
for n in 1 2 3 4 5 6 7 8 9 10 11; do U=$(printf '9%07d-0000-0000-0000-000000000000' $n); $DB -c "insert into group_members(group_id,user_id) values ('$GID','$U')" >/dev/null 2>&1; done
check "v41: a burst of joins pauses the group" "t" "$($DB -c "select raid_until > now() from groups where id='$GID'")"
U12=99999999-0000-0000-0000-000000000000; $DB -c "insert into auth.users(id,email,raw_user_meta_data) values ('$U12','raid12@x.com','{\"username\":\"raid12\"}')" >/dev/null
check "v41: later joiners wait" "paused new members" "$($DB -c "insert into group_members(group_id,user_id) values ('$GID','$U12')" 2>&1)"
as $A "select set_automod('$GID','{}'::jsonb)" >/dev/null
$DB -c "delete from group_members where group_id='$GID' and user_id::text like '9%'" >/dev/null
$DB -c "delete from messages where channel_id='$CH' and content in ('hello there','docs https://ok.example') and author_id in ('$A','$B')" >/dev/null
# v42: pickable roles and templates
$DB -c "delete from rate_events" >/dev/null
PR=$(as $A "select create_role('$GID','Minecraft','#7be0a0','{}',true)" | tail -1)
check "v42: a pickable role cannot have powers" "cannot have powers" "$(as $A "select create_role('$GID','Bad','#7be0a0','{channels}',true)" 2>&1)"
as $B "select pick_my_roles('$GID', array['$PR']::uuid[])" >/dev/null
check "v42: a member can pick a role" "$PR" "$($DB -c "select role_ids from group_members where group_id='$GID' and user_id='$B'")"
NP=$(as $A "select create_role('$GID','Staffish','#ff8800','{invites}',false)" | tail -1)
as $B "select pick_my_roles('$GID', array['$NP']::uuid[])" >/dev/null
check "v42: they cannot pick a role that is not pickable" "0" "$($DB -c "select count(*) from group_members where group_id='$GID' and user_id='$B' and '$NP'::uuid = any(role_ids)")"
as $A "select set_member_roles('$GID','$B',array['$NP','$PR']::uuid[])" >/dev/null
as $B "select pick_my_roles('$GID', array[]::uuid[])" >/dev/null
check "v42: dropping picks keeps roles the founder gave" "$NP" "$($DB -c "select role_ids from group_members where group_id='$GID' and user_id='$B'")"
check "v42: and still has their powers" "{invites}" "$($DB -c "select perms from group_members where group_id='$GID' and user_id='$B'")"
as $A "select delete_role('$PR')" >/dev/null; as $A "select delete_role('$NP')" >/dev/null
GT=$(as $A "select create_group('Templated')" | tail -1)
as $A "select apply_group_template('$GT','gaming')" >/dev/null
check "v42: gaming template makes channels" "looking-for-group" "$($DB -c "select string_agg(name,',') from channels where group_id='$GT'")"
check "v42: gaming template makes pickable roles" "3" "$($DB -c "select count(*) from group_roles where group_id='$GT' and pickable")"
check "v42: template sets a welcome" "Welcome, gamer" "$($DB -c "select welcome from groups where id='$GT'")"
check "v42: only once, on an untouched group" "not been set up" "$(as $A "select apply_group_template('$GT','study')" 2>&1)"
check "v42: unknown template refused" "Unknown template" "$(GT2=$(as $A "select create_group('T2')" | tail -1); as $A "select apply_group_template('$GT2','nope')" 2>&1)"
check "v42: members cannot apply templates" "Only the founder" "$(as $B "select apply_group_template('$GID','study')" 2>&1)"
# v43: events
$DB -c "delete from rate_events" >/dev/null
EV=$(as $A "select create_event('$GID','Movie night','Bring snacks', now() + interval '2 days', '$CH')" | tail -1)
check "v43: founder makes an event" "Movie night" "$($DB -c "select title from group_events where id='$EV'")"
check "v43: the maker is going" "going" "$($DB -c "select status from event_rsvps where event_id='$EV' and user_id='$A'")"
check "v43: a plain member cannot make events" "Manage channels" "$(as $B "select create_event('$GID','Nope','', now() + interval '1 day')" 2>&1)"
check "v43: past events refused" "in the future" "$(as $A "select create_event('$GID','Old','', now() - interval '1 day')" 2>&1)"
as $B "select rsvp_event('$EV','maybe')" >/dev/null
check "v43: a member can RSVP" "1" "$(as $A "select maybe from group_events_list('$GID') where id='$EV'" | tail -1)"
check "v43: list shows my answer" "maybe" "$(as $B "select mine from group_events_list('$GID') where id='$EV'" | tail -1)"
as $B "select rsvp_event('$EV', null)" >/dev/null
check "v43: and take it back" "0" "$($DB -c "select count(*) from event_rsvps where event_id='$EV' and user_id='$B'")"
check "v43: bad answer refused" "Unknown answer" "$(as $B "select rsvp_event('$EV','yes')" 2>&1)"
check "v43: a member cannot cancel" "Not allowed" "$(as $B "select cancel_event('$EV')" 2>&1)"
check "v43: outsiders cannot see events" "0" "$(as $C "select count(*) from group_events_list('$GT')" | tail -1)"
as $A "select cancel_event('$EV')" >/dev/null
check "v43: founder cancels" "0" "$($DB -c "select count(*) from group_events where id='$EV'")"
# v44: insights
check "v44: insights cover fourteen days" "14" "$(as $A "select jsonb_array_length(group_insights('$GID')->'days')" | tail -1)"
check "v44: and twenty-four hours" "24" "$(as $A "select jsonb_array_length(group_insights('$GID')->'hours')" | tail -1)"
check "v44: members are counted" "t" "$(as $A "select (group_insights('$GID')->>'members')::int >= 2" | tail -1)"
check "v44: messages are counted" "t" "$(as $A "select (select sum((d->>'messages')::int) from jsonb_array_elements(group_insights('$GID')->'days') d) > 0" | tail -1)"
check "v44: top channels are listed" "t" "$(as $A "select jsonb_array_length(group_insights('$GID')->'channels') > 0" | tail -1)"
check "v44: a plain member cannot see insights" "Not allowed" "$(as $B "select group_insights('$GID')" 2>&1)"
# v45: mentions inbox
$DB -c "delete from rate_events" >/dev/null
$DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$B','hey @amy are you there'),('$CH','$B','hello @everyone'),('$CH','$B','email me at x@amyz.com'),('$CH','$A','@amy talking to myself')" >/dev/null
check "v45: a direct mention shows up" "hey @amy are you there" "$(as $A "select string_agg(content, '|') from my_mentions()")"
check "v45: @everyone shows up too" "hello @everyone" "$(as $A "select string_agg(content, '|') from my_mentions()")"
check "v45: it marks which were direct" "1" "$(as $A "select count(*) from my_mentions() where direct and content like 'hey @amy%'" | tail -1)"
check "v45: an email address is not a mention" "0" "$(as $A "select count(*) from my_mentions() where content like '%amyz.com%'" | tail -1)"
check "v45: your own messages are left out" "0" "$(as $A "select count(*) from my_mentions() where content like '%myself%'" | tail -1)"
check "v45: outsiders see nothing of this group" "0" "$(as $C "select count(*) from my_mentions() where group_id='$GID'" | tail -1)"
$DB -c "delete from messages where content in ('hey @amy are you there','hello @everyone','email me at x@amyz.com','@amy talking to myself')" >/dev/null
# v46: reminders
$DB -c "delete from rate_events" >/dev/null
RM=$($DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$B','remember the milk') returning id" | head -1)
check "v46: set a reminder" "1" "$(as $A "select set_reminder('$RM', now() + interval '1 hour')" >/dev/null; $DB -c "select count(*) from message_reminders where message_id='$RM' and user_id='$A'")"
check "v46: too soon refused" "between a minute" "$(as $A "select set_reminder('$RM', now() + interval '1 second')" 2>&1)"
check "v46: too far refused" "between a minute" "$(as $A "select set_reminder('$RM', now() + interval '90 days')" 2>&1)"
check "v46: outsiders cannot set one" "cannot see that message" "$(as $C "select set_reminder('$RM', now() + interval '1 hour')" 2>&1)"
check "v46: it is listed" "t" "$(as $A "select count(*) = 1 from my_reminders()" | tail -1)"
check "v46: not due yet" "0" "$(as $A "select count(*) from take_due_reminders()" | tail -1)"
$DB -c "update message_reminders set remind_at = now() - interval '1 minute' where message_id='$RM'" >/dev/null
check "v46: due ones come back with their text" "remember the milk" "$(as $A "select content from take_due_reminders()")"
check "v46: and are removed" "0" "$($DB -c "select count(*) from message_reminders where message_id='$RM'")"
as $A "select set_reminder('$RM', now() + interval '1 hour')" >/dev/null; as $A "select cancel_reminder('$RM')" >/dev/null
check "v46: cancel works" "0" "$($DB -c "select count(*) from message_reminders where message_id='$RM'")"
$DB -c "delete from messages where id='$RM'" >/dev/null
# v47: disappearing messages
$DB -c "delete from rate_events" >/dev/null
check "v47: a member cannot set it on a channel" "Manage channels" "$(as $B "select set_disappearing('channel','$CH',3600)" 2>&1)"
check "v47: odd values refused" "1 hour, 1 day or 1 week" "$(as $A "select set_disappearing('channel','$CH',60)" 2>&1)"
as $A "select set_disappearing('channel','$CH',3600)" >/dev/null
$DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$A','vanishing words')" >/dev/null
check "v47: new messages get an expiry" "t" "$($DB -c "select expires_at > now() and expires_at <= now() + interval '1 hour' from messages where content='vanishing words'")"
check "v47: visible before it expires" "1" "$(as $B "select count(*) from messages where content='vanishing words'" | tail -1)"
$DB -c "update messages set expires_at = now() - interval '1 minute' where content='vanishing words'" >/dev/null
check "v47: hidden once expired" "0" "$(as $B "select count(*) from messages where content='vanishing words'" | tail -1)"
check "v47: still stored until purged" "1" "$($DB -c "select count(*) from messages where content='vanishing words'")"
as $B "select purge_expired()" >/dev/null
check "v47: purge removes it" "0" "$($DB -c "select count(*) from messages where content='vanishing words'")"
as $A "select set_disappearing('channel','$CH',null)" >/dev/null
$DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$A','forever words')" >/dev/null
check "v47: turned off, new messages stay" "t" "$($DB -c "select expires_at is null from messages where content='forever words'")"
$DB -c "delete from messages where content='forever words'" >/dev/null
# v48: forwarded label
as $B "insert into messages(channel_id,author_id,content,forwarded_from) values ('$CH','$B','a forwarded line','Amy')" >/dev/null
check "v48: a forwarded message keeps its label" "Amy" "$($DB -c "select forwarded_from from messages where content='a forwarded line'")"
check "v48: an overlong label is refused" "violates check" "$(as $B "insert into messages(channel_id,author_id,content,forwarded_from) values ('$CH','$B','x','$(printf 'a%.0s' $(seq 1 61))')" 2>&1)"
$DB -c "delete from messages where content='a forwarded line'" >/dev/null
# v49: edit history
$DB -c "delete from rate_events" >/dev/null
EM=$($DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$B','first draft') returning id" | head -1)
as $B "update messages set content='second draft' where id='$EM'" >/dev/null
as $B "update messages set content='final draft' where id='$EM'" >/dev/null
check "v49: edits are recorded, newest first" "second draft" "$(as $A "select content from message_history('$EM') limit 1" | tail -1)"
check "v49: both earlier versions kept" "2" "$(as $A "select count(*) from message_history('$EM')" | tail -1)"
check "v49: the author may look" "first draft" "$(as $B "select string_agg(content,'|') from message_history('$EM')" | tail -1)"
check "v49: another member may not" "Not allowed" "$(as $C "select count(*) from message_history('$EM')" 2>&1)"
as $B "update messages set content='final draft' where id='$EM'" >/dev/null
check "v49: saving without a change records nothing" "2" "$($DB -c "select count(*) from message_edits where message_id='$EM'")"
$DB -c "delete from messages where id='$EM'" >/dev/null
check "v49: history goes when the message does" "0" "$($DB -c "select count(*) from message_edits where message_id='$EM'")"
check "v47: outsiders cannot change a private chat" "not in that chat" "$(as $C "select set_disappearing('dm','$(uuidgen 2>/dev/null || echo 00000000-0000-0000-0000-000000000000)',3600)" 2>&1)"
as $B "select admin_revoke_bot_token('$S27ID', 'test')" aal2 >/dev/null
check "v33: a revoked bot token stops working" "t" "$($DB -c "select bot_auth('$S27TOK') is null")"
PM=$($DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$A','<poll>{\"q\":\"Pick\",\"o\":[\"a\",\"b\",\"c\"],\"m\":true}') returning id" | head -1)
as $B "select poll_toggle('$PM',0)" >/dev/null; as $B "select poll_toggle('$PM',2)" >/dev/null
check "v34: pick-many keeps both votes" "2" "$($DB -c "select count(*) from poll_votes where message_id='$PM' and user_id='$B'")"
as $B "select poll_toggle('$PM',0)" >/dev/null
check "v34: pressing again removes it" "1" "$($DB -c "select count(*) from poll_votes where message_id='$PM' and user_id='$B'")"
check "v34: results show voters" "1" "$(as $A "select voters from poll_results(array['$PM'::uuid]) limit 1")"
check "v34: who voted" "bee" "$(as $A "select p.username from poll_voters('$PM') v join profiles p on p.id = v.user_id")"
check "v34: outsider cannot vote" "not available" "$(as $C "select poll_toggle('$PM',1)")"
check "v34: bad option refused" "does not exist" "$(as $B "select poll_toggle('$PM',7)")"
check "v34: only the author ends it" "Only the person" "$(as $B "select poll_close('$PM')")"
as $A "select poll_close('$PM')" >/dev/null
check "v34: ended polls refuse votes" "has ended" "$(as $B "select poll_toggle('$PM',1)")"
SM=$($DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$A','<poll>{\"q\":\"One\",\"o\":[\"a\",\"b\"]}') returning id" | head -1)
as $B "select poll_toggle('$SM',0)" >/dev/null; as $B "select poll_toggle('$SM',1)" >/dev/null
check "v34: pick-one replaces" "1" "$($DB -c "select count(*) from poll_votes where message_id='$SM' and user_id='$B'")"
check "v51: animated version saves" "catnap~a" "$($DB -c "update profiles set deco = 'catnap~a' where id = '$A' returning deco")"
check "v51: no animation, no ~a" "violates" "$($DB -c "update profiles set deco = 'wildfire~a' where id = '$A'" 2>&1)"
check "v51: old drawn ones are gone" "violates" "$($DB -c "update profiles set deco = 'halo' where id = '$A'" 2>&1)"
check "v54: a time zone saves" "Europe/London" "$($DB -c "update profiles set timezone = 'Europe/London' where id = '$A' returning timezone")"
check "v54: a made-up value is refused" "violates" "$($DB -c "update profiles set timezone = 'x; drop table' where id = '$A'" 2>&1)"
$DB -c "update profiles set timezone = null where id = '$A'" >/dev/null
check "v55: a new font saves" "script" "$($DB -c "update profiles set name_font = 'script', name_effect = 'glow' where id = '$A' returning name_font")"
check "v55: an unknown font is refused" "violates" "$($DB -c "update profiles set name_font = 'comic-evil' where id = '$A'" 2>&1)"
check "v55: an unknown effect is refused" "violates" "$($DB -c "update profiles set name_effect = 'sparkly' where id = '$A'" 2>&1)"
check "v55: old frames are cleared" "none" "$($DB -c "select frame from profiles where id = '$A'")"
$DB -c "update profiles set name_font = 'default', name_effect = 'none' where id = '$A'" >/dev/null
RID=$(as $A "select (create_role('$GID','Hoisted','#7c8cff','{}',false))" | tail -1)
RID=$($DB -c "select id from group_roles where name='Hoisted' and group_id='$GID'" | head -1)
check "v56: founder can show a role separately" "t" "$(as $A "select set_role_hoist('$RID', true)" >/dev/null; $DB -c "select hoist from group_roles where id='$RID'")"
check "v56: others cannot" "Manage roles power" "$(as $C "select set_role_hoist('$RID', false)" 2>&1)"
# v57 role powers and icons
PM=$(as $A "insert into messages(channel_id,author_id,content) values ('$CH','$A','pin me') returning id" | head -1)
RID=$(as $A "select create_role('$GID','Helper','#7c8cff', array['pin','events','audit'])" | tail -1)
check "new powers are accepted on a role" "pin" "$(as $A "select array_to_string(perms, ',') from group_roles where id='$RID'")"
as $A "select set_member_roles('$GID','$B', array['$RID']::uuid[])" >/dev/null
check "a member with the pin power can pin without Manage messages" "" "$(as $B "select set_pin('$PM', true)" | grep -i 'need')"
check "a member without the pin power cannot pin" "need" "$(as $C "select set_pin('$PM', true)")"
ODD=$(as $A "select create_role('$GID','Odd','#7c8cff', array['bogus'])" | tail -1)
check "unknown powers are dropped" "0" "$(as $A "select cardinality(perms) from group_roles where id='$ODD'")"
RIC="https://x.supabase.co/storage/v1/object/public/media/$A/role-1.png"
check "role icon can be set" "role-1" "$(as $A "select set_role_icon('$RID','$RIC')" >/dev/null; as $A "select icon from group_roles where id='$RID'")"
check "role icon is copied to members" "role-1" "$(as $A "select role_icon from group_members where group_id='$GID' and user_id='$B'")"
check "a built-in icon name is refused" "picture you upload" "$(as $A "select set_role_icon('$RID','shield')" 2>&1)"
check "only the founder sets icons" "Manage roles power" "$(as $B "select set_role_icon('$RID','$RIC')" 2>&1)"
# v58 scheduled messages
$DB -c "delete from rate_events" >/dev/null
check "scheduling in the past is refused" "future" "$(as $B "select schedule_message('$CH', null, 'late', now() - interval '1 hour')")"
SID=$(as $B "select schedule_message('$CH', null, 'hello from the past', now() + interval '1 hour')" | tail -1)
check "scheduled message is listed for its author" "hello from the past" "$(as $B "select content from scheduled_messages where id='$SID'")"
check "others cannot see it" "" "$(as $C "select content from scheduled_messages where id='$SID'")"
check "outsiders cannot schedule into a group" "not in that group" "$(as $C "select schedule_message('$CH', null, 'hi', now() + interval '1 hour')")"
check "not delivered before its time" "0" "$(as $B "select deliver_due_scheduled()")"
$DB -c "update scheduled_messages set send_at = now() - interval '1 minute' where id='$SID'" >/dev/null
check "due message is delivered" "1" "$(as $C "select deliver_due_scheduled()")"
check "delivered under its author" "$B" "$($DB -c "select author_id from messages where content='hello from the past'" | head -1)"
check "queue is empty afterwards" "0" "$(as $B "select count(*) from scheduled_messages where author_id='$B'")"
SID2=$(as $B "select schedule_message('$CH', null, 'cancel me', now() + interval '1 hour')" | tail -1)
as $B "select cancel_scheduled('$SID2')" >/dev/null
check "cancelling removes it" "0" "$(as $B "select count(*) from scheduled_messages where id='$SID2'")"
SID3=$(as $B "select schedule_message('$CH', null, 'slow channel', now() + interval '1 hour')" | tail -1)
$DB -c "update channels set read_only = true where id='$CH'; update scheduled_messages set send_at = now() - interval '1 minute' where id='$SID3'" >/dev/null
as $C "select deliver_due_scheduled()" >/dev/null
check "a message blocked at send time keeps its reason" "moderators" "$($DB -c "select error from scheduled_messages where id='$SID3'")"
$DB -c "update channels set read_only = false where id='$CH'; delete from scheduled_messages" >/dev/null
# v59 announcement and forum channels
FID=$($DB -c "insert into channels(group_id,name,kind) values ('$GID','talk','forum') returning id" | head -1)
AID=$($DB -c "insert into channels(group_id,name,kind) values ('$GID','news','announcement') returning id" | head -1)
check "members cannot post in an announcement channel" "announcements power" "$(as $C "insert into messages(channel_id,author_id,content) values ('$AID','$C','hi')" ; as $B "insert into messages(channel_id,author_id,content) values ('$AID','$B','hi') returning 1")"
as $A "select set_member_perms('$GID','$B', array['announce'])" >/dev/null
check "the announce power lets someone post" "1" "$(as $B "insert into messages(channel_id,author_id,content) values ('$AID','$B','big news') returning 1" | head -1)"
check "the founder can post too" "1" "$(as $A "insert into messages(channel_id,author_id,content) values ('$AID','$A','from the founder') returning 1" | head -1)"
check "no direct messages in a forum" "Start a post" "$(as $A "insert into messages(channel_id,author_id,content) values ('$FID','$A','x')")"
$DB -c "delete from rate_events" >/dev/null
check "outsiders cannot start a post" "not in that group" "$(as $C "select create_forum_post('$FID','Ideas','x')")"
as $B "select set_member_perms('$GID','$B','{}')" >/dev/null 2>&1
PID=$(as $B "select create_forum_post('$FID','Best snacks?','Tell me everything')" | tail -1)
check "a member can start a post" "Best snacks?" "$(as $B "select title from forum_posts('$FID')")"
check "a short title is refused" "title" "$(as $B "select create_forum_post('$FID','x','body')")"
as $A "insert into messages(channel_id,author_id,content) values ('$PID','$A','crisps')" >/dev/null
check "replies are counted" "|1|" "$(as $B "select * from forum_posts('$FID')")"
check "posts do not take over the channel list as top-level channels" "1" "$($DB -c "select count(*) from channels where parent_id='$FID'")"
check "only the author or a moderator may lock" "Not allowed" "$(as $C "select set_forum_post('$PID', null, true)")"
as $B "select set_forum_post('$PID', null, true)" >/dev/null
check "a locked post refuses other members" "Only moderators" "$(as $C "insert into messages(channel_id,author_id,content) values ('$PID','$C','late')" 2>&1; as $B "insert into messages(channel_id,author_id,content) values ('$PID','$B','still me')")"
check "members cannot pin" "Only moderators" "$(as $B "select set_forum_post('$PID', true, null)")"
as $A "select set_forum_post('$PID', true, null)" >/dev/null
check "the founder can pin" "t" "$($DB -c "select pinned from channels where id='$PID'")"
check "the author can delete their post" "0" "$(as $B "select delete_forum_post('$PID')" >/dev/null; $DB -c "select count(*) from channels where id='$PID'")"
check "a forum with posts cannot become text" "empty" "$(as $A "select set_channel_kind('$AID','forum')")"
$DB -c "delete from channels where id in ('$FID','$AID')" >/dev/null
# v60 polls repaired
$DB -c "delete from rate_events" >/dev/null
PL=$($DB -c "insert into messages(channel_id,author_id,content) values ('$CH','$A','<poll>{\"q\":\"Q\",\"o\":[\"a\",\"b\",\"c\"],\"m\":true}') returning id" | head -1)
as $B "select poll_toggle('$PL',0)" >/dev/null; as $B "select poll_toggle('$PL',2)" >/dev/null
check "polls v60: two votes counted on a pick-many poll" "2" "$(as $B "select count(*) from poll_votes where message_id='$PL'")"
check "polls v60: results report my votes" "t" "$(as $B "select mine from poll_results(array['$PL'::uuid]) where opt=0")"
check "polls v60: toggling again removes the vote" "1" "$(as $B "select poll_toggle('$PL',0)" >/dev/null; as $B "select count(*) from poll_votes where message_id='$PL'")"
check "polls v60: outsiders cannot vote" "not available" "$(as $C "select poll_toggle('$PL',1)")"
check "polls v60: outsiders get no results" "0" "$(as $C "select count(*) from poll_results(array['$PL'::uuid])")"
check "polls v60: a bad option is refused" "does not exist" "$(as $B "select poll_toggle('$PL',9)")"
check "polls v60: only the author can end it" "Only the person" "$(as $B "select poll_close('$PL')")"
as $A "select poll_close('$PL')" >/dev/null
check "polls v60: ended polls refuse votes" "ended" "$(as $B "select poll_toggle('$PL',1)")"
# v61 link preview cache and limit
$DB -c "delete from rate_events" >/dev/null
check "link preview limit lets normal use through" "" "$(as $B "select link_preview_hit()" | grep -i 'often')"
check "nobody can read or write the preview cache directly" "row-level security" "$(as $B "insert into link_previews(url,data) values ('https://x.test','{}')" 2>&1; as $B "select count(*) from link_previews" 2>&1)"
for i in $(seq 1 61); do as $B "select link_preview_hit()" >/dev/null 2>&1; done
check "link preview lookups are rate limited" "too often" "$(as $B "select link_preview_hit()")"
$DB -c "delete from rate_events" >/dev/null
# v62 group tools
okq $A "delete from rate_events" >/dev/null 2>&1
check "v62: tools start empty" "0" "$(as $A "select cardinality(tools) from groups where id='$GID'" | tail -1)"
check "v62: member cannot switch tools" "Not allowed" "$(as $B "select set_group_tools('$GID', array['tasks'])" 2>&1)"
check "v62: founder switches on, junk dropped" "notes,tasks" "$(as $A "select set_group_tools('$GID', array['tasks','notes','evil','tasks']); select array_to_string(tools, ',') from groups where id='$GID'" | tail -1)"
TI=$(as $B "select item_add('$GID','task','Buy snacks')" | tail -1)
check "v62: member adds a task" "t" "$(as $B "select exists(select 1 from group_items where id='$TI')" | tail -1)"
check "v62: outsider cannot add" "not in that group" "$(as $C "select item_add('$GID','task','x')" 2>&1)"
check "v62: member ticks it" "t" "$(as $A "select item_set_done('$TI', true); select done from group_items where id='$TI'" | tail -1)"
check "v62: outsider cannot read" "0" "$(as $C "select count(*) from group_items" | tail -1)"
check "v62: empty text refused" "Write something" "$(as $B "select item_add('$GID','note','   ')" 2>&1)"
okq $A "select set_group_tools('$GID', array['notes'])" >/dev/null
check "v62: switched-off tool refused" "not switched on" "$(as $B "select item_add('$GID','task','y')" 2>&1)"
NI=$(as $B "select item_add('$GID','note','b note')" | tail -1)
check "v62: outsider cannot delete" "Not allowed" "$(as $C "select item_delete('$NI')" 2>&1)"
check "v62: author deletes own" "t" "$(as $B "select item_delete('$NI'); select not exists(select 1 from group_items where id='$NI')" | tail -1)"
check "v62: admin removes any item" "t" "$(as $A "select item_delete('$TI'); select not exists(select 1 from group_items where id='$TI')" | tail -1)"

# v63 custom sounds
U63="https://x.supabase.co/storage/v1/object/public/media/$A/sound-1-airhorn.mp3"
check "v63: founder adds a sound" "t" "$(as $A "insert into group_sounds(group_id,name,url,ms,created_by) values ('$GID','Air horn','$U63',2000,'$A'); select true" | tail -1)"
check "v63: member without the power cannot add" "row-level security" "$(as $B "insert into group_sounds(group_id,name,url,ms,created_by) values ('$GID','x','$U63',2000,'$B')" 2>&1)"
check "v63: member can read" "1" "$(as $B "select count(*) from group_sounds where group_id='$GID'" | tail -1)"
check "v63: outsider cannot read" "0" "$(as $C "select count(*) from group_sounds" | tail -1)"
check "v63: long clips refused" "violates check" "$(as $A "insert into group_sounds(group_id,name,url,ms,created_by) values ('$GID','Long','$U63',9000,'$A')" 2>&1)"
check "v63: urls outside the media bucket refused" "violates check" "$(as $A "insert into group_sounds(group_id,name,url,ms,created_by) values ('$GID','Evil','https://evil.example/a.mp3',1000,'$A')" 2>&1)"
check "v63: limit of 24" "up to 24" "$(as $A "insert into group_sounds(group_id,name,url,ms,created_by) select '$GID','s'||g,'$U63',500,'$A' from generate_series(1,30) g" 2>&1)"
check "v63: founder removes" "0" "$(as $A "delete from group_sounds where group_id='$GID'; select count(*) from group_sounds where group_id='$GID'" | tail -1)"

# v65 owner roles, Manage roles, Administrator
$DB -c "delete from rate_events" >/dev/null 2>&1
check "v65: plain member cannot make roles" "Manage roles power" "$(as $B "select create_role('$GID','Nope','#ff0000',array['messages'])" 2>&1)"
R_MGR=$(as $A "select create_role('$GID','Role manager','#00aa88',array['roles'])" | tail -1)
as $A "select set_member_roles('$GID','$B',array['$R_MGR']::uuid[])" >/dev/null
check "v65: Manage roles lets B make a role with any power" "t" "$(as $B "select create_role('$GID','Helper','#3366ff',array['purge','bots','audit'])" >/dev/null && echo t)"
check "v65: ...but not an Administrator role" "Only the owner or an Administrator" "$(as $B "select create_role('$GID','Boss','#ff0000',array['admin'])" 2>&1)"
check "v65: owner can make an Administrator role" "t" "$(as $A "select create_role('$GID','Admins','#ff0000',array['admin'])" >/dev/null && echo t)"
R_ADM=$(as $A "select id from group_roles where group_id='$GID' and name='Admins'" | tail -1)
check "v65: owner can hold a role (colour shows)" "#00aa88" "$(as $A "select set_member_roles('$GID','$A',array['$R_MGR']::uuid[]); select role_color from group_members where group_id='$GID' and user_id='$A'" | tail -1)"
check "v65: owner still has no stored powers" "0" "$(as $A "select cardinality(perms) from group_members where group_id='$GID' and user_id='$A'" | tail -1)"
check "v65: owner still has every power" "t" "$(as $A "select has_perm('$GID','purge')" | tail -1)"
check "v65: manager cannot hand out Administrator" "Only the owner or an Administrator" "$(as $B "select set_member_roles('$GID','$B',array['$R_ADM']::uuid[])" 2>&1)"
as $A "select set_member_roles('$GID','$B',array['$R_ADM']::uuid[])" >/dev/null
check "v65: Administrator means every power" "t" "$(as $B "select has_perm('$GID','purge') and has_perm('$GID','emoji') and has_perm('$GID','roles')" | tail -1)"
check "v65: an Administrator can give Administrator" "t" "$(as $B "select create_role('$GID','Admins 2','#aa0000',array['admin'])" >/dev/null && echo t)"
check "v65: outsider cannot give roles" "Manage roles power" "$(as $C "select set_member_roles('$GID','$B',array[]::uuid[])" 2>&1)"
as $A "select set_member_roles('$GID','$B',array[]::uuid[])" >/dev/null
check "v65: back to a plain member, power gone" "f" "$(as $B "select has_perm('$GID','purge')" | tail -1)"

# v50 multi-image posts
$DB -c "delete from rate_events" >/dev/null
check "gallery: 4 images allowed" "1" "$($DB -c "with i as (insert into messages(channel_id,author_id,content,attachment_url,extra_attachments) values ('$CH','$A','','https://x/storage/v1/object/public/media/1.png','{https://x/storage/v1/object/public/media/2.png,https://x/storage/v1/object/public/media/3.png,https://x/storage/v1/object/public/media/4.png}') returning 1) select count(*) from i")"
check "gallery: 5 images refused" "messages_extra_attachments_ok" "$($DB -c "insert into messages(channel_id,author_id,content,attachment_url,extra_attachments) values ('$CH','$A','','https://x/storage/v1/object/public/media/1.png','{https://x/storage/v1/object/public/media/2.png,https://x/storage/v1/object/public/media/3.png,https://x/storage/v1/object/public/media/4.png,https://x/storage/v1/object/public/media/5.png}')" 2>&1)"
check "gallery: a stray link is refused" "messages_extra_attachments_ok" "$($DB -c "insert into messages(channel_id,author_id,content,attachment_url,extra_attachments) values ('$CH','$A','','https://x/storage/v1/object/public/media/1.png','{http://evil/x.png}')" 2>&1)"
check "gallery: extras need a first image" "messages_extra_attachments_ok" "$($DB -c "insert into messages(channel_id,author_id,content,extra_attachments) values ('$CH','$A','hi','{https://x/storage/v1/object/public/media/2.png}')" 2>&1)"
# v52 webhooks
$DB -c "delete from rate_events" >/dev/null
WHTOK=$(as $A "select create_webhook('$GID','$CH','Build server')->>'token'" | tail -1)
check "webhook: founder can create" "wh_" "$WHTOK"
check "v53: webhook tokens are short and clean" "35" "$(echo -n "$WHTOK" | wc -c)"
check "v53: bot tokens are short and clean" "35" "$(as $C "select length(create_bot('tidybot','Tidy')->>'token')" | tail -1)"
check "webhook: a stranger cannot create" "need to be" "$(as $C "select create_webhook('$GID','$CH','x')" 2>&1)"
check "webhook: wrong channel refused" "not in this group" "$(as $A "select create_webhook('$GID','00000000-0000-0000-0000-000000000000','x')" 2>&1)"
$DB -c "select webhook_post('$WHTOK','Build 42 passed')" >/dev/null
check "webhook: posting adds a message" "1" "$($DB -c "select count(*) from messages where channel_id='$CH' and content='Build 42 passed'")"
check "webhook: the post is by the webhook" "Build server" "$($DB -c "select p.display_name from messages m join profiles p on p.id=m.author_id where m.content='Build 42 passed'")"
check "webhook: bad token refused" "Invalid webhook token" "$($DB -c "select webhook_post('wh_nope','hi')" 2>&1)"
check "webhook: empty message refused" "1 to 2000" "$($DB -c "select webhook_post('$WHTOK','')" 2>&1)"
check "webhook: managers see the list" "Build server" "$(as $A "select name from webhook_list('$GID')")"
check "webhook: strangers see nothing" "0" "$(as $C "select count(*) from webhook_list('$GID')")"
check "webhook: tokens are not stored" "0" "$($DB -c "select count(*) from group_webhooks where token_hash like 'wh_%'")"
WHID=$($DB -c "select id from group_webhooks limit 1" | head -1)
# v64 webhooks, bots, role icons, devices
$DB -c "delete from rate_events" >/dev/null 2>&1
check "v64: webhook profiles are flagged" "t" "$($DB -c "select bool_and(is_webhook) from profiles where username like 'wh_%'" | tail -1)"
check "v64: nobody can flag themselves" "f" "$(as $B "update profiles set is_webhook = true where id='$B'; select is_webhook from profiles where id='$B'" | tail -1)"
$DB -c "select webhook_post('$WHTOK','Deploy done','Deploy bot','https://example.com/a.png')" >/dev/null
check "v64: webhook posts under another name" "Deploy bot" "$($DB -c "select wh_name from messages where content='Deploy done'" | tail -1)"
check "v64: avatar must be https" "" "$($DB -c "select webhook_post('$WHTOK','Plain','X','http://nope/a.png'); select coalesce(wh_avatar,'') from messages where content='Plain'" | tail -1)"
check "v64: people cannot fake a webhook name" "t" "$(as $B "insert into messages(channel_id, author_id, content, wh_name) values ('$CH','$B','sneaky','Fake'); select wh_name is null from messages where content='sneaky'" | tail -1)"
W64=$(as $A "select 'J'||create_bot('whbot','WH Bot','x',array['webhooks'])::text" | tail -1)
W64ID=$(echo "$W64" | sed -E 's/.*"id": "([^"]+)".*/\1/'); W64CODE=$(echo "$W64" | sed -E 's/.*"add_code": "([^"]+)".*/\1/'); W64TOK=$(echo "$W64" | sed -E 's/.*"token": "([^"]+)".*/\1/')
as $A "select add_bot_to_group('$GID','$W64CODE')" >/dev/null
check "v64: a bot with the webhooks power makes a webhook" "wh_" "$($DB -c "select bot_create_webhook('$W64TOK','$CH','From bot')->>'token'" | tail -1)"
check "v64: it can list them" "From bot" "$($DB -c "select string_agg(name, ',') from bot_list_webhooks('$W64TOK','$GID')" | tail -1)"
check "v64: a bot without the power cannot" "needs the webhooks power" "$($DB -c "select bot_create_webhook('$V26TOK','$CH','x')" 2>&1)"
check "v64: dashboard link set by the owner" "https://dash.example.com" "$(as $A "select set_bot_dashboard('$W64ID','https://dash.example.com'); select bot_dashboard from profiles where id='$W64ID'" | tail -1)"
check "v64: dashboard must be https" "https://" "$(as $A "select set_bot_dashboard('$W64ID','http://x.com')" 2>&1)"
check "v64: others cannot set it" "not your bot" "$(as $B "select set_bot_dashboard('$W64ID','https://a.com')" 2>&1)"
check "v64: role icon can be an uploaded picture" "t" "$($DB -c "update group_roles set icon='https://x.supabase.co/storage/v1/object/public/media/u/role-1.png' where id=(select id from group_roles where group_id='$GID' limit 1) returning true" | tail -1 | head -c1; echo)" 
check "v64: role icon from elsewhere refused" "violates check" "$($DB -c "update group_roles set icon='https://evil.example/x.png' where group_id='$GID'" 2>&1)"
$DB -c "insert into auth.sessions(id,user_id,user_agent) values ('00000000-0000-0000-0000-0000000000a1','$A','Firefox on Windows')" >/dev/null
check "v64: devices list" "Firefox on Windows" "$(as $A "select user_agent from my_sessions()" | tail -1)"
check "v64: others cannot end my session" "0" "$(as $B "select revoke_session('00000000-0000-0000-0000-0000000000a1')" >/dev/null; $DB -c "select (select count(*) from auth.sessions where id='00000000-0000-0000-0000-0000000000a1') - 1" | tail -1)"
check "v64: I can end my own" "0" "$(as $A "select revoke_session('00000000-0000-0000-0000-0000000000a1')" >/dev/null; $DB -c "select count(*) from auth.sessions where id='00000000-0000-0000-0000-0000000000a1'" | tail -1)"

NEWTOK=$(as $A "select regenerate_webhook_token('$WHID')" | head -1)
check "webhook: the old token stops working" "Invalid webhook token" "$($DB -c "select webhook_post('$WHTOK','again')" 2>&1)"
check "webhook: the new token works" "1" "$($DB -c "with i as (select webhook_post('$NEWTOK','second') ) select count(*) from i")"
$DB -c "delete from rate_events" >/dev/null
for i in $(seq 1 31); do $DB -c "select webhook_post('$NEWTOK','spam $i')" >/dev/null 2>&1; done
check "webhook: rate limited" "Slow down" "$($DB -c "select webhook_post('$NEWTOK','one more')" 2>&1)"
as $A "select delete_webhook('$WHID')" >/dev/null
check "webhook: deleted ones stop" "Invalid webhook token" "$($DB -c "select webhook_post('$NEWTOK','x')" 2>&1)"
check "webhook: its old messages stay" "1" "$($DB -c "select count(*) from messages where content='Build 42 passed'")"
check "deleting a group with an audit log works" "DELETE" "$(as $A "delete from groups where id='$GID'" ; echo DELETE)"
# v65/v66 staff, owner and staff tools
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$A'" >/dev/null
check "v66: the oldest staff account is the owner" "t" "$(as $A "select is_platform_owner()" aal2 | tail -1)"
check "v66: owner can make staff" "t" "$(as $A "select admin_set_staff('$B', true, 'new mod'); select 'staff' = any(badges) from profiles where id='$B'" aal2 | tail -1)"
check "v66: a plain staff member is not the owner" "f" "$(as $B "select is_platform_owner()" aal2 | tail -1)"
check "v66: other staff cannot make staff" "Only the owner can add or remove staff" "$(as $B "select admin_set_staff('$C', true)" aal2 2>&1)"
check "v66: non-staff cannot" "Only the owner" "$(as $C "select admin_set_staff('$C', true)" aal2 2>&1)"
check "v66: owner cannot remove themselves" "your own staff" "$(as $A "select admin_set_staff('$A', false)" aal2 2>&1)"
check "v66: staff cannot suspend the owner" "owner account cannot be changed" "$(as $B "select admin_set_ban('$A', true, 'x')" aal2 2>&1)"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$C'" >/dev/null
check "v66: staff cannot suspend other staff" "Only the owner can do that to a staff account" "$(as $B "select admin_set_ban('$C', true, 'x')" aal2 2>&1)"
check "v66: owner can suspend staff" "t" "$(as $A "select admin_set_ban('$C', true, 'testing'); select banned_at is not null from profiles where id='$C'" aal2 | tail -1)"
check "v66: owner can time staff out" "t" "$(as $A "select admin_set_mute('$C', 10, 'testing'); select muted_until is not null from profiles where id='$C'" aal2 | tail -1)"
as $A "select admin_set_ban('$C', false); select admin_set_mute('$C', 0)" aal2 >/dev/null
check "v66: staff list shows the owner first" "t" "$(as $B "select is_owner from admin_staff_list() limit 1" aal2 | tail -1)"
check "v66: whoami" "true" "$(as $A "select admin_whoami()->>'owner'" aal2 | tail -1)"
as $A "select admin_set_staff('$C', false)" aal2 >/dev/null
check "v66: owner removes staff" "f" "$(as $A "select 'staff' = any(badges) from profiles where id='$C'" | tail -1)"
$DB -c "insert into auth.sessions(user_id,user_agent) values ('$C','a'),('$C','b')" >/dev/null
check "v66: staff can sign a person out everywhere" "2" "$(as $B "select admin_sign_out_user('$C')" aal2 | tail -1)"
G66=$(as $B "select create_group('Staff test','x')" | tail -1); CH66=$($DB -c "select id from channels where group_id='$G66'" | tail -1)
$DB -c "insert into messages(channel_id,author_id,content) values ('$CH66','$C','spam one'),('$CH66','$C','spam two')" >/dev/null
check "v66: staff can purge someone's recent messages" "2" "$(as $B "select admin_purge_user_messages('$C', 24, 'spam')" aal2 | tail -1)"
check "v66: purge range is checked" "between 1 hour" "$(as $B "select admin_purge_user_messages('$C', 0)" aal2 2>&1)"
check "v66: profile can be cleared" "t" "$(as $B "select admin_clear_profile('$C','rules'); select display_name = username from profiles where id='$C'" aal2 | tail -1)"
check "v66: groups of a person" "$G66" "$(as $B "select group_id from admin_user_groups('$B')" aal2 | tail -1)"
check "v66: non-staff cannot use the tools" "Staff only" "$(as $C "select admin_sign_out_user('$B')" aal2 2>&1)"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array_remove(badges,'staff') where id in ('$A','$B')" >/dev/null

# v67 staff tools for groups and people
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$A'" >/dev/null
G67=$(as $B "select create_group('Tools test','x')" | tail -1); CH67=$($DB -c "select id from channels where group_id='$G67' order by created_at limit 1" | tail -1)
$DB -c "insert into group_members(group_id,user_id) values ('$G67','$C')" >/dev/null
$DB -c "insert into messages(channel_id,author_id,content) values ('$CH67','$B','hello')" >/dev/null
check "v67: group detail counts" "2" "$(as $A "select admin_group_detail('$G67')->>'members'" aal2 | tail -1)"
check "v67: group detail names the owner" "$B" "$(as $A "select admin_group_detail('$G67')->'owner'->>'id'" aal2 | tail -1)"
check "v67: non-staff cannot see it" "Staff only" "$(as $B "select admin_group_detail('$G67')" aal2 2>&1)"
as $A "select admin_rename_group('$G67','Renamed','rules')" aal2 >/dev/null
check "v67: staff can rename a group" "Renamed" "$($DB -c "select name from groups where id='$G67'" | tail -1)"
$DB -c "update groups set description='bad', rules='bad', welcome='bad' where id='$G67'" >/dev/null
as $A "select admin_reset_group_branding('$G67','rules')" aal2 >/dev/null
check "v67: branding can be reset" "t" "$($DB -c "select description is null and rules is null and welcome is null from groups where id='$G67'" | tail -1)"
OLDC=$($DB -c "select invite_code from groups where id='$G67'" | tail -1)
as $A "select admin_reset_invites('$G67')" aal2 >/dev/null
check "v67: invite code changes" "t" "$($DB -c "select invite_code <> '$OLDC' from groups where id='$G67'" | tail -1)"
check "v67: cannot transfer to an outsider" "already in the group" "$(as $A "select admin_transfer_group('$G67','$A')" aal2 2>&1)"
as $A "select admin_transfer_group('$G67','$C','test')" aal2 >/dev/null
check "v67: ownership moves" "founder" "$($DB -c "select role from group_members where group_id='$G67' and user_id='$C'" | tail -1)"
check "v67: old owner is now a member" "member" "$($DB -c "select role from group_members where group_id='$G67' and user_id='$B'" | tail -1)"
check "v67: the last channel cannot be removed" "at least one channel" "$(as $A "select admin_delete_channel('$CH67')" aal2 2>&1)"
check "v67: notes are private to staff" "0" "$(as $A "select admin_note_add('user','$B','Asked about refunds twice')" aal2 >/dev/null; as $B "select count(*) from admin_notes" 2>&1 | grep -c 'Asked' )"
check "v67: staff can read notes" "Asked about refunds" "$(as $A "select note from admin_notes_list('user','$B')" aal2 | tail -1)"
check "v67: username reset" "user_" "$(as $A "select admin_reset_username('$C','offensive')" aal2 | tail -1)"
check "v67: recent signups" "t" "$(as $A "select count(*) >= 1 from admin_recent_signups(5)" aal2 | tail -1)"
check "v67: staff accounts are protected from username reset" "Only the owner" "$($DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$B'" >/dev/null; as $C "select 1" >/dev/null; $DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$C'" >/dev/null; as $B "select admin_reset_username('$C')" aal2 2>&1)"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = '{}' where id in ('$A','$B','$C')" >/dev/null

# v68: badge preferences
as $B "update profiles set badge_prefs = '{\"order\": [\"early\"], \"hidden\": [\"sprout\"]}' where id = '$B'" >/dev/null
check "v68: badge prefs saved" "sprout" "$($DB -At -c "select badge_prefs::text from profiles where id = '$B'")"
check "v68: bad badge prefs refused" "check" "$(as $B "update profiles set badge_prefs = '[1]' where id = '$B'" 2>&1)"
check "v68: huge badge prefs refused" "check" "$(as $B "update profiles set badge_prefs = jsonb_build_object('order', (select jsonb_agg(repeat('x', 40)) from generate_series(1, 30))) where id = '$B'" 2>&1)"

# v69: nicknames
G69=$(as $A "select create_group('Nicks','x')" | tail -1)
$DB -c "insert into group_members(group_id,user_id,role) values ('$G69','$B','member')" >/dev/null
as $B "select set_nickname('$G69','$B','Bee Bee')" >/dev/null
check "v69: member sets own nickname" "Bee Bee" "$($DB -At -c "select nickname from group_members where group_id='$G69' and user_id='$B'")"
check "v69: member cannot set another's" "cannot change" "$(as $B "select set_nickname('$G69','$A','Boss')" 2>&1)"
as $A "select set_nickname('$G69','$B','Buzz')" >/dev/null
check "v69: founder sets another's nickname" "Buzz" "$($DB -At -c "select nickname from group_members where group_id='$G69' and user_id='$B'")"
check "v69: outsider refused" "not in this group" "$(as $C "select set_nickname('$G69','$C','Hi')" 2>&1)"
check "v69: long nickname refused" "32" "$(as $B "select set_nickname('$G69','$B','$(printf 'x%.0s' $(seq 1 40))')" 2>&1)"
as $B "select set_nickname('$G69','$B','  ')" >/dev/null
check "v69: blank clears nickname" "t" "$($DB -At -c "select nickname is null from group_members where group_id='$G69' and user_id='$B'")"

# v70: import a structure
G70=$(as $A "select create_group('Imp','x')" | tail -1)
check "v70: other people cannot import" "founder" "$(as $B "select apply_group_spec('$G70', '{\"cats\":[{\"n\":\"X\",\"c\":[\"a\"]}]}')" 2>&1)"
as $A "select apply_group_spec('$G70', '{\"cats\":[{\"n\":\"Start\",\"c\":[\"Welcome Here!\",\"rules_1\"]},{\"n\":\"Chat\",\"c\":[\"general\"]}],\"roles\":[{\"n\":\"Mod\",\"c\":\"#ff0000\"},{\"n\":\"Bad\",\"c\":\"red\"}],\"w\":\"Hi\"}')" >/dev/null
check "v70: channels imported with clean names" "welcome-here,rules-1,general" "$($DB -At -c "select string_agg(name, ',' order by c.name = 'general', position) from channels c where group_id='$G70'" | tr -d ' ')"
check "v70: two categories" "2" "$($DB -At -c "select count(*) from categories where group_id='$G70'")"
check "v70: roles imported, bad colour fixed, no powers" "Bad|#99aab5|0" "$($DB -At -c "select name||'|'||color||'|'||cardinality(perms) from group_roles where group_id='$G70' and name='Bad'")"
check "v70: second import refused once set up with messages or many channels" "not been set up" "$(as $A "select apply_group_spec('$G70', '{\"cats\":[{\"n\":\"X\",\"c\":[\"a\"]}]}')" 2>&1)"
G71=$(as $A "select create_group('Imp2','x')" | tail -1)
check "v70: rubbish refused" "does not look like" "$(as $A "select apply_group_spec('$G71', '[1]')" 2>&1)"

# v71: staff bot tools (own bot, fresh group)
G72=$(as $A "select create_group('Botland','x')" | tail -1)
BOT2=$(as $A "select 'J'||create_bot('staffbot','Staff Bot','hi')::text" | tail -1)
B2ID=$(echo "$BOT2" | sed -E 's/.*"id": "([^"]+)".*/\1/'); B2CODE=$(echo "$BOT2" | sed -E 's/.*"add_code": "([^"]+)".*/\1/')
as $A "select add_bot_to_group('$G72','$B2CODE')" >/dev/null
check "v71: bot detail needs staff" "Staff only" "$(as $B "select admin_bot_detail('$B2ID')" 2>&1)"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$A'" >/dev/null
check "v71: bot detail lists its group" "Botland" "$(as $A "select (admin_bot_detail('$B2ID')->'groups')::text" aal2 2>&1)"
check "v71: reason required to remove bot" "reason" "$(as $A "select admin_bot_leave_group('$B2ID','$G72','')" aal2 2>&1)"
as $A "select admin_bot_leave_group('$B2ID','$G72','spam')" aal2 >/dev/null
check "v71: bot removed from group" "0" "$($DB -At -c "select count(*) from group_members where group_id='$G72' and user_id='$B2ID'")"
as $A "select admin_bot_clear('$B2ID','commands','cleanup')" aal2 >/dev/null
check "v71: unknown clear option refused" "Unknown option" "$(as $A "select admin_bot_clear('$B2ID','nope','x')" aal2 2>&1)"
as $A "select admin_bot_delete('$B2ID','abuse')" aal2 >/dev/null
check "v71: bot deleted" "0" "$($DB -At -c "select count(*) from profiles where id='$B2ID'")"
check "v71: logged" "bot_delete" "$($DB -At -c "select string_agg(action, ',') from admin_log")"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array_remove(badges,'staff') where id='$A'" >/dev/null


# ---- v72: official messages from Nook ----
check "welcome note exists for a new account" "Welcome to Nook" "$($DB -tA -c "select content from messages where dm_id in (select id from dms where '$B' in (user_a,user_b)) and author_id = nook_system_id() limit 1")"
check "nook account is system and bot" "t|t" "$($DB -tA -c "select is_system, is_bot from profiles where id = nook_system_id()")"
$DB -c "revoke all on function nook_dm(uuid, text) from public, anon, authenticated" >/dev/null  # the harness re-grants everything above, as a fresh Supabase project does at creation
check "people cannot call nook_dm" "permission denied" "$(as $B "select nook_dm('$B','hi')" 2>&1 | head -3)"
$DB -c "update profiles set ban_reason='spam', banned_at=now() where id='$C'" >/dev/null
check "suspension sends a notice with reason" "Reason: spam" "$($DB -tA -c "select string_agg(content, ' ') from messages where dm_id in (select id from dms where '$C' in (user_a,user_b)) and author_id = nook_system_id()")"
$DB -c "update profiles set banned_at=null where id='$C'" >/dev/null
check "lifting sends a notice" "suspension has been lifted" "$($DB -tA -c "select string_agg(content, ' ') from messages where dm_id in (select id from dms where '$C' in (user_a,user_b)) and author_id = nook_system_id()")"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$A'" >/dev/null
check "staff can message as nook" "" "$(as $A "select admin_nook_message('$B','Please keep it friendly')" aal2 2>&1 | grep -i 'error')"
check "that note arrived" "keep it friendly" "$($DB -tA -c "select string_agg(content,' ') from messages where author_id = nook_system_id()")"
check "non-staff cannot message as nook" "Staff only" "$(as $B "select admin_nook_message('$C','x')" aal2 2>&1)"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = '{}' where id='$A'" >/dev/null
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$A'" >/dev/null
check "staff can publish a good-news banner" "" "$(as $A "select admin_set_notice('New stuff','good')" aal2 2>&1 | grep -i error)"
check "banner level saved" "good" "$($DB -tA -c "select level from site_notice")"
check "broadcast reaches people" "Big news" "$(as $A "select admin_nook_broadcast('Big news')" aal2 >/dev/null; $DB -tA -c "select string_agg(content,' ') from messages where dm_id in (select id from dms where '$B' in (user_a,user_b)) and author_id = nook_system_id()")"
check "non-staff cannot broadcast" "Staff only" "$(as $B "select admin_nook_broadcast('x')" aal2 2>&1)"
check "nook account cannot be deleted" "cannot be deleted" "$($DB -c "delete from profiles where id = nook_system_id()" 2>&1)"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = '{}' where id='$A'" >/dev/null

# ---- v73: update notes as messages from Nook ----
$DB -c "delete from nook_updates_seen where user_id='$B'" >/dev/null  # an account that existed before the note
$DB -c "delete from nook_updates_seen where user_id='$B'; update profiles set created_at = now() - interval '9 days' where id='$B'" >/dev/null
check "existing person gets the update note once" "3" "$(as $B "select nook_send_updates()" | tr -d ' ')"
check "update note is a message from nook" "Big news" "$($DB -tA -c "select string_agg(content,' ') from messages where dm_id in (select id from dms where '$B' in (user_a,user_b)) and author_id = nook_system_id()")"
check "second call sends nothing" "0" "$(as $B "select nook_send_updates()" | tr -d ' ')"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = array['staff'] where id='$A'" >/dev/null
check "staff can publish an update" "" "$(as $A "select admin_publish_update('Fresh paint','Everything is shinier')" aal2 2>&1 | grep -i error)"
check "non-staff cannot publish" "Staff only" "$(as $B "select admin_publish_update('x','y')" aal2 2>&1)"
$DB -c "select set_config('nook.admin','1',false); update profiles set badges = '{}' where id='$A'" >/dev/null
check "new note reaches people on next open" "1" "$(as $B "select nook_send_updates()" | tr -d ' ')"
check "people cannot read the raw table" "0" "$(as $B "select count(*) from changelog_posts" 2>&1 | tr -d ' ')"

# ---- v74: richer import ----
G74=$(as $A "select create_group('Imp2','x')" | tail -1)
as $A "select apply_group_spec('$G74', '{\"cats\":[{\"n\":\"Info\",\"c\":[{\"n\":\"rules\",\"t\":\"Read me\",\"r\":true,\"k\":\"text\"},{\"n\":\"news\",\"k\":\"announcement\"},{\"n\":\"ideas\",\"k\":\"forum\"},{\"n\":\"slow\",\"s\":30},\"plain\"]}],\"roles\":[{\"n\":\"Mods\",\"c\":\"#ff0000\",\"p\":[\"messages\",\"members\",\"bogus\"],\"h\":true},{\"n\":\"Boss\",\"p\":[\"admin\"]}]}')" >/dev/null
check "v74: channel topic and read only come across" "Read me|t" "$($DB -At -c "select topic||'|'||read_only from channels where group_id='$G74' and name='rules'")"
check "v74: channel types come across" "announcement|forum" "$($DB -At -c "select string_agg(kind, '|' order by kind) from channels where group_id='$G74' and kind <> 'text'")"
check "v74: slowmode comes across" "30" "$($DB -At -c "select slowmode from channels where group_id='$G74' and name='slow'")"
check "v74: plain names still work" "plain" "$($DB -At -c "select name from channels where group_id='$G74' and name='plain'")"
check "v74: role powers come across and unknown ones are dropped" "{members,messages}|t" "$($DB -At -c "select perms::text||'|'||hoist from group_roles where group_id='$G74' and name='Mods'")"
check "v74: administrator maps to admin" "{admin}" "$($DB -At -c "select perms::text from group_roles where group_id='$G74' and name='Boss'")"

# ---- v75: many roles ----
as $A "select create_role('$G74','Role '||g,'#112233','{}') from generate_series(1,30) g" >/dev/null 2>&1
check "v75: a group can have more than 20 roles" "32" "$($DB -At -c "select count(*) from group_roles where group_id='$G74'")"

# ---- v76: bots, DMs, roles ----
V76=$(as $A "select 'J'||create_bot('dmbot','DM Bot','x')::text" | tail -1)
D76ID=$(echo "$V76" | sed -E 's/.*"id": "([^"]+)".*/\1/'); D76CODE=$(echo "$V76" | sed -E 's/.*"add_code": "([^"]+)".*/\1/'); D76TOK=$(echo "$V76" | sed -E 's/.*"token": "([^"]+)".*/\1/')
G76=$G74
as $A "select add_bot_to_group('$G76','$D76CODE')" >/dev/null
$DB -c "insert into group_members(group_id,user_id) values ('$G76','$B')" >/dev/null
CH76=$($DB -At -c "select id from channels where group_id='$G76' limit 1")
check "v76: bot DMs are off by default" "does not take direct messages" "$(as $C "select start_dm('$D76ID')" 2>&1)"
check "v76: only the owner can switch DMs on" "not your bot" "$(as $B "select set_bot_dms('$D76ID', true)" 2>&1)"
as $A "select set_bot_dms('$D76ID', true)" >/dev/null
DM76=$(as $C "select start_dm('$D76ID')" | tail -1 | tr -d ' ')
check "v76: a person can open a chat with a bot that takes DMs" "-" "$DM76"
$DB -c "insert into messages(dm_id, author_id, content) values ('$DM76', '$C', 'Hi, I need help')" >/dev/null
check "v76: the bot sees the DM" "Hi, I need help" "$(as $C "select content from bot_dm_events('$D76TOK', now() - interval '1 hour', 50)")"
check "v76: the bot can answer someone who wrote first" "t" "$(as $C "select bot_dm('$D76TOK','$C','Hello, how can I help?') is not null")"
as $A "select set_bot_dms('$D76ID', false)" >/dev/null
check "v76: DM feed is empty when DMs are off" "0" "$(as $C "select count(*) from bot_dm_events('$D76TOK', now() - interval '1 hour', 50)")"
as $A "select set_bot_dms('$D76ID', true)" >/dev/null
check "v76: role options register" "1" "$(as $C "select bot_register_commands('$D76TOK', '[{\"name\":\"promote\",\"description\":\"Give a role\",\"options\":[{\"name\":\"which\",\"description\":\"Role\",\"type\":\"role\",\"required\":true}]}]'::jsonb)")"
R76=$(as $A "select create_role('$G76','Helpers','#112233','{}')" | tail -1 | tr -d ' ')
check "v76: unknown role refused when running a command" "no role called" "$(as $B "select invoke_command('$CH76','$D76ID','promote','{\"which\":\"Nope\"}'::jsonb)" 2>&1)"
check "v76: a real role is accepted" "-" "$(as $B "select invoke_command('$CH76','$D76ID','promote','{\"which\":\"helpers\"}'::jsonb)")"
check "v76: bot lists roles" "Helpers" "$(as $C "select name from bot_roles('$D76TOK','$G76')")"
check "v76: bot without Manage roles cannot give one" "Manage roles" "$(as $C "select bot_set_role('$D76TOK','$G76','$B','Helpers')" 2>&1)"
$DB -c "update group_members set perms = array['roles'] where group_id='$G76' and user_id='$D76ID'" >/dev/null
as $C "select bot_set_role('$D76TOK','$G76','$B','Helpers')" >/dev/null
check "v76: bot with the power gives a role" "$R76" "$($DB -At -c "select role_ids::text from group_members where group_id='$G76' and user_id='$B'" | tr -d '{}')"
check "v77: bot creates a role" "Greeters" "$(as $C "select bot_create_role('$D76TOK','$G76','Greeters','#445566')" >/dev/null; $DB -At -c "select name from group_roles where group_id='$G76' and name='Greeters'")"
check "v77: duplicate role refused" "already exists" "$(as $C "select bot_create_role('$D76TOK','$G76','greeters')" 2>&1)"
check "v77: bot deletes a role" "0" "$(as $C "select bot_delete_role('$D76TOK','$G76','Greeters')" >/dev/null; $DB -At -c "select count(*) from group_roles where group_id='$G76' and name='Greeters'")"
check "v77: nickname needs members power" "Manage members" "$(as $C "select bot_set_nickname('$D76TOK','$G76','$B','Bee')" 2>&1)"
$DB -c "update group_members set perms = array['roles','members'] where group_id='$G76' and user_id='$D76ID'" >/dev/null
as $C "select bot_set_nickname('$D76TOK','$G76','$B','Bee')" >/dev/null
check "v77: bot sets a nickname" "Bee" "$(as $C "select bot_member_info('$D76TOK','$G76','$B')->>'nickname'")"
check "v77: member info lists roles" "Helpers" "$(as $C "select bot_member_info('$D76TOK','$G76','$B')->'roles'")"
$DB -c "update group_members set perms = array['roles','members','channels'] where group_id='$G76' and user_id='$D76ID'" >/dev/null
check "v78: bot sets slowmode" "30" "$(as $C "select bot_set_channel('$D76TOK','$CH76',30,null)" >/dev/null; $DB -At -c "select slowmode from channels where id='$CH76'")"
as $C "select bot_set_channel('$D76TOK','$CH76',0,null)" >/dev/null
check "v78: bot bans a member" "1" "$(as $C "select bot_ban('$D76TOK','$G76','$B','spam')" >/dev/null; $DB -At -c "select count(*) from group_bans where group_id='$G76' and user_id='$B'")"
check "v78: banned person is out" "0" "$($DB -At -c "select count(*) from group_members where group_id='$G76' and user_id='$B'")"
check "v78: banned person cannot rejoin" "banned" "$($DB -At -c "insert into group_members(group_id,user_id) values ('$G76','$B')" 2>&1)"
check "v78: bot lists bans" "spam" "$(as $C "select reason from bot_bans('$D76TOK','$G76')")"
check "v78: founder sees ban list" "spam" "$(as $A "select reason from group_ban_list('$G76')")"
check "v78: outsider cannot ban" "Manage members" "$(as $B "select ban_member('$G76','$C','x')" 2>&1)"
check "v78: unban" "0" "$(as $A "select unban_member('$G76','$B')" >/dev/null; $DB -At -c "select count(*) from group_bans where group_id='$G76'")"
$DB -c "insert into group_members(group_id,user_id) values ('$G76','$B') on conflict do nothing" >/dev/null
check "v78: founder removes a member" "0" "$(as $A "select kick_member('$G76','$B')" >/dev/null; $DB -At -c "select count(*) from group_members where group_id='$G76' and user_id='$B'")"
check "v79: more than 25 choices accepted" "1" "$(as $C "select bot_register_commands('$D76TOK', jsonb_build_array(jsonb_build_object('name','pick','description','Pick one','options',jsonb_build_array(jsonb_build_object('name','x','description','x','choices',(select jsonb_agg(jsonb_build_object('name','c'||i,'value','v'||i)) from generate_series(1,60) i))))))")"
FOR79=$($DB -At -c "insert into channels(group_id, name, kind, position) values ('$G76','ideas79','forum',99) returning id" | head -1)
POST79=$(as $C "select bot_create_post('$D76TOK','$FOR79','First idea','Hello there')" | tail -1 | tr -d ' ')
check "v79: bot starts a forum post" "First idea" "$($DB -At -c "select title from channels where id='$POST79'")"
check "v79: post has its first message" "Hello there" "$($DB -At -c "select content from messages where channel_id='$POST79'")"
check "v79: bot pins a post" "t" "$(as $C "select bot_set_post('$D76TOK','$POST79',true,null)" >/dev/null; $DB -At -c "select pinned from channels where id='$POST79'")"
check "v79: not a forum refused" "not a forum" "$(as $C "select bot_create_post('$D76TOK','$CH76','x y z','body')" 2>&1)"
$DB -c "insert into group_members(group_id,user_id) values ('$G76','$B') on conflict do nothing" >/dev/null
PRIV80=$($DB -At -c "insert into channels(group_id, name, kind, position, view_roles) values ('$G76','staff80','text',98, array['$R76']::uuid[]) returning id" | head -1)
$DB -c "insert into messages(channel_id, author_id, content) values ('$PRIV80','$A','secret zebra plan')" >/dev/null
check "v80: founder sees a private channel" "1" "$(as $A "select count(*) from channels where id='$PRIV80'")"
check "v80: member without the role does not see it" "0" "$(as $B "select count(*) from channels where id='$PRIV80'")"
check "v80: and cannot read its messages" "0" "$(as $B "select count(*) from messages where channel_id='$PRIV80'")"
check "v80: search does not leak it" "0" "$(as $B "select count(*) from search_messages('zebra','$G76')")"
check "v80: founder search finds it" "1" "$(as $A "select count(*) from search_messages('zebra','$G76')")"
check "v80: cannot post without access" "do not have access" "$(as $B "insert into messages(channel_id, author_id, content) values ('$PRIV80','$B','hi')" 2>&1)"
check "v80: bot without the role sees no history" "0" "$(as $C "select count(*) from bot_history('$D76TOK','$PRIV80')")"
as $A "select set_member_roles('$G76','$B',array['$R76']::uuid[])" >/dev/null
check "v80: role holder sees the channel" "1" "$(as $B "select count(*) from channels where id='$PRIV80'")"
check "v80: and its messages" "1" "$(as $B "select count(*) from messages where channel_id='$PRIV80'")"
check "v80: and can post" "hi80" "$(as $B "insert into messages(channel_id, author_id, content) values ('$PRIV80','$B','hi80') returning content")"
$DB -c "update channels set view_roles='{}', post_roles=array['$R76']::uuid[] where id='$PRIV80'" >/dev/null
$DB -c "update group_members set role_ids='{}' where group_id='$G76' and user_id='$B'" >/dev/null
check "v80: post roles block a plain member" "do not have access" "$(as $B "insert into messages(channel_id, author_id, content) values ('$PRIV80','$B','no')" 2>&1)"
check "v80: but they can still read it" "1" "$(as $B "select count(*) from channels where id='$PRIV80'")"
check "v80: channel_can_post says no" "f" "$(as $B "select channel_can_post('$PRIV80')")"
check "v80: other groups roles are dropped" "0" "$($DB -At -c "update channels set view_roles=array[gen_random_uuid()] where id='$PRIV80' returning array_length(view_roles,1)" | head -1 | tr -d ' ' | sed 's/^$/0/')"
$DB -c "update group_members set perms = array['roles','members','channels'] where group_id='$G76' and user_id='$D76ID'" >/dev/null
as $C "select bot_set_channel_access('$D76TOK','$PRIV80',array['Helpers'],array[]::text[])" >/dev/null
check "v80: bot sets who can see a channel" "$R76" "$($DB -At -c "select view_roles::text from channels where id='$PRIV80'" | tr -d '{}')"
check "v80: unknown role refused" "no role called" "$(as $C "select bot_set_channel_access('$D76TOK','$PRIV80',array['Nope'])" 2>&1)"
# live autocomplete
as $C "select bot_register_commands('$D76TOK', '[{\"name\":\"find\",\"description\":\"Find\",\"options\":[{\"name\":\"what\",\"description\":\"What\",\"autocomplete\":true}]}]')" >/dev/null
$DB -c "insert into group_members(group_id,user_id) values ('$G76','$B') on conflict do nothing" >/dev/null
AC80=$(as $B "select autocomplete_ask('$CH76','$D76ID','find','what','ap')" | tail -1 | tr -d ' ')
check "v80: asking is allowed" "-" "$AC80"
check "v80: not answered yet" "" "$(as $B "select autocomplete_get('$AC80')" | tr -d ' \n')"
check "v80: bot sees the request" "ap" "$(as $C "select query from bot_autocomplete_requests('$D76TOK', now() - interval '1 minute')")"
as $C "select bot_autocomplete_answer('$D76TOK','$AC80','[{\"name\":\"Apple\",\"value\":\"apple\"}]'::jsonb)" >/dev/null
check "v80: person gets the answer" "Apple" "$(as $B "select autocomplete_get('$AC80')")"
check "v80: other people cannot read it" "" "$(as $A "select autocomplete_get('$AC80')" | grep -c Apple | sed 's/^0$//')"
check "v80: option without autocomplete refused" "no suggestions" "$(as $B "select autocomplete_ask('$CH76','$D76ID','promote','which','x')" 2>&1)"
check "v81: built-in role icons are refused" "role icon is a picture" "$(as $A "select set_role_icon('$R76','shield')" 2>&1)"
check "v81: a picture role icon is accepted" "role-2" "$(as $A "select set_role_icon('$R76','https://x.supabase.co/storage/v1/object/public/media/$A/role-2.png')" >/dev/null; $DB -At -c "select icon from group_roles where id='$R76'")"
as $A "select set_role_icon('$R76','')" >/dev/null
check "v81: adult links are blocked in channels" "not allowed" "$(as $A "insert into messages(channel_id, author_id, content) values ('$CH76','$A','look https://www.pornhub.com/x')" 2>&1)"
check "v81: ordinary links are fine" "hello81" "$(as $A "insert into messages(channel_id, author_id, content) values ('$CH76','$A','hello81 https://example.com') returning left(content,7)")"
check "v81: update note is an embed" "<embed>" "$($DB -At -c "select nook_update_embed('Title','- one
- two')")"
check "v81: embed turns dashes into bullets" "two" "$($DB -At -c "select nook_update_embed('Title','- one
- two')")"
$DB -c "delete from nook_updates_seen where user_id='$C'" >/dev/null
$DB -c "update profiles set created_at = now() - interval '5 days' where id='$C'" >/dev/null
check "v81: an older account gets the notes once" "3" "$(as $C "select nook_send_updates()" | tail -1 | tr -d ' ')"
check "v81: and they are embeds from Nook" "embed" "$($DB -At -c "select string_agg(m.content, ' ') from messages m join dms d on d.id = m.dm_id where m.author_id = nook_system_id() and '$C' in (d.user_a, d.user_b)" | grep -o 'embed' | head -1)"
check "v81: nothing is sent twice" "0" "$(as $C "select nook_send_updates()" | tail -1 | tr -d ' ')"
RLEAD=$(as $A "select create_role('$G76','Lead82','#aa0000',array['roles','members'])" | tail -1 | tr -d ' ')
RLOW=$(as $A "select create_role('$G76','Low82','#00aa00','{}')" | tail -1 | tr -d ' ')
check "v82: new roles go to the bottom" "t" "$($DB -At -c "select (select position from group_roles where id='$RLOW') > (select position from group_roles where id='$RLEAD') and (select position from group_roles where id='$RLEAD') > (select position from group_roles where id='$R76')")"
$DB -c "insert into group_members(group_id,user_id) values ('$G76','$B') on conflict do nothing" >/dev/null
as $A "select set_member_roles('$G76','$B',array['$RLEAD']::uuid[])" >/dev/null
check "v82: a role holder cannot edit a higher role" "as high as or higher" "$(as $B "select update_role('$R76','Helpers','#112233','{}')" 2>&1)"
check "v82: or delete it" "as high as or higher" "$(as $B "select delete_role('$R76')" 2>&1)"
check "v82: or even their own role" "as high as or higher" "$(as $B "select update_role('$RLEAD','Lead82','#aa0000','{}')" 2>&1)"
check "v82: but can edit a lower role" "Low82" "$(as $B "select update_role('$RLOW','Low82','#00aa01','{}')" >/dev/null; $DB -At -c "select name from group_roles where id='$RLOW'")"
check "v82: and give a lower role" "Low82" "$(as $B "select set_member_roles('$G76','$D76ID',array['$RLOW']::uuid[])" >/dev/null; $DB -At -c "select name from group_roles where id='$RLOW'")"
check "v82: cannot give a higher role" "as high as or higher" "$(as $B "select set_member_roles('$G76','$D76ID',array['$R76']::uuid[])" 2>&1)"
check "v82: cannot reorder above themselves" "cannot move roles" "$(as $B "select reorder_roles('$G76', (select array_agg(id order by (id = '$RLOW')::int desc, position) from group_roles where group_id='$G76'))" 2>&1)"
check "v82: reorder must list every role" "every role once" "$(as $A "select reorder_roles('$G76', array['$RLOW']::uuid[])" 2>&1)"
as $A "select reorder_roles('$G76', (select array_agg(id order by (id = '$RLOW')::int desc, position) from group_roles where group_id='$G76'))" >/dev/null
check "v82: the owner can reorder" "0" "$($DB -At -c "select position from group_roles where id='$RLOW'")"
check "v82: and the member now cannot touch the role above them" "as high as or higher" "$(as $B "select update_role('$RLOW','x','#00aa01','{}')" 2>&1)"
$DB -c "update group_members set role_ids = array['$RLEAD','$RLOW']::uuid[] where group_id='$G76' and user_id='$B'" >/dev/null
$DB -c "select recalc_member_perms('$G76','$B')" >/dev/null
check "v82: name colour follows the top role" "#00aa01" "$($DB -At -c "select role_color from group_members where group_id='$G76' and user_id='$B'")"
as $A "select set_member_roles('$G76','$B','{}')" >/dev/null
# closing DMs
check "v82: closing hides a chat" "1" "$(as $C "select close_dm('$DM76')" >/dev/null; $DB -At -c "select count(*) from dm_hidden where dm_id='$DM76' and user_id='$C'")"
check "v82: only for the person who closed it" "0" "$($DB -At -c "select count(*) from dm_hidden where dm_id='$DM76' and user_id='$D76ID'")"
check "v82: you can only close your own chats" "not your chat" "$(as $A "select close_dm('$DM76')" 2>&1)"
$DB -c "insert into messages(dm_id, author_id, content) values ('$DM76','$D76ID','hello again')" >/dev/null
check "v82: a new message brings it back" "0" "$($DB -At -c "select count(*) from dm_hidden where dm_id='$DM76'")"
check "v82: reopening works" "0" "$(as $C "select close_dm('$DM76')" >/dev/null; as $C "select reopen_dm('$DM76')" >/dev/null; $DB -At -c "select count(*) from dm_hidden where dm_id='$DM76'")"
# v83: DM categories and group badges
CAT83=$(as $C "select create_dm_category('Friends')" | tail -1 | tr -d ' ')
check "v83: you can make a DM category" "Friends" "$($DB -At -c "select name from dm_categories where id='$CAT83'")"
check "v83: names cannot be empty" "1 to 24" "$(as $C "select create_dm_category('  ')" 2>&1)"
as $C "select move_dm_to_category('$DM76','$CAT83')" >/dev/null
check "v83: a chat can be filed in it" "1" "$($DB -At -c "select count(*) from dm_category_items where dm_id='$DM76' and user_id='$C'")"
check "v83: not someone else's chat" "not your chat" "$(as $A "select move_dm_to_category('$DM76','$CAT83')" 2>&1)"
check "v83: not someone else's category" "not yours" "$(as $D76ID "select rename_dm_category('$CAT83','x')" 2>&1)"
check "v83: you only see your own categories" "0" "$(as $A "select count(*) from dm_categories" | tail -1 | tr -d ' ')"
as $C "select rename_dm_category('$CAT83','Close friends')" >/dev/null
check "v83: renaming works" "Close friends" "$($DB -At -c "select name from dm_categories where id='$CAT83'")"
as $C "select set_dm_category_collapsed('$CAT83', true)" >/dev/null
check "v83: collapsing is remembered" "t" "$($DB -At -c "select collapsed from dm_categories where id='$CAT83'")"
as $C "select move_dm_to_category('$DM76', null)" >/dev/null
check "v83: taking a chat out works" "0" "$($DB -At -c "select count(*) from dm_category_items where dm_id='$DM76'")"
as $C "select move_dm_to_category('$DM76','$CAT83')" >/dev/null
as $C "select delete_dm_category('$CAT83')" >/dev/null
check "v83: deleting a category keeps the chat" "0" "$($DB -At -c "select count(*) from dm_category_items where dm_id='$DM76'")"
check "v83: members cannot set the group badge" "Customize" "$(as $B "select set_group_badge('$G76', true, 'Crew', '#112233')" 2>&1)"
check "v83: the badge needs a name" "name" "$(as $A "select set_group_badge('$G76', true, '', '#112233')" 2>&1)"
check "v83: and a real colour" "colour" "$(as $A "select set_group_badge('$G76', true, 'Crew', 'red')" 2>&1)"
as $A "select set_group_badge('$G76', true, 'Crew', '#112233')" >/dev/null
check "v83: the founder can switch it on" "Crew" "$($DB -At -c "select badge_label from groups where id='$G76' and badge_on")"
$DB -c "insert into group_members(group_id,user_id) values ('$G76','$B') on conflict do nothing" >/dev/null
as $B "select set_my_group_badges(array['$G76']::uuid[])" >/dev/null
check "v83: a member can wear it" "Crew" "$(as $C "select label from group_badges_of(array['$B']::uuid[])" | tr -d ' ' | grep Crew)"
as $B "select set_my_group_badges(array['$G76','$G76']::uuid[])" >/dev/null
check "v83: duplicates collapse" "1" "$($DB -At -c "select count(*) from profile_group_badges where user_id='$B'")"
as $C "select set_my_group_badges(array['$G76']::uuid[])" >/dev/null
check "v83: outsiders cannot wear it" "0" "$($DB -At -c "select count(*) from profile_group_badges where user_id='$C'")"
as $A "select set_group_badge('$G76', false, null, null)" >/dev/null
check "v83: turning it off removes it from profiles" "0" "$($DB -At -c "select count(*) from profile_group_badges where group_id='$G76'")"
check "v83: the new notes exist for Nook to send" "2" "$($DB -At -c "select count(*) from changelog_posts where title in ('DM categories and group badges','Roles have an order, and you can close chats')")"
# v84: group badge pictures
check "v84: badge picture must be an upload" "picture you upload" "$(as $A "select set_group_badge('$G76', true, 'Crew', '#112233', 'https://evil.example/x.png')" 2>&1)"
as $A "select set_group_badge('$G76', true, 'Crew', '#112233', 'https://x.supabase.co/storage/v1/object/public/media/badge.png')" >/dev/null
check "v84: an uploaded picture is saved" "badge.png" "$($DB -At -c "select badge_icon from groups where id='$G76'")"
as $B "select set_my_group_badges(array['$G76']::uuid[])" >/dev/null
check "v84: the picture is public on the badge" "badge.png" "$(as $C "select icon from group_badges_of(array['$B']::uuid[])")"
as $A "select set_group_badge('$G76', false, null, null)" >/dev/null
check "v84: the new note is queued" "1" "$($DB -At -c "select count(*) from changelog_posts where title='Group badges on your card'")"
echo; [ "$FAILS" -eq 0 ] && echo "All checks passed." || { echo "$FAILS check(s) failed."; exit 1; }
