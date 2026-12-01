"use strict";

GAMES.flash_id = ({root, finish, s, t, fx, h, signal}) => {
  const durations = [200, 133, 83, 50, 33, 17, 8];
  const choices = ["Up", "Right", "Down", "Left"];
  let level = 0, streak = 0, confirmed = null, longest = 0;
  let direction, exposure, frameMs, phase = "ready", trial = 0;

  const timeValue = h("span");
  const duration = h("strong", {class: "flash-duration"}, timeValue, h("span", {class: "flash-unit", text: "ms"}));
  const progress = h("span", {class: "flash-progress"});
  const mark = h("span", {class: "flash-mark", "aria-hidden": "true"});
  const replay = h("button", {class: "flash-replay", type: "button",
    text: t("flashIdReplay"), onclick: () => { if (phase === "interrupted") begin(); }});
  replay.hidden = true;
  const field = h("div", {class: "flash-field"}, mark, replay);
  const message = h("p", {class: "flash-message", role: "status"});
  const pad = h("div", {class: "flash-pad"});
  const buttons = choices.map((name, index) => {
    const btn = h("button", {class: "flash-key", type: "button",
      "aria-label": t("flashId" + name), onclick: () => answer(index)},
      h("span", {class: "flash-icon dir-" + name, "aria-hidden": "true"}));
    pad.append(btn);
    return btn;
  });
  root.append(h("h1", {class: "flash-game-title", text: t("flashIdTitle")}), h("div", {class: "flash-game"},
    h("div", {class: "flash-status"}, duration, progress), field, message, pad));

  function enableAnswers(enabled) {
    for (const btn of buttons) btn.disabled = !enabled;
  }

  function begin() {
    const id = ++trial;
    phase = "ready";
    replay.hidden = true;
    enableAnswers(false);
    mark.className = "flash-mark fixation";
    message.textContent = "";
    timeValue.textContent = durations[level];
    for (const btn of buttons) btn.className = "flash-key";
    progress.textContent = t("flashIdStreak", {n: streak});
    if (document.hidden) return;

    direction = Math.floor(Math.random() * choices.length);
    let readyAt, previous, shownAt;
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
        if (now - readyAt >= 400 && intervals.length >= 3) {
          const sorted = intervals.slice().sort((a, b) => a - b);
          frameMs = sorted[Math.floor(sorted.length / 2)];
          shownAt = now;
          phase = "flash";
          mark.className = "flash-mark arrow dir-" + choices[direction];
        }
      } else if (now - shownAt >= durations[level] - 0.75) {
        // Frame timestamps estimate the exposure; a late frame must not earn a faster score.
        exposure = Math.max(1, Math.round(now - shownAt));
        if (exposure > durations[level] + Math.min(45, Math.max(20, frameMs * 1.5))) {
          phase = "interrupted";
          mark.className = "flash-mark";
          message.textContent = t("flashIdInterrupted");
          replay.hidden = false;
          return;
        }
        phase = "answer";
        mark.className = "flash-mark mask";
        message.textContent = t("flashIdChoose");
        enableAnswers(true);
        return;
      }
      s.frame(render);
    }
    s.frame(render);
  }

  function answer(index) {
    if (phase !== "answer") return;
    phase = "feedback";
    enableAnswers(false);
    const correct = index === direction;
    mark.className = "flash-mark arrow dir-" + choices[direction];
    message.textContent = correct ? t("flashIdCorrect") : t("flashIdMiss", {arrow: t("flashId" + choices[direction])});
    buttons[index].className = "flash-key " + (correct ? "hit" : "miss");
    fx(correct ? "tap" : "fail");
    if (!correct) {
      s.later(() => finish(confirmed), 700);
      return;
    }
    streak++;
    longest = Math.max(longest, exposure);
    progress.textContent = t("flashIdStreak", {n: streak});
    if (streak === 2) {
      confirmed = confirmed === null ? longest : Math.min(confirmed, longest);
      if (level === durations.length - 1 || longest <= frameMs + 1) {
        s.later(() => finish(confirmed), 400);
        return;
      }
      level++;
      streak = 0;
      longest = 0;
    }
    s.later(begin, 320);
  }

  document.addEventListener("visibilitychange", () => {
    if (phase === "ready" || phase === "flash") begin();
  }, {signal});
  document.addEventListener("keydown", event => {
    const index = choices.findIndex(name => event.key === "Arrow" + name);
    if (index < 0) return;
    event.preventDefault();
    if (!event.repeat) answer(index);
  }, {signal});
  begin();
};
