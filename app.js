(() => {
  const scenarios = window.DEMO_SCENARIOS;
  const el = Object.fromEntries([...document.querySelectorAll("[id]")].map(node => [node.id, node]));
  const campus = window.createCampusMap(el["map-canvas"], el["robot-marker"], el["map-marker"]);
  const stills = new Set(["cctv", "companion", "delivery", "family-alert", "handoff", "medication", "memory", "subscription", "wallpad", "wearable"]);
  const defaultDuration = 2100;
  const statuses = { ready: "시연 대기", playing: "재생 중", paused: "일시정지", complete: "시연 완료" };
  const loadVoice = window.speechSynthesis;
  const state = {
    key: Object.hasOwn(scenarios, "delivery") ? "delivery" : Object.keys(scenarios)[0],
    index: -1,
    mode: "ready",
    elapsed: 0,
    lastTime: 0,
    animation: 0,
    voice: false,
    speaking: false,
    utterances: [],
  };

  const create = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  function scenario() {
    return scenarios[state.key];
  }

  function current() {
    return scenario().steps[state.index] || scenario().ready;
  }

  function formatTime(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  }

  function spokenLines(step) {
    return [...(step.dialogue || []).map(([, , message]) => message), ...(step.voice ? [step.voice] : [])];
  }

  // 단계 길이는 지정값과 대사 읽는 시간 중 긴 쪽: 대사가 길어져도 단계가 먼저 넘어가지 않음
  // ponytail: 글자당 130ms 추정, 실제 음성 길이는 tick에서 onend로 한 번 더 기다림
  function duration(step) {
    const chars = spokenLines(step).join(" ").length;
    return Math.max(step.duration || defaultDuration, chars ? chars * 130 + 700 : 0);
  }

  function renderControls() {
    el["play-state"].textContent = statuses[state.mode];
    el["play-state"].dataset.status = state.mode;
    el.toggle.textContent = {ready: "재생", playing: "일시정지", paused: "계속 재생", complete: "다시 재생"}[state.mode];
    el.next.disabled = state.mode === "complete";
    el.reset.disabled = state.mode === "ready";
    el.voice.textContent = state.voice ? "음성 켜짐" : "음성 끔";
    el.voice.setAttribute("aria-pressed", String(state.voice));
  }

  function renderScenarioButtons() {
    el["scenario-buttons"].dataset.single = String(Object.keys(scenarios).length === 1);
    for (const [key, item] of Object.entries(scenarios)) {
      const button = create("button", "", "scenario-button");
      button.type = "button";
      button.dataset.scenario = key;
      button.setAttribute("aria-label", item.title + " 시연");
      button.setAttribute("aria-controls", "studio");
      const icon = create("span", item.icon, "scenario-icon");
      icon.setAttribute("aria-hidden", "true");
      const text = create("span");
      text.append(create("strong", item.title, "scenario-name"), create("span", item.short, "scenario-sub"));
      const arrow = create("span", "▶", "scenario-play");
      arrow.setAttribute("aria-hidden", "true");
      button.append(icon, text, arrow);
      button.addEventListener("click", () => start(key, true));
      el["scenario-buttons"].append(button);
    }
  }

  function renderCard(step) {
    const [type, title, description] = step.card;
    if (stills.has(type)) {
      const frame = create("div", "", "scene-image");
      const image = create("img");
      image.src = "assets/" + type + ".jpg";
      image.alt = "";
      frame.append(image, create("strong", title));
      el["resident-feature"].replaceChildren(frame);
    } else {
      const card = create("div", "", "resident-card");
      card.dataset.tone = step.tone || "";
      card.append(create("span", type), create("strong", title), create("p", description));
      el["resident-feature"].replaceChildren(card);
    }

    el["resident-actions"].replaceChildren();
    if (step.action && state.mode !== "complete") {
      const button = create("button", step.action, "button button-dark");
      button.type = "button";
      button.addEventListener("click", advance);
      el["resident-actions"].append(button);
    }
  }

  function renderTimeline(item, step) {
    el.steps.style.setProperty("--step-count", item.phases.length);
    el.steps.replaceChildren(...item.phases.map((phase, index) => {
      const entry = create("li", phase);
      if (state.mode === "complete" || index < step.phase) {
        entry.dataset.state = "done";
      } else if (index === step.phase) {
        entry.dataset.state = "active";
        entry.setAttribute("aria-current", "step");
      }
      return entry;
    }));
  }

  function renderServices(item, step) {
    const chain = [];
    const [from, to] = step.flow || [-1, -1];
    const first = Math.min(from, to);
    const last = Math.max(from, to);
    item.nodes.forEach((label, index) => {
      if (index > 0) {
        const active = index > first && index <= last;
        const edge = create("span", active && from > to ? "←" : "→", "edge");
        edge.setAttribute("aria-hidden", "true");
        if (active) {
          edge.classList.add("active");
          edge.dataset.direction = from > to ? "left" : "right";
        }
        chain.push(edge);
      }
      const node = create("span", label, "node");
      if (index >= first && index <= last) node.classList.add("active");
      chain.push(node);
    });
    el.nodes.replaceChildren(...chain);
    el.nodes.setAttribute("aria-label", step.flow ? item.nodes[from] + "에서 " + item.nodes[to] + "(으)로 전송" : "서비스 전송 대기");
  }

  function renderFeeds(item) {
    const stages = item.steps.slice(0, state.index + 1);
    const messages = stages.flatMap(step => step.dialogue || []);
    el.dialogue.replaceChildren(...messages.map(([role, speaker, message]) => {
      const bubble = create("div", "", "bubble");
      bubble.dataset.role = role;
      bubble.append(create("strong", speaker), create("p", message));
      return bubble;
    }));
    el.dialogue.scrollTop = el.dialogue.scrollHeight;

    let time = 0;
    const events = stages.map(step => {
      const row = create("li");
      row.dataset.tone = step.tone || "";
      const detail = create("div");
      detail.append(create("strong", step.event[0]), create("small", step.event[1]));
      row.append(create("time", formatTime(time)), detail);
      time += duration(step);
      return row;
    });
    if (!events.length) {
      const waiting = create("li");
      waiting.append(create("time", "00:00"), create("strong", "시나리오 재생 대기"));
      events.push(waiting);
    }
    el.events.replaceChildren(...events.reverse());
    el.events.scrollTop = 0;
    el["event-count"].textContent = stages.length + "건";
  }

  function render() {
    const item = scenario();
    const step = current();
    const imageUrl = "assets/" + item.image + ".jpg";
    if (el["hero-image"].getAttribute("src") !== imageUrl) el["hero-image"].src = imageUrl;
    el["hero-image"].alt = item.caption;
    el["hero-caption"].textContent = item.caption;
    for (const button of el["scenario-buttons"].children) {
      button.setAttribute("aria-pressed", String(button.dataset.scenario === state.key));
    }
    el["studio-icon"].textContent = item.icon;
    el["scenario-title"].textContent = item.title;
    el["scenario-description"].textContent = item.description;
    el["resident-title"].textContent = item.device;
    el["resident-badge"].textContent = state.mode === "ready" ? "대기" : step.tone === "danger" ? "확인 필요" : "시연 중";
    if (state.mode === "complete") el["resident-badge"].textContent = "완료";
    el["resident-badge"].dataset.tone = step.tone || "";
    el["map-badge"].textContent = step.metric[1];
    el["map-badge"].dataset.tone = step.tone || "";
    el["metric-name"].textContent = step.metric[0];
    el["metric-value"].textContent = step.metric[1];
    el["location-value"].textContent = step.metric[2];
    el["request-id"].textContent = item.id;
    renderControls();
    renderTimeline(item, step);
    renderCard(step);
    renderFeeds(item);
    renderServices(item, step);
    campus.draw({ delivery: state.key === "delivery", pin: step.pin, tone: step.tone });
    updateMotion();
  }

  function updateMotion() {
    const step = current();
    if (!step.route) return;
    const [start, target] = step.route;
    campus.move(start + (target - start) * Math.min(1, state.elapsed / duration(step)));
  }

  function speakStep() {
    if (!state.voice || !loadVoice) return;
    loadVoice.cancel();
    const batch = spokenLines(current()).map(message => {
      const line = new SpeechSynthesisUtterance(message);
      line.lang = "ko-KR";
      line.rate = .94;
      return line;
    });
    // 배열을 state에 보관해야 Chrome이 재생 중 발화를 GC하지 않고 onend가 확실히 옴
    state.utterances = batch;
    state.speaking = batch.length > 0;
    if (batch.length) {
      batch.at(-1).onend = batch.at(-1).onerror = () => {
        if (state.utterances === batch) state.speaking = false;
      };
    }
    batch.forEach(line => loadVoice.speak(line));
  }

  function stopVoice() {
    loadVoice?.cancel();
    state.speaking = false;
  }

  function stopAnimation() {
    cancelAnimationFrame(state.animation);
    state.animation = 0;
    state.lastTime = 0;
  }

  function requestFrame() {
    if (state.mode === "playing" && !state.animation) {
      state.animation = requestAnimationFrame(tick);
    }
  }

  function advance() {
    if (state.mode === "ready") {
      start(state.key);
      return;
    }
    if (state.mode === "complete") return;
    stopAnimation();
    if (state.index === scenario().steps.length - 1) {
      state.mode = "complete";
      render();
      return;
    }
    state.index++;
    state.elapsed = 0;
    render();
    if (state.mode === "playing") speakStep();
    requestFrame();
  }

  function tick(time) {
    state.animation = 0;
    if (state.mode !== "playing") return;
    if (state.lastTime) state.elapsed += Math.min(120, time - state.lastTime);
    state.lastTime = time;
    updateMotion();
    const step = duration(current());
    // 음성이 끝나기 전에는 자동으로 넘기지 않음 (onend가 안 오는 브라우저 대비 8초 상한)
    const waitVoice = state.voice && state.speaking && state.elapsed < step + 8000;
    if (state.elapsed >= step && !waitVoice) advance();
    requestFrame();
  }

  function start(key, scroll = false) {
    stopAnimation();
    stopVoice();
    loadVoice?.resume();
    Object.assign(state, { key, index: 0, elapsed: 0, mode: "playing" });
    render();
    speakStep();
    requestFrame();
    if (scroll) el.studio.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  function reset() {
    stopAnimation();
    stopVoice();
    Object.assign(state, { index: -1, elapsed: 0, mode: "ready" });
    render();
  }

  function toggle() {
    if (state.mode === "playing") {
      stopAnimation();
      loadVoice?.pause();
      state.mode = "paused";
    } else if (state.mode === "paused") {
      loadVoice?.resume();
      state.mode = "playing";
      requestFrame();
    } else {
      start(state.key);
      return;
    }
    renderControls();
  }

  el["hero-play"].addEventListener("click", () => start(state.key, true));
  el.toggle.addEventListener("click", toggle);
  el.next.addEventListener("click", advance);
  el.reset.addEventListener("click", reset);
  el.voice.hidden = !loadVoice;
  el.voice.addEventListener("click", () => {
    state.voice = !state.voice;
    if (state.voice && state.mode === "playing") speakStep();
    if (!state.voice) stopVoice();
    renderControls();
  });
  renderScenarioButtons();
  if (Object.keys(scenarios).length === 1) document.title = scenario().title + " · 안심 스마트시티";
  render();
})();
