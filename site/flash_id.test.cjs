const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const code = fs.readFileSync(path.join(__dirname, "flash_id.js"), "utf8");

function game(frameTime = 1000 / 60) {
  const document = new EventTarget();
  const GAMES = {};
  vm.runInNewContext(code, {GAMES, document});
  const frames = [], timers = [], scores = [];
  const s = {frame: cb => frames.push(cb), later: (cb, delay) => timers.push({cb, delay})};
  const h = (_, props = {}, ...children) => ({
    ...props, className: props.class, children, append(...nodes) { children.push(...nodes); }
  });
  const root = h("main");
  const events = new AbortController();
  GAMES.flash_id({root, finish: score => scores.push(score), s, t: key => key,
    fx() {}, h, signal: events.signal});
  const [cue, panel] = root.children[2].children;
  const [, pad, next] = panel.children;
  let now = 0;
  function tick(delta = frameTime) {
    now += delta;
    const pending = frames.splice(0);
    assert.ok(pending.length);
    pending.forEach(fn => fn(now));
  }
  function seeArrow() {
    for (let i = 0; !cue.className.includes("flash-arrow"); i++) {
      assert.ok(i < 200); tick();
    }
    return ["↑", "→", "↓", "←"].indexOf(cue.textContent);
  }
  function submit(correct = true, delay = frameTime) {
    const index = seeArrow();
    assert.ok(panel.hidden && !cue.hidden);
    tick(delay);
    while (panel.hidden) tick();
    assert.ok(cue.hidden && !pad.hidden);
    assert.ok(pad.children.every(btn => !btn.disabled));
    const press = pad.children[(index + (correct ? 0 : 1)) % 4].onclick;
    press(); press();
    assert.ok(next.hidden);
    assert.ok(pad.children.every(btn => btn.disabled));
    assert.equal(timers.length, 1);
    const timer = timers.shift();
    assert.ok(timer.delay >= 500);
    timer.cb();
    if (!scores.length) assert.ok(panel.hidden && !cue.hidden);
  }
  return {document, scores, pad, cue, panel, replay: next, tick, seeArrow, submit};
}

test("the mask immediately replaces the arrow and locks input for 150ms outside exposure time", () => {
  const g = game();
  const index = g.seeArrow();
  g.tick(200);
  assert.ok(g.cue.className.includes("flash-mask"));
  assert.equal(g.cue.textContent, "");
  assert.ok(!g.cue.hidden && g.panel.hidden);
  g.pad.children[index].onclick();
  g.tick(149);
  assert.ok(g.panel.hidden && g.pad.children.every(btn => btn.disabled));
  g.tick(1);
  assert.ok(g.cue.hidden && !g.panel.hidden && g.pad.children.every(btn => !btn.disabled));
  assert.deepEqual(g.scores, []);
});

test("hiding the page during the mask discards the interrupted trial", () => {
  const g = game();
  g.seeArrow(); g.tick(200);
  g.document.hidden = true;
  g.document.dispatchEvent(new Event("visibilitychange"));
  g.tick(1000);
  g.document.hidden = false;
  g.document.dispatchEvent(new Event("visibilitychange"));
  assert.ok(g.panel.hidden && g.cue.textContent === "flashIdWatch");
  g.submit(); g.submit(false);
  assert.deepEqual(g.scores, [null]);
});

test("one correct guess cannot earn a record", () => {
  const g = game();
  g.pad.children[0].onclick();
  g.submit(); g.submit(false);
  assert.deepEqual(g.scores, [null]);
});

test("a failed faster level keeps the slowest exposure of the confirmed pair", () => {
  const g = game();
  g.submit(true, 220); g.submit(); g.submit(); g.submit(false);
  assert.deepEqual(g.scores, [220]);
});

test("backgrounding during the arrow restarts the presentation", () => {
  const g = game();
  g.seeArrow();
  g.document.hidden = true;
  g.document.dispatchEvent(new Event("visibilitychange"));
  assert.ok(g.panel.hidden && !g.cue.hidden);
  assert.equal(g.cue.textContent, "flashIdWatch");
  g.tick(3000);
  g.document.hidden = false;
  g.document.dispatchEvent(new Event("visibilitychange"));
  g.submit(); g.submit(); g.submit(false);
  assert.deepEqual(g.scores, [200]);
});

test("a stalled exposure requires a fresh presentation and cannot produce a record", () => {
  const g = game();
  g.seeArrow(); g.tick(1000);
  assert.equal(g.replay.hidden, false);
  assert.ok(g.pad.children.every(btn => btn.disabled));
  g.replay.onclick();
  g.submit(); g.submit(false);
  assert.deepEqual(g.scores, [null]);
});

for (const hz of [30, 60, 120]) {
  test("completing the game at " + hz + " Hz respects the frame floor", () => {
    const g = game(1000 / hz);
    for (let i = 0; !g.scores.length && i < 14; i++) g.submit();
    assert.deepEqual(g.scores, [Math.round(1000 / hz)]);
  });
}
