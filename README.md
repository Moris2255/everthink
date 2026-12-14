<p align="center">
  <img src="docs/logo.svg" width="88" height="88" alt="">
</p>
<h1 align="center">EverThink</h1>
<p align="center"><strong>Run coding agents, chat with your files, and make images and video on your own Windows PC.</strong></p>
<p align="center">
  <a href="https://github.com/Moris2255/everthink/releases/latest"><img src="docs/download.svg" width="246" height="46" alt="Download EverThink for Windows"></a>
</p>
<p align="center">Windows 10 &amp; 11 · x64 · <a href="#installation">Installation</a> · <a href="#faq">FAQ</a></p>

## Pick a model for the job

Ask **Lyra** for a quick answer or **Vega** for everyday help. Use **Orion** to write code and **Sirius** to reason through a tricky bug. **Void** is an optional specialist for security work.

EverThink matches each role to a local model that fits your hardware. Open **Settings → Cowork** to see exactly what runs on your PC, or leave the choice to **Auto**.

![EverThink model family, local model sizes, and automatic choices for chat, code, reasoning, and vision](docs/models.png)

## Give each agent a terminal

Open **Claude Code**, **Codex**, **Gemini CLI**, **OpenCode**, or **EverThink Code** in separate tabs. Watch the live bar for tokens per second, time to first token, and how much context the agent has left.

**Orbit** gives the work a second pass. A reviewer model checks the result against your request and sends specific fixes back to the agent. The cycle stops when the reviewer is satisfied, progress stalls, or the round limit is reached. You can stop it at any time.

## From a rough idea to a finished clip

Drop a screenshot and a brief into **Cowork**. Ask it to draft a storyboard, or split the work across subagents. Switch to **Studio** to generate images and video locally, upscale a shot, or add a voiceover.

<p align="center">
  <a href="docs/agents.png"><img src="docs/agents.png" width="49%" alt="Coding agent picker and live terminal metrics"></a>
  <a href="docs/studio.png"><img src="docs/studio.png" width="49%" alt="Studio gallery with image, video, upscale, voice, and film tools"></a>
</p>

## Use a cloud model or connect your laptop

- **Cloud chain** lets you line up free-tier cloud models as a backup. If one provider hits a limit, the next can pick up the conversation. You choose the order and can put a local model last.
- **EverThink Link** lets your laptop use the models on your desktop over your home network. The desktop does the work, so you only download the models once.

## System requirements

| Component | What you need |
| --- | --- |
| Windows | Windows 10 or 11, 64-bit x64 |
| Local chat and coding | [Ollama](https://ollama.com/) or [LM Studio](https://lmstudio.ai/) with its local server running. Memory and disk needs vary by model. |
| Local Studio | NVIDIA GPU. We recommend at least 8 GB of VRAM and 25–60 GB of disk space for the models you choose. |

## Installation

1. Open the [latest release](https://github.com/Moris2255/everthink/releases/latest) and run `EverThink-Setup-<version>.exe` on your PC.
2. Select **Choose what to install** to review tools, models, and download sizes. **Install everything** accepts the recommended setup, including Ollama.
3. Open **Cowork** and send a message, or pick a coding agent from the terminal menu.

Already have models? Choose **Skip for now**, start your local server, and check **Settings → My models**.

## FAQ

**Was this called Glowline?**

Yes. EverThink keeps the existing data folders so your chats, settings, stats, and downloaded models carry over. Leave those folders in place.

**What runs locally, and what goes to the cloud?**

Local models process requests on your PC. Link sends them to your paired PC over the local network. Downloads and update checks use the internet.

When you choose a cloud model, its provider receives the request and any included context. With Cloud chain, each provider tried can receive the conversation history. For local work, choose local models for both the task and the Orbit reviewer. Check the network settings of third-party coding tools separately.

**Do I need an API key?**

Local models work without one. Cloud providers may require a key or subscription. Free tiers have limits, and paid models can incur charges on each Orbit round.

## More details

<details>
<summary>Pair a laptop with EverThink Link</summary>

1. On the desktop, open **Settings → My models → Link → Share this PC**.
2. On the laptop, install `EverThink-Link-Setup-<version>.exe` from the [same release](https://github.com/Moris2255/everthink/releases/latest).
3. Connect both machines to the same trusted network. Select the desktop in Link, enter the six-digit code, and choose **Connect**.

Keep EverThink running on the desktop. It can stay in the system tray.

</details>

<details>
<summary>Run EverThink Code from a shell</summary>

Open a terminal in your project folder and type `gl`. Use `/model` to change models, `/help` to see commands, and `/exit` to quit. For a single question, run `gl -p "Summarize this project"`.

The desktop app handles model requests. Its local proxy measures the response stream for the live bar. GPU power and memory readings come from `nvidia-smi` on supported NVIDIA systems.

</details>

<details>
<summary>Configure cloud fallback and Orbit</summary>

In **Settings → Accounts**, add the providers you want to use, enable them in **Cloud chain**, and arrange their order. Select **Cloud chain** in the model picker to use it. If you only want free tiers, check the selected models and your provider billing settings.

Orbit compares each revision to the original request. A review counts as another model call. The score reflects the reviewer's judgment, so check the output and run your project's tests before relying on it.

</details>

<details>
<summary>Build from source on Windows</summary>

With Node.js and npm installed, run these commands from the repository root.

```sh
npm ci
npm start
```

Use `npm run dist` for the desktop installer or `npm run dist:link` for the laptop installer. The builds go to `dist/` and `dist-link/` respectively.

</details>

[MIT license](LICENSE) · Models and third-party tools keep their own licenses.
