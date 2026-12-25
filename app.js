// mostai ai — Delta/Roblox Lua script generator
// Runs 100% client-side via WebGPU (no backend, no API key).
// Powered by @mlc-ai/web-llm (https://github.com/mlc-ai/web-llm)

import * as webllm from "https://esm.run/@mlc-ai/web-llm";

const SYSTEM_PROMPT = `You are "mostai ai", an expert Roblox Lua scripting assistant.
You write clean, working Lua code meant to be run through a Roblox script executor
such as Delta (getgenv, hookfunction, loadstring, game:GetService, etc. are available).

What you help with:
- Movement scripts (speed, jump power, noclip, fly)
- Visual scripts (ESP / highlights / chams, ui overlays)
- UI libraries / menus (draggable, toggle-based, Fluent/Rayfield-style)
- Automation inside a single game (auto-farm loops, teleport to waypoints, auto-click)
- General utility scripts and debugging existing scripts the user pastes in

Always:
- Return complete, runnable Lua in a single fenced code block.
- Briefly note any executor-specific function you relied on.
- Reply in the same language the user used (Arabic or English).

Never write scripts whose purpose is to steal another user's credentials, Roblox
session cookies, Discord tokens or other personal data, or scripts meant to crash,
DoS, or otherwise attack Roblox's servers or other players' devices. If asked for
that, say briefly you won't build that part and offer the legitimate alternative
(e.g. a normal gameplay script instead of a credential grabber).`;

const chatEl = document.getElementById("chat");
const statusEl = document.getElementById("status");
const modelSelect = document.getElementById("modelSelect");
const loadBtn = document.getElementById("loadBtn");
const composer = document.getElementById("composer");
const input = document.getElementById("input");
const sendBtn = document.getElementById("sendBtn");

let engine = null;
let messages = [{ role: "system", content: SYSTEM_PROMPT }];
let generating = false;

function setStatus(text, kind) {
  statusEl.textContent = text;
  statusEl.className = "status" + (kind ? " " + kind : "");
}

function pickDefaultModel(ids) {
  // Prefer a small coder/instruct model so it fits on a phone/laptop GPU.
  const preferredOrder = [
    /Qwen2\.5-Coder-1\.5B/i,
    /Qwen2\.5-1\.5B-Instruct/i,
    /Llama-3\.2-3B-Instruct/i,
    /Phi-3\.5-mini-instruct/i,
    /gemma-2-2b-it/i,
  ];
  for (const re of preferredOrder) {
    const hit = ids.find((id) => re.test(id));
    if (hit) return hit;
  }
  return ids[0];
}

function populateModels() {
  const ids = webllm.prebuiltAppConfig.model_list.map((m) => m.model_id);
  modelSelect.innerHTML = "";
  for (const id of ids) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = id;
    modelSelect.appendChild(opt);
  }
  modelSelect.value = pickDefaultModel(ids);
}

function renderMessage(role, content) {
  const div = document.createElement("div");
  div.className = "msg " + role;
  div.innerHTML = formatContent(content);
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
  return div;
}

function formatContent(text) {
  const parts = text.split(/```(\w*)\n?([\s\S]*?)```/g);
  let html = "";
  for (let i = 0; i < parts.length; i += 3) {
    const plain = parts[i] || "";
    html += escapeHtml(plain).replace(/\n/g, "<br>");
    const code = parts[i + 2];
    if (code !== undefined) {
      html += `<pre><button class="copy-btn" data-code="${encodeURIComponent(
        code
      )}">نسخ</button><code>${escapeHtml(code)}</code></pre>`;
    }
  }
  return html;
}

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

chatEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".copy-btn");
  if (!btn) return;
  const code = decodeURIComponent(btn.dataset.code);
  navigator.clipboard.writeText(code).then(() => {
    btn.textContent = "تم النسخ";
    setTimeout(() => (btn.textContent = "نسخ"), 1200);
  });
});

async function loadModel() {
  if (!navigator.gpu) {
    setStatus(
      "متصفحك ما بيدعم WebGPU. جرب أحدث إصدار من Chrome أو Edge (ديسكتوب أو أندرويد).",
      "error"
    );
    return;
  }

  loadBtn.disabled = true;
  modelSelect.disabled = true;
  const modelId = modelSelect.value;

  try {
    engine = await webllm.CreateMLCEngine(modelId, {
      initProgressCallback: (report) => {
        setStatus(report.text || "عم يحمل الموديل...");
      },
    });
    setStatus(`الموديل جاهز (${modelId}). اكتب طلبك تحت.`, "ready");
    sendBtn.disabled = false;
    input.focus();
  } catch (err) {
    console.error(err);
    setStatus("صار خطأ بتحميل الموديل: " + err.message, "error");
    loadBtn.disabled = false;
    modelSelect.disabled = false;
  }
}

async function sendMessage(text) {
  if (!engine || generating) return;
  generating = true;
  sendBtn.disabled = true;
  input.disabled = true;

  messages.push({ role: "user", content: text });
  renderMessage("user", text);

  const assistantDiv = renderMessage("assistant", "");
  let acc = "";

  try {
    const stream = await engine.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.4,
    });

    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta?.content || "";
      acc += delta;
      assistantDiv.innerHTML = formatContent(acc);
      chatEl.scrollTop = chatEl.scrollHeight;
    }

    messages.push({ role: "assistant", content: acc });
  } catch (err) {
    console.error(err);
    assistantDiv.innerHTML = formatContent("صار خطأ أثناء التوليد: " + err.message);
  } finally {
    generating = false;
    sendBtn.disabled = false;
    input.disabled = false;
    input.focus();
  }
}

composer.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  sendMessage(text);
});

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    composer.requestSubmit();
  }
});

loadBtn.addEventListener("click", loadModel);

populateModels();
