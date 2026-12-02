"use strict";

GAMES.flash_id = ({root, finish, s, t, fx, h, signal}) => {
  const durations = [200, 133, 83, 50, 33, 17, 8];
  const maskDuration = 150;
  const feedbackDuration = 700;
  const choices = ["Up", "Right", "Down", "Left"];
  let level = 0, streak = 0, confirmed = null, longest = 0;
  let direction, exposure, frameMs, phase = "ready", trial = 0;

  const symbols = ["↑", "→", "↓", "←"];
  const duration = h("div", {class: "display flash-duration"});
  const progress = h("p", {class: "hint"});
  const cue = h("div", {class: "flash-cue"});
  const prompt = h("p", {class: "flash-prompt", role: "status"});
  const pad = h("div", {class: "pad-grid"});
  const buttons = choices.map((name, index) => {
    const btn = h("button", {class: "pad", type: "button",
      text: t("flashId" + name), onclick: () => answer(index)});
    pad.append(btn);
    return btn;
  });
  const replay = h("button", {class: "big-button flash-replay", type: "button", text: t("flashIdReplay"), onclick: () => {
    if (phase === "interrupted") begin();
  }});
  const panel = h("div", {class: "flash-panel"}, prompt, pad, replay);
  root.append(duration, progress, h("div", {class: "play-center flash-stage"}, cue, panel));

  function begin() {
    const id = ++trial;
    phase = "ready";
    panel.hidden = true;
    replay.hidden = true;
    pad.hidden = false;
    cue.hidden = false;
    cue.className = "flash-cue";
    cue.textContent = t("flashIdWatch");
    duration.textContent = durations[level] + "ms";
    progress.textContent = t("flashIdStreak", {n: streak});
    for (const btn of buttons) {
      btn.disabled = true;
      btn.className = "pad";
    }
    if (document.hidden) return;

    direction = Math.floor(Math.random() * choices.length);
    let readyAt, previous, shownAt, maskedAt;
    const intervals = [];
    function render(now) {
      if (id !== trial || document.hidden) return;
      if (readyAt === undefined) readyAt = now;
      if (phase === "ready") {
        if (previous !== undefined) {
          intervals.push(now - previous);
          if (intervals.length > 9) intervals.shift();
        }
        previous = now;
        if (now - readyAt >= 850 && intervals.length >= 3) {
          const sorted = intervals.slice().sort((a, b) => a - b);
          frameMs = sorted[Math.floor(sorted.length / 2)];
          shownAt = now;
          phase = "flash";
          cue.className = "flash-cue flash-arrow";
          cue.textContent = symbols[direction];
        }
      } else if (phase === "flash" && now - shownAt >= durations[level] - 0.75) {
        // Frame timestamps estimate the exposure; a late frame must not earn a faster score.
        exposure = Math.max(1, Math.round(now - shownAt));
        cue.textContent = "";
        if (exposure > durations[level] + Math.min(45, Math.max(20, frameMs * 1.5))) {
          phase = "interrupted";
          cue.hidden = true;
          panel.hidden = false;
          pad.hidden = true;
          prompt.textContent = t("flashIdInterrupted");
          replay.hidden = false;
          return;
        }
        // Replace the arrow on this frame; the masking interval is outside the score.
        phase = "mask";
        maskedAt = now;
        cue.className = "flash-cue flash-mask";
      } else if (phase === "mask" && now - maskedAt >= maskDuration) {
        cue.hidden = true;
        panel.hidden = false;
        phase = "answer";
        prompt.textContent = t("flashIdChoose");
        for (const btn of buttons) btn.disabled = false;
        return;
      }
      s.frame(render);
    }
    s.frame(render);
  }

  function answer(index) {
    if (phase !== "answer") return;
    phase = "feedback";
    for (const btn of buttons) btn.disabled = true;
    const correct = index === direction;
    buttons[direction].className = "pad lit";
    if (!correct) buttons[index].className = "pad wrong";
    prompt.textContent = correct ? t("flashIdCorrect") : t("flashIdMiss", {arrow: t("flashId" + choices[direction])});
    fx(correct ? "tap" : "fail");
    if (!correct) {
      s.later(() => finish(confirmed), 1500);
      return;
    }
    streak++;
    longest = Math.max(longest, exposure);
    progress.textContent = t("flashIdStreak", {n: streak});
    if (streak === 2) {
      confirmed = confirmed === null ? longest : Math.min(confirmed, longest);
      if (level === durations.length - 1 || longest <= frameMs + 1) {
        s.later(() => finish(confirmed), 1100);
        return;
      }
      level++;
      streak = 0;
      longest = 0;
    }
    s.later(begin, feedbackDuration);
  }

  document.addEventListener("visibilitychange", () => {
    if (phase === "ready" || phase === "flash" || phase === "mask") begin();
  }, {signal});
  document.addEventListener("keydown", event => {
    const index = choices.findIndex(name => event.key === "Arrow" + name);
    if (index < 0) return;
    event.preventDefault();
    if (!event.repeat) answer(index);
  }, {signal});
  begin();
};
