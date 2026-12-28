/* push-events.js - turns a Supabase database-webhook event into "who gets which notification".
   Everything about WHO is decided here on the server from the database rows - never from anything the browser sent. */
"use strict";
const core = require("./push-core");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (s) => typeof s === "string" && UUID.test(s);
/* ids of conversations / networks / messages may be uuid OR a plain number depending on how the table was made - accept both */
const isId = (s) => (typeof s === "string" || typeof s === "number") && /^[A-Za-z0-9_-]{1,64}$/.test(String(s));
/* a skipped event always says WHY, so the app (and the Vercel log) can show the reason instead of failing silently */
const skip = (reason) => ({ skip: reason });
const trunc = (s, n) => { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "\u2026" : s; };
const LABEL = { flash: "Flash", post: "post", idea: "idea", launch: "launch", tool: "tool", startup: "startup news", project: "project" };

/* null = no such row; { __err } = the database refused the read (reported to the app so the real reason is visible) */
async function one(table, query) { try { const r = await core.sbGet(table + "?" + query + "&limit=1"); return r[0] || null; } catch (e) { console.error("push-events read " + table + ":", e && e.message); return { __err: String((e && e.message) || "error").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 40) }; } }
async function nameOf(id) { if (!isUuid(id)) return "Someone"; const p = await one("profiles", "select=name&id=eq." + id); return (p && !p.__err && p.name) || "Someone"; }
/* the number for the app icon: unread chat messages + unread notifications of this person (same sums the app itself shows).
   Never delays or blocks an alert: it gives up after 1.5 s and the alert goes out without a number. */
async function unreadTotal(uid) {
  if (!isUuid(uid)) return undefined;
  const work = (async () => {
    const convs = await core.sbGet("conversations?select=id&or=(user_a.eq." + uid + ",user_b.eq." + uid + ")&limit=500");
    const ids = convs.map((c) => c.id).filter(isId);
    const [msgs, nots] = await Promise.all([
      ids.length ? core.sbGet("messages?select=id&conversation_id=" + core.inList(ids) + "&sender_id=neq." + uid + "&seen=eq.false&limit=100") : [],
      core.sbGet("notifications?select=id&recipient_id=eq." + uid + "&read=eq.false&limit=100")
    ]);
    return msgs.length + nots.length;
  })().catch((x) => { console.error("push-events unread:", x && x.message); return undefined; });
  return Promise.race([work, new Promise((ok) => setTimeout(() => ok(undefined), 1500))]);
}
const hash32 = (s) => require("crypto").createHash("sha1").update(String(s)).digest("base64url").slice(0, 24);

async function build(event) {
  if (!event || !event.record) return skip("not_an_insert");
  const rec = event.record, table = event.table;

  /* audio calls: a ringing call (INSERT) and a missed call (UPDATE to "missed"). Only the call's own row is used - never anything the browser sent. */
  if (table === "calls") {
    if (!isUuid(rec.started_by) || !isId(rec.id)) return skip("bad_call_ids");
    const missed = event.type === "UPDATE" && rec.status === "missed";
    if (event.type !== "INSERT" && !missed) return skip("call_not_alertable");
    if (event.type === "INSERT" && rec.status && rec.status !== "ringing" && rec.status !== "active") return skip("call_not_open");
    const who = await nameOf(rec.started_by);
    if (rec.kind === "direct") {
      if (!isUuid(rec.callee_id) || rec.callee_id === rec.started_by) return skip("no_recipient");
      if (missed) return { kind: "messages", recipients: [rec.callee_id], opts: { urgency: "high", ttl: 86400 },
        payload: { title: who, body: "Missed voice call", tag: "callmiss-" + rec.id, url: "/#open~chat~" + rec.started_by, ts: Date.now(), kind: "message", mid: "m" + rec.id } };
      return { kind: "messages", recipients: [rec.callee_id], opts: { urgency: "high", ttl: 45 },      /* a ring that is older than 45 s is useless: let the push service drop it */
        payload: { title: who, body: "Incoming voice call", tag: "call-" + rec.id, url: "/#open~call~" + rec.id, ts: Date.now(), kind: "call", mid: String(rec.id) } };
    }
    if (rec.kind === "network" && !missed) {
      if (!isId(rec.network_id)) return skip("bad_call_ids");
      const [net, memberRows] = await Promise.all([
        one("networks", "select=name,owner_id&id=eq." + encodeURIComponent(rec.network_id)),
        core.sbGet("network_members?select=user_id&network_id=eq." + encodeURIComponent(rec.network_id) + "&limit=500").catch((e) => { console.error("push-events read network_members:", e && e.message); return null; })
      ]);
      if (net && net.__err) return skip("db_networks_" + net.__err);
      if (!net) return skip("network_not_found");
      if (!memberRows) return skip("members_unreadable");
      const members = memberRows.map((m) => m.user_id);
      if (isUuid(net.owner_id) && members.indexOf(net.owner_id) < 0) members.push(net.owner_id);
      const to = members.filter((id) => isUuid(id) && id !== rec.started_by);
      if (!to.length) return skip("no_recipient");
      return { kind: "networks", recipients: to, opts: { urgency: "high", ttl: 120 },
        payload: { title: trunc(net.name || "Founder Network", 60), body: who + " started a voice call", tag: "netcall-" + rec.id, url: "/#open~call~" + rec.id, ts: Date.now(), kind: "call", mid: String(rec.id) } };
    }
    return skip("call_not_alertable");
  }
  if (event.type !== "INSERT") return skip("not_an_insert");

  if (table === "messages") {
    if (rec.deleted_at) return skip("message_deleted");
    if (!isId(rec.conversation_id) || !isUuid(rec.sender_id)) return skip("bad_message_ids");
    const [conv, name] = await Promise.all([one("conversations", "select=user_a,user_b&id=eq." + encodeURIComponent(rec.conversation_id)), nameOf(rec.sender_id)]);   /* asked together, not one after the other */
    if (conv && conv.__err) return skip("db_conversations_" + conv.__err);
    if (!conv) return skip("conversation_not_found");
    if (conv.user_a !== rec.sender_id && conv.user_b !== rec.sender_id) return skip("sender_not_in_conversation");
    const to = conv.user_a === rec.sender_id ? conv.user_b : conv.user_a;
    if (!isUuid(to) || to === rec.sender_id) return skip("no_recipient");
    /* no "Topic" header on chat alerts: the phone already replaces older alerts of the same chat through the notification tag */
    const unread = await unreadTotal(to);
    return { kind: "messages", recipients: [to], opts: { urgency: "high", ttl: 86400 },
      payload: { title: name, body: rec.text ? trunc(rec.text, 140) : "Sent you a photo", tag: "chat-" + rec.conversation_id, url: "/#open~chat~" + rec.sender_id, ts: Date.now(), kind: "message", mid: rec.id != null ? String(rec.id) : undefined, unread: unread == null ? undefined : Math.max(1, unread) } };
  }

  if (table === "network_messages") {
    if (rec.deleted_at) return skip("message_deleted");
    if (!isId(rec.network_id) || !isUuid(rec.sender_id)) return skip("bad_message_ids");
    const [net, memberRows, name] = await Promise.all([
      one("networks", "select=name,owner_id&id=eq." + encodeURIComponent(rec.network_id)),
      core.sbGet("network_members?select=user_id&network_id=eq." + encodeURIComponent(rec.network_id) + "&limit=500").catch((e) => { console.error("push-events read network_members:", e && e.message); return null; }),
      nameOf(rec.sender_id)
    ]);
    if (net && net.__err) return skip("db_networks_" + net.__err);
    if (!net) return skip("network_not_found");
    if (!memberRows) return skip("members_unreadable");
    let members = memberRows.map((m) => m.user_id);
    if (isUuid(net.owner_id) && members.indexOf(net.owner_id) < 0) members.push(net.owner_id);
    const to = members.filter((id) => isUuid(id) && id !== rec.sender_id);
    if (!to.length) return skip("no_recipient");
    return { kind: "networks", recipients: to, opts: { urgency: "high", ttl: 43200 },
      payload: { title: trunc(net.name || "Founder Network", 60), body: name + ": " + (rec.text ? trunc(rec.text, 120) : "sent a photo"), tag: "net-" + rec.network_id, url: "/#open~network~" + rec.network_id, ts: Date.now(), kind: "network", mid: rec.id != null ? String(rec.id) : undefined } };
  }

  if (table === "network_invites") {
    if (rec.status && rec.status !== "pending") return skip("invite_not_pending");
    if (!isUuid(rec.invited_user_id) || !isId(rec.network_id)) return skip("bad_invite_ids");
    const net0 = await one("networks", "select=name&id=eq." + encodeURIComponent(rec.network_id)), net = net0 && !net0.__err ? net0 : null;
    const who = await nameOf(rec.invited_by);
    return { kind: "networks", recipients: [rec.invited_user_id], opts: { urgency: "high", ttl: 172800 },
      payload: { title: "Network invitation", body: who + " invited you to join " + trunc((net && net.name) || "a Founder Network", 60), tag: "netinv-" + rec.id, url: "/#open~netinvites", ts: Date.now(), kind: "invite" } };
  }

  if (table === "notifications") {
    const type = String(rec.type || "").toLowerCase();
    if (type === "message") return skip("handled_by_messages_table");        /* chat messages are handled by the messages table */
    if (!isUuid(rec.recipient_id) || rec.recipient_id === rec.actor_id) return skip("no_recipient");
    const name = await nameOf(rec.actor_id), label = LABEL[String(rec.post_type || "post").toLowerCase()] || "post";
    let body;
    if (type === "like") body = name + " liked your " + label;
    else if (type === "comment") body = rec.preview ? name + " commented: \u201c" + trunc(rec.preview, 90) + "\u201d" : name + " commented on your " + label;
    else if (type === "reply") body = rec.preview ? name + " replied: \u201c" + trunc(rec.preview, 90) + "\u201d" : name + " replied to your comment";
    else if (type === "flash") body = name + " posted a Flash";
    else if (type === "follow") body = name + " started following you";
    else body = name + " interacted with your " + label;
    let url = "/#open~notifications";
    if (type === "follow" && isUuid(rec.actor_id)) url = "/#open~profile~" + rec.actor_id;
    else if (rec.post_type && rec.post_id && /^[\w-]{1,64}$/.test(String(rec.post_id)) && /^[\w-]{1,20}$/.test(String(rec.post_type))) url = "/#share~" + rec.post_type + "~" + rec.post_id;
    if (/^(streak|idle|challenge|opportunity|promo)$/.test(type)) { body = String(rec.preview || "").slice(0, 140); if (type === "idle") url = "/#open~people"; else if (!rec.post_id) url = "/#home"; }
    const unreadA = await unreadTotal(rec.recipient_id);
    return { kind: "activity", recipients: [rec.recipient_id], opts: { urgency: type === "like" ? "normal" : "high", ttl: 172800 },
      payload: { title: "The EliteFounders", body, tag: "ef-" + rec.id, url, ts: Date.now(), kind: "activity", mid: rec.id != null ? String(rec.id) : undefined, unread: unreadA == null ? undefined : Math.max(1, unreadA) } };
  }
  return skip("unknown_table");
}

module.exports = { build, isUuid, isId, trunc };
