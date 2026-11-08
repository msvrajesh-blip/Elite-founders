/* push-events.js - turns a Supabase database-webhook event into "who gets which notification".
   Everything about WHO is decided here on the server from the database rows - never from anything the browser sent. */
"use strict";
const core = require("./push-core");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (s) => typeof s === "string" && UUID.test(s);
const trunc = (s, n) => { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "\u2026" : s; };
const LABEL = { post: "post", idea: "idea", launch: "launch", tool: "tool", startup: "startup news", project: "project" };

async function one(table, query) { try { const r = await core.sbGet(table + "?" + query + "&limit=1"); return r[0] || null; } catch (e) { return null; } }
async function nameOf(id) { if (!isUuid(id)) return "Someone"; const p = await one("profiles", "select=name&id=eq." + id); return (p && p.name) || "Someone"; }
const hash32 = (s) => require("crypto").createHash("sha1").update(String(s)).digest("base64url").slice(0, 24);

async function build(event) {
  if (!event || event.type !== "INSERT" || !event.record) return null;
  const rec = event.record, table = event.table;

  if (table === "messages") {
    if (rec.deleted_at || !isUuid(rec.conversation_id) || !isUuid(rec.sender_id)) return null;
    const conv = await one("conversations", "select=user_a,user_b&id=eq." + rec.conversation_id);
    if (!conv || (conv.user_a !== rec.sender_id && conv.user_b !== rec.sender_id)) return null;
    const to = conv.user_a === rec.sender_id ? conv.user_b : conv.user_a;
    if (!isUuid(to) || to === rec.sender_id) return null;
    const name = await nameOf(rec.sender_id);
    return { kind: "messages", recipients: [to], opts: { urgency: "high", ttl: 86400, topic: "c" + hash32(rec.conversation_id) },
      payload: { title: name, body: rec.text ? trunc(rec.text, 140) : "Sent you a photo", tag: "chat-" + rec.conversation_id, url: "/#open~chat~" + rec.sender_id, ts: Date.now(), kind: "message" } };
  }

  if (table === "network_messages") {
    if (rec.deleted_at || !isUuid(rec.network_id) || !isUuid(rec.sender_id)) return null;
    const net = await one("networks", "select=name,owner_id&id=eq." + rec.network_id);
    if (!net) return null;
    let members = [];
    try { members = (await core.sbGet("network_members?select=user_id&network_id=eq." + rec.network_id + "&limit=500")).map((m) => m.user_id); } catch (e) { return null; }
    if (isUuid(net.owner_id) && members.indexOf(net.owner_id) < 0) members.push(net.owner_id);
    const to = members.filter((id) => isUuid(id) && id !== rec.sender_id);
    if (!to.length) return null;
    const name = await nameOf(rec.sender_id);
    return { kind: "networks", recipients: to, opts: { urgency: "normal", ttl: 43200, topic: "n" + hash32(rec.network_id) },
      payload: { title: trunc(net.name || "Founder Network", 60), body: name + ": " + (rec.text ? trunc(rec.text, 120) : "sent a photo"), tag: "net-" + rec.network_id, url: "/#open~network~" + rec.network_id, ts: Date.now(), kind: "network" } };
  }

  if (table === "network_invites") {
    if (rec.status && rec.status !== "pending") return null;
    if (!isUuid(rec.invited_user_id) || !isUuid(rec.network_id)) return null;
    const net = await one("networks", "select=name&id=eq." + rec.network_id);
    const who = await nameOf(rec.invited_by);
    return { kind: "networks", recipients: [rec.invited_user_id], opts: { urgency: "normal", ttl: 172800 },
      payload: { title: "Network invitation", body: who + " invited you to join " + trunc((net && net.name) || "a Founder Network", 60), tag: "netinv-" + rec.id, url: "/#open~netinvites", ts: Date.now(), kind: "invite" } };
  }

  if (table === "notifications") {
    const type = String(rec.type || "").toLowerCase();
    if (type === "message") return null;                         /* chat messages are handled by the messages table */
    if (!isUuid(rec.recipient_id) || rec.recipient_id === rec.actor_id) return null;
    const name = await nameOf(rec.actor_id), label = LABEL[String(rec.post_type || "post").toLowerCase()] || "post";
    let body;
    if (type === "like") body = name + " liked your " + label;
    else if (type === "comment") body = rec.preview ? name + " commented: \u201c" + trunc(rec.preview, 90) + "\u201d" : name + " commented on your " + label;
    else if (type === "reply") body = rec.preview ? name + " replied: \u201c" + trunc(rec.preview, 90) + "\u201d" : name + " replied to your comment";
    else if (type === "follow") body = name + " started following you";
    else body = name + " interacted with your " + label;
    let url = "/#open~notifications";
    if (type === "follow" && isUuid(rec.actor_id)) url = "/#open~profile~" + rec.actor_id;
    else if (rec.post_type && rec.post_id && /^[\w-]{1,64}$/.test(String(rec.post_id)) && /^[\w-]{1,20}$/.test(String(rec.post_type))) url = "/#share~" + rec.post_type + "~" + rec.post_id;
    return { kind: "activity", recipients: [rec.recipient_id], opts: { urgency: "normal", ttl: 172800 },
      payload: { title: "The EliteFounders", body, tag: "ef-" + rec.id, url, ts: Date.now(), kind: "activity" } };
  }
  return null;
}

module.exports = { build, isUuid, trunc };
