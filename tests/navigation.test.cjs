const assert = require("node:assert/strict");
const { test } = require("node:test");
const { JSDOM } = require("jsdom");

const { window } = new JSDOM("", { pretendToBeVisual: true });
const media = new window.EventTarget();
media.matches = false;
window.matchMedia = () => media;
global.requestAnimationFrame = window.requestAnimationFrame.bind(window);
global.window = window;
global.document = window.document;
global.IS_REACT_ACT_ENVIRONMENT = true;

const { act, createElement } = require("react");
const { createRoot } = require("react-dom/client");
const LessonPlayer = require("../.next/tests/components/LessonPlayer").default;
const { lessonSchema } = require("../.next/tests/lib/lessonSchema");

function mount(t, counts = [2, 3, 2]) {
  const lesson = lessonSchema.parse({
    schemaVersion: 1,
    id: "test",
    title: "Test",
    grade: 8,
    subject: "Science",
    levels: ["discover", "understand", "apply"].map((id, index) => ({
      id,
      steps: Array.from({ length: counts[index] }, (_, step) => ({
        instruction: `Instruction ${index}-${step}`,
        visual: {
          scene: "car",
          from: index * 120 + step * 10,
          to: index === 2 ? 0 : 360,
        },
      })),
    })),
  });
  const container = document.createElement("div");
  const root = createRoot(container);
  t.after(() => act(() => root.unmount()));
  act(() => root.render(createElement(LessonPlayer, { lesson })));

  const levels = container.querySelectorAll(
    '[aria-label="Learning levels"] button',
  );
  const [previous, next] = container.querySelectorAll(
    '[aria-label="Lesson steps"] button',
  );
  assert.equal(previous.textContent, "Previous");
  assert.equal(next.textContent, "Next");
  assert.equal(levels.length, lesson.levels.length);

  // Flatten only the expected sequence, independent of the player's cursor logic.
  const sequence = lesson.levels.flatMap(({ steps }, level) =>
    steps.map((step) => ({ level, step })),
  );
  function check(index) {
    const { level, step } = sequence[index];
    levels.forEach((button, i) => {
      assert.equal(
        button.getAttribute("aria-current"),
        i === level ? "step" : null,
      );
    });
    assert.equal(previous.disabled, index === 0);
    assert.equal(next.disabled, index === sequence.length - 1);
    assert.equal(
      container.querySelector('[aria-live="polite"]').textContent,
      lesson.title + step.instruction,
    );
    const car = container.querySelector("svg g");
    const offset = Number(
      car.getAttribute("transform").match(/^translate\((-?\d+), 0\)$/)[1],
    );
    assert.equal(
      Number(car.querySelector("rect").getAttribute("x")) + offset,
      step.visual.from,
    );
  }
  return {
    container,
    check,
    levels,
    previous,
    next,
    last: sequence.length - 1,
  };
}

function click(button) {
  act(() => button.click());
}

for (const counts of [
  [1, 1, 1],
  [2, 4, 1],
  [5, 1, 3],
]) {
  test(`initial state, synchronized round trips and boundaries for ${counts}`, (t) => {
    const { check, previous, next, last } = mount(t, counts);
    check(0);
    for (let round = 0; round < 2; round++) {
      for (let i = 1; i <= last + 3; i++) {
        click(next);
        check(Math.min(i, last));
      }
      for (let i = last - 1; i >= -3; i--) {
        click(previous);
        check(Math.max(i, 0));
      }
    }
  });
}

test("jump between levels and reset even when reselecting the active level", (t) => {
  const { check, levels, next, previous } = mount(t);
  click(next);
  check(1);
  click(levels[2]);
  check(5);
  click(previous);
  check(4);
  click(levels[1]);
  check(2);
  click(next);
  check(3);
  click(levels[0]);
  check(0);
});

test("queued actions advance once per click and stop at valid indexes", (t) => {
  const { check, next, previous, last } = mount(t);
  function repeat(button, count) {
    act(() => {
      for (let i = 0; i < count; i++) button.click();
    });
  }
  repeat(next, 2);
  check(2);
  repeat(next, last + 5);
  check(last);
  repeat(previous, last + 5);
  check(0);
});

async function wait(ms) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function checkPlayback(player, state, disabled) {
  const controls = player.container.querySelector("fieldset");
  assert.equal(
    controls.querySelector("[aria-live]").textContent,
    `Playback ${state}`,
  );
  const buttons = Array.from(controls.querySelectorAll("button"));
  assert.deepEqual(
    buttons.map((b) => b.textContent),
    ["Play", "Pause", "Replay"],
  );
  assert.deepEqual(
    buttons.map((b) => b.disabled),
    disabled,
  );
  return buttons;
}

test("Play moves both directions once and navigation interrupts playback", async (t) => {
  const forward = mount(t);
  const reverse = mount(t);
  click(reverse.levels[2]);

  const play = (player) =>
    click(player.container.querySelector("section button"));
  const transform = (player) =>
    player.container.querySelector("svg g").getAttribute("transform");
  await wait(100);
  forward.check(0);
  reverse.check(5);
  play(forward);
  play(reverse);
  await wait(1500);
  for (const [player, midpoint] of [
    [forward, 0],
    [reverse, -60],
  ]) {
    const offset = Number.parseFloat(
      transform(player).slice("translate(".length),
    );
    assert.ok(
      Math.abs(offset - midpoint) < 30,
      `Unexpected midpoint: ${offset}`,
    );
  }
  await wait(1750);
  assert.equal(transform(forward), "translate(180, 0)");
  assert.equal(transform(reverse), "translate(-180, 0)");
  const [, , replay] = checkPlayback(forward, "completed", [true, true, false]);
  click(replay);
  forward.check(0);
  await wait(100);
  assert.notEqual(transform(forward), "translate(-180, 0)");
  click(forward.next);
  forward.check(1);
  checkPlayback(forward, "idle", [false, true, true]);
  await wait(150);
  forward.check(1);
  assert.equal(transform(reverse), "translate(-180, 0)");
});

test("pause preserves progress, replay rewinds, and level changes reset playback", async (t) => {
  const player = mount(t);
  const [play, pause, replay] = checkPlayback(player, "idle", [
    false,
    true,
    true,
  ]);
  const position = () =>
    Number.parseFloat(
      player.container
        .querySelector("svg g")
        .getAttribute("transform")
        .slice(10),
    );
  click(play);
  checkPlayback(player, "playing", [true, false, false]);
  await wait(450);
  const before = position();
  click(play);
  click(pause);
  checkPlayback(player, "paused", [false, true, false]);
  const frozen = position();
  assert.ok(frozen >= before && frozen > -180);
  await wait(200);
  assert.equal(position(), frozen);
  click(play);
  await wait(100);
  assert.ok(position() > frozen);
  click(pause);
  click(replay);
  player.check(0);
  checkPlayback(player, "playing", [true, false, false]);
  await wait(150);
  assert.ok(position() > -180 && position() < frozen);
  click(replay);
  click(replay);
  player.check(0);
  await wait(100);
  click(pause);
  click(player.levels[2]);
  await wait(100);
  checkPlayback(player, "idle", [false, true, true]);
  player.check(5);
});

test("speed changes preserve progress, pause, replay and navigation", async (t) => {
  const player = mount(t);
  const buttons = () =>
    player.container.querySelectorAll("button[aria-pressed]");
  const selected = () =>
    player.container.querySelector('button[aria-pressed="true"]').textContent;
  const position = () =>
    Number.parseFloat(
      player.container
        .querySelector("svg g")
        .getAttribute("transform")
        .slice(10),
    );
  const [play, pause, replay] = checkPlayback(player, "idle", [
    false,
    true,
    true,
  ]);
  assert.match(selected(), /Normal/);
  click(play);
  await wait(400);
  const before = position();
  click(buttons()[0]);
  assert.match(selected(), /Very slow/);
  await wait(400);
  const delta = position() - before;
  assert.ok(delta > 5 && delta < 26, String(delta));
  click(pause);
  const frozen = position();
  click(buttons()[1]);
  await wait(150);
  assert.equal(position(), frozen);
  click(play);
  await wait(400);
  const resumed = position() - frozen;
  assert.ok(resumed > 15 && resumed < 36, String(resumed));
  click(replay);
  player.check(0);
  await wait(400);
  assert.ok(Math.abs(position() + 180 - 24) < 12);
  click(player.next);
  assert.match(selected(), /0.5x/);
  click(player.levels[2]);
  assert.match(selected(), /0.5x/);
  click(player.container.querySelector("section button"));
  await wait(400);
  assert.ok(Math.abs(position() - 44) < 10);
});

test("reduced motion replaces playback with static endpoints and reset", async (t) => {
  const player = mount(t);
  function reduce(value) {
    act(() => {
      media.matches = value;
      media.dispatchEvent(new window.Event("change"));
    });
  }
  t.after(() => reduce(false));
  click(player.container.querySelector("section button"));
  await wait(100);
  reduce(true);
  player.check(0);
  const buttons = player.container.querySelectorAll("section button");
  assert.deepEqual(
    Array.from(buttons, (b) => b.textContent),
    ["Show final position", "Reset"],
  );
  const transform = () =>
    player.container.querySelector("svg g").getAttribute("transform");
  click(buttons[0]);
  assert.equal(transform(), "translate(180, 0)");
  await wait(150);
  assert.equal(transform(), "translate(180, 0)");
  click(buttons[1]);
  player.check(0);
  click(buttons[0]);
  click(player.levels[2]);
  player.check(5);
  click(player.container.querySelector("section button"));
  assert.equal(transform(), "translate(-180, 0)");
  reduce(false);
  player.check(5);
  checkPlayback(player, "idle", [false, true, true]);
});

test("forces keeps evidence hidden until Next and uses no playback controls", (t) => {
  const { loadLesson } = require("../.next/tests/lib/loadLesson");
  const lesson = loadLesson("forces");
  const container = document.createElement("div");
  const root = createRoot(container);
  t.after(() => act(() => root.unmount()));
  act(() => root.render(createElement(LessonPlayer, { lesson })));
  const [previous, next] = container.querySelectorAll(
    '[aria-label="Lesson steps"] button',
  );
  for (const [index, expected] of [
    [2, 4],
    [2, 4],
    [2, 1],
  ].entries()) {
    if (index) click(next);
    if (index < 2) click(next);
    assert.equal(container.querySelectorAll("section button").length, 0);
    assert.doesNotMatch(container.textContent, /m\/s/);
    click(next);
    const rows = container.querySelectorAll("article");
    assert.equal(rows.length, 2);
    rows.forEach((row, i) => {
      assert.ok(row.textContent.includes(`${expected[i]} m/s`));
    });
    click(previous);
    assert.doesNotMatch(container.textContent, /m\/s/);
    click(next);
  }
  for (const [answer, evidence, result] of [
    [0, 1, "Robot A +4 m/s · Robot B +2 m/s"],
    [1, 0, "Cart A +2 m/s · Cart B +4 m/s"],
    [1, 1, "Net force 0 N"],
  ]) {
    click(next);
    const options = () => container.querySelectorAll("section button");
    assert.equal(options().length, 2);
    assert.equal(container.querySelector('[aria-pressed="true"]'), null);
    click(options()[1 - answer]);
    assert.match(container.textContent, /Try again/);
    click(options()[answer]);
    assert.ok(container.textContent.includes(result));
    assert.match(container.textContent, /Which evidence/);
    click(options()[3 - evidence]);
    assert.match(container.textContent, /Try again/);
    click(options()[2 + evidence]);
    assert.match(container.textContent, /acceleration/);
    assert.doesNotMatch(container.textContent, /Try again/);
  }
  assert.equal(next.disabled, true);
});
