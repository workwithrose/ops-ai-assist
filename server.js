const express = require("express");
const cors = require("cors");
const fetch = (...args) => import("node-fetch").then(({ default: f }) => f(...args));

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// ── ClickUp ──────────────────────────────────────────────
app.get("/clickup/tasks", async (req, res) => {
  const key = process.env.CLICKUP_API_KEY;
  const teamId = process.env.CLICKUP_TEAM_ID;
  if (!key || !teamId) return res.status(400).json({ error: "ClickUp not configured" });

  try {
    const r = await fetch(
      `https://api.clickup.com/api/v2/team/${teamId}/task?assignees[]=${process.env.CLICKUP_USER_ID || ""}&statuses[]=in%20progress&statuses[]=open&due_date_gt=${Date.now() - 7 * 86400000}`,
      { headers: { Authorization: key } }
    );
    const data = await r.json();
    const tasks = (data.tasks || []).map(t => ({
      id: t.id,
      text: t.name,
      status: t.status?.status || "open",
      priority: t.priority?.priority || "normal",
      due: t.due_date ? new Date(Number(t.due_date)).toLocaleDateString() : null,
      url: t.url,
      tag: t.tags?.[0]?.name || "light"
    }));
    res.json({ tasks });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Slack ─────────────────────────────────────────────────
app.get("/slack/eod", async (req, res) => {
  const token = process.env.SLACK_BOT_TOKEN;
  const channel = process.env.SLACK_EOD_CHANNEL_ID;
  if (!token || !channel) return res.status(400).json({ error: "Slack not configured" });

  try {
    const yesterday = Math.floor((Date.now() - 86400000) / 1000);
    const r = await fetch(
      `https://slack.com/api/conversations.history?channel=${channel}&oldest=${yesterday}&limit=20`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await r.json();
    if (!data.ok) return res.status(400).json({ error: data.error });

    const messages = (data.messages || [])
      .filter(m => !m.bot_id)
      .map(m => ({
        text: m.text,
        time: new Date(Number(m.ts) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        user: m.user
      }));
    res.json({ messages });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Fathom ────────────────────────────────────────────────
app.get("/fathom/actions", async (req, res) => {
  const key = process.env.FATHOM_API_KEY;
  if (!key) return res.status(400).json({ error: "Fathom not configured" });

  try {
    const r = await fetch("https://api.fathom.video/v1/calls?limit=5", {
      headers: { Authorization: `Bearer ${key}` }
    });
    const data = await r.json();
    const calls = data.calls || data.data || [];

    // Collect action items from recent calls
    const actions = [];
    for (const call of calls.slice(0, 3)) {
      const detail = await fetch(`https://api.fathom.video/v1/calls/${call.id}`, {
        headers: { Authorization: `Bearer ${key}` }
      }).then(r => r.json());
      (detail.action_items || []).forEach(a => {
        actions.push({ text: a.text || a.title, call: call.title || "Recent meeting" });
      });
    }
    res.json({ actions });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Health check ──────────────────────────────────────────
app.get("/", (req, res) => res.json({ status: "Flourish backend running ✓" }));

app.listen(PORT, () => console.log(`Flourish backend listening on port ${PORT}`));
