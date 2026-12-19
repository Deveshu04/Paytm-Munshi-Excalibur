<div align="center">

# Paytm Munshi

**An AI accountant on the Paytm Soundbox that turns the merchants Paytm can't lend to into borrowers in 90 days.**

Built by **Team Excalibur** for the [Paytm Build for India AI Hackathon, Gurugram](https://devsemble.com/hackathons/paytm-build-for-india-ai-hackathon-gurugram-by-paytm)
Theme: *Credit: Grow the Book and the Segments*

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-0-00BAF2)
![LLM](https://img.shields.io/badge/LLM-Anthropic%20%7C%20OpenAI%20%7C%20Gemini-002E6E)
![Languages](https://img.shields.io/badge/languages-7%20Indian-00BAF2)
![Status](https://img.shields.io/badge/status-hackathon%20prototype-orange)

<a href="docs/media/paytm-munshi-demo.mp4">
  <img src="docs/media/demo-poster.png" alt="Watch the 60-second Paytm Munshi demo" width="820">
</a>

**[Watch the 60-second demo](docs/media/paytm-munshi-demo.mp4)** (sound on)

</div>

---

## The problem

About a third of Paytm's **1.64 crore Soundbox merchants** fall below today's merchant-loan bar. A regular merchant loan averages about **₹2 lakh** and needs roughly **₹500 a day** of repayment capacity. A tea stall selling ₹1,200 a day on QR never gets there on its own, so it stays outside Paytm's lending book.

## The idea

**Munshi** (the traditional shop accountant) lives on the AI Soundbox the merchant already owns.

- **Every evening it coaches the merchant by voice**, in their own language: today's QR sales against the 30-day average, one practical tip, and where their credit stands.
- **It puts them on a tiny credit line** (starting at ₹5,000) that repays itself from about 20% of each day's QR settlement, and grows with every on-time cycle.
- **It graduates them to Paytm's regular loan** once their sales and repayment record clear the bar.

On the lender side, **Paytm Intelligence (Pi) agents** underwrite, collect and decide graduation, so a ₹5,000 line is cheap enough to run at scale.

<table>
  <tr>
    <td width="50%"><img src="docs/media/shop-counter.png" alt="Shop counter: Munshi chat on the Soundbox in Hindi, with the credit ladder and ledger"></td>
    <td width="50%"><img src="docs/media/lender-console.png" alt="Lender console: starter book and an Underwrite agent risk memo"></td>
  </tr>
  <tr>
    <td align="center"><b>Shop counter</b>: the merchant asks in Hindi to pay a supplier; Munshi quotes the fee in rupees first.</td>
    <td align="center"><b>Lender console</b>: the Underwrite agent writes a risk memo for a shop with falling sales.</td>
  </tr>
</table>

---

## Run it in two minutes

You need **Node.js 18 or newer** ([nodejs.org](https://nodejs.org)). There are no packages to install.

```bash
git clone https://github.com/Deveshu04/Paytm-Munshi-Excalibur.git
cd Paytm-Munshi-Excalibur
cp .env.example .env        # Windows: copy .env.example .env
# optional: paste ONE API key (Anthropic, OpenAI or Gemini) into .env
npm start
```

Open **http://localhost:3000**.

- With a key, the badge in the top bar says **Live AI** and Munshi answers with that model.
- Without a key, it says **Demo mode** and Munshi uses scripted Hindi and English replies. Everything else works the same, so the demo never breaks on stage.
- If the AI provider fails mid-demo (bad key, no internet, rate limit), Munshi falls back to the scripted reply and shows a small warning in the chat.

### Choosing a provider

Put one key in `.env`:

| Provider | Key | Default model | Change the model with |
|---|---|---|---|
| Anthropic | `ANTHROPIC_API_KEY` | `claude-sonnet-5-5` | `ANTHROPIC_MODEL` |
| OpenAI | `OPENAI_API_KEY` | `gpt-4o-mini` | `OPENAI_MODEL` |
| Google Gemini | `GEMINI_API_KEY` | `gemini-2.5-flash` | `GEMINI_MODEL` |

If you fill in more than one key, Munshi uses the first in the table, unless you set `LLM_PROVIDER=anthropic|openai|gemini`. Restart the server after editing `.env`.

**Spoken replies.** With `OPENAI_API_KEY` set, every reply is read aloud by OpenAI's speech model (`gpt-4o-mini-tts`; change it with `OPENAI_TTS_MODEL` and `OPENAI_TTS_VOICE`), in all seven languages, whichever provider writes the replies. Without that key, the browser's own voice is used where it has the language.

---

## A 3-minute demo walkthrough

1. **Shop counter, Sharma Chai Point (Hindi).** Munshi opens with tonight's summary: today's QR sales against the 30-day average, a tip, and where credit stands. **Read replies aloud** is on by default; if the browser blocks sound before your first click, tap 🔊 on any reply.
2. Tap **सप्लायर को ₹2,000 भेजो** (or press the mic and say it). Munshi offers **Pay ₹2,000 from credit line** and shows the fee in rupees. Send it to the Paytm app: a simulated Paytm for Business screen asks for the UPI PIN on its keypad (any 4 digits), because the PIN is always entered on the phone, never on the Soundbox. The ledger updates: available falls, outstanding rises, and the daily repayment from sales is shown.
3. Tap **इस हफ़्ते धंधा मंदा है** ("business is slow this week"). Munshi offers a 2-day pause with no extra charge. Confirm it.
4. Point at **What opens the regular loan**: the checklist that turns a non-borrower into a borrower, with QR sales of ₹2,000 a day as the bar.
5. Switch the shop to **Ganesh Mobile Repair** (Marathi, still coaching) to show a merchant with no credit yet.
6. **Lender console.** The starter book: KPIs, merchants by step, and every agent action. Open **Kumar Pan Shop** (early warning) and press **Write risk memo**. Then open **Patel Kirana** and press **Graduate to regular loan**.
7. Press **Skip 15 days** in the top bar. Sales, repayment sweeps, limit raises, overdue freezes and new drawings all play out across the book. **Reset** puts everything back.

---

## How it works

```
Merchant (AI Soundbox)                       Partner lender (Pi console)
  voice / text in 7 languages                  KPIs, merchants by step, agent feed
        │                                                  │
        ▼                                                  ▼
  ┌──────────── server.js (Node, zero dependencies) ───────────────┐
  │  agent.js   Munshi chat, evening summary, lender risk memo      │
  │  llm.js     Anthropic / OpenAI / Gemini adapter + demo fallback  │
  │  tts.js     spoken replies (OpenAI speech, browser fallback)     │
  │  engine.js  credit ladder: sizing, sweeps, pauses, promotion,    │
  │             early warning, overdue freeze, graduation            │
  │  data.js    12 synthetic merchants, 90 days of QR sales          │
  └─────────────────────────────────────────────────────────────────┘
```

### The five agents

| Agent | Where it runs | What it does |
|---|---|---|
| Listen | Soundbox | Reads daily settlements and seasonality (Diwali lift, weekends, closed days) |
| Coach (Munshi) | Soundbox | Evening summary and conversation in the merchant's language; explains what unlocks credit |
| Underwrite | Pi, for the lender | Sizes each line to what daily sales can repay in one cycle; writes risk memos |
| Collect | Pi, for the lender | Sweeps about 20% of each day's QR settlement; offers a pause; freezes new drawings when overdue |
| Graduate | Pi, for the lender | Hands merchants with 3 on-time cycles and ₹500 a day of capacity to the regular loan |

### The credit ladder

| Step | Ceiling | How to move up |
|---|---|---|
| Coaching | No credit | 14 days with Munshi, sales on 22 of 30 days, risk score of 45 or more |
| Starter | Up to ₹5,000 | One cycle repaid on time |
| Builder | Up to ₹10,000 | One cycle repaid on time |
| Ready | Up to ₹15,000 | Three on-time cycles in total, plus QR sales of about ₹2,000 a day |
| Graduated | Regular ~₹2 lakh loan | Lender approves the handoff |

Each line is the lower of the step's ceiling and what 30 days of 20% sweeps can repay (with a 15% buffer), so no merchant is lent more than their shop can carry. The fee is a flat 1.5% per payment, always shown in rupees before the merchant confirms.

### Safety by design

- **Munshi never moves money by itself.** The model can only *propose* a payment or a pause; the merchant approves a payment with their UPI PIN in the Paytm app, or confirms a pause with a button.
- **The model only sees the merchant's own numbers** and is told to use nothing else.
- **Every model reply is parsed and checked;** anything malformed falls back to a safe scripted reply.

---

## Project layout

```
Paytm-Munshi-Excalibur/
├── server.js            HTTP server, API routes, static files, .env loader
├── src/
│   ├── data.js          synthetic merchants and sales history
│   ├── engine.js        credit-ladder rules and simulation
│   ├── agent.js         prompts, demo replies, response checking
│   ├── llm.js           provider adapter (Anthropic, OpenAI, Gemini)
│   └── tts.js           spoken replies in 7 languages
├── public/
│   ├── index.html
│   ├── css/styles.css   Paytm navy and cyan theme
│   ├── js/app.js        routing, AI status, simulation controls
│   ├── js/shop.js       Soundbox chat, voice, ledger, pay and pause flows
│   ├── js/lender.js     lender console and merchant drawer
│   ├── js/chart.js      SVG sales chart
│   └── assets/paytm-logo.png
├── docs/media/          demo video, poster and screenshots
├── .env.example
└── package.json
```

### API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/status` | AI mode, provider, model, languages |
| GET | `/api/merchants` | Summary of every merchant |
| GET | `/api/merchants/:id` | Full ledger, history, checklist and log |
| POST | `/api/merchants/:id/chat` | `{ message, lang, history }` → `{ reply, action }` |
| POST | `/api/merchants/:id/briefing` | `{ lang }` → evening summary |
| POST | `/api/merchants/:id/quote` | `{ amount }` → fee and repayment estimate |
| POST | `/api/merchants/:id/draw` | `{ amount, supplierId, pin }` → pay a supplier from the line |
| POST | `/api/merchants/:id/pause` | Pause repayments for 2 days |
| POST | `/api/merchants/:id/memo` | Lender risk memo |
| POST | `/api/merchants/:id/graduate` | Hand off to the regular loan |
| GET | `/api/portfolio` | Starter-book KPIs and agent feed |
| POST | `/api/simulate/advance` | `{ days }` → simulate 1 to 30 days |
| POST | `/api/reset` | Restore the starting data |

---

## Troubleshooting

- **"Port 3000 is already in use"**: set `PORT=3001` in `.env`, or stop the other app.
- **The badge says Demo mode even with a key**: check the key is on the right line in `.env` with no spaces around it, then restart `npm start`.
- **A warning in the chat says the provider returned an error**: the message includes the provider's reason. A 404 or "model not found" usually means your account needs a different model name (set `ANTHROPIC_MODEL`, `OPENAI_MODEL` or `GEMINI_MODEL`). A 401 means the key is wrong.
- **The mic button is missing**: voice input needs Chrome or Edge. It works on `localhost` without HTTPS. Allow microphone access when asked.
- **Replies aren't read aloud**: add `OPENAI_API_KEY` to `.env` for spoken replies in all seven languages. Without it, the browser needs its own voice for the language, and most have only Hindi and English, if that. If the browser blocked sound before your first click, tap 🔊 on a reply.
- **Fonts look plain**: the app loads Baloo 2 and Mukta from Google Fonts; offline it falls back to system fonts.

---

## What is simulated

This is a hackathon prototype. All merchants, sales, credit lines and payments are synthetic and live in memory (restart or press **Reset** to start over). No real money moves and no real UPI PIN is checked. In production, sales would come from Paytm settlement data, credit from a partner bank or NBFC as the regulated lender (Paytm acting as Lending Service Provider under the RBI Digital Lending Directions 2025), and Munshi would run on the AI Soundbox itself.

The demo video was produced with [Remotion](https://www.remotion.dev) from real screenshots of this app running in demo mode. Its music is an original track generated in code; sound effects are from Remotion's free library.

## Team

**Team Excalibur**: Deveshu Pathak ([@Deveshu04](https://github.com/Deveshu04))
