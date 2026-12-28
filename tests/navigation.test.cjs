const assert = require("node:assert/strict");
const { test } = require("node:test");
const { JSDOM } = require("jsdom");

const { window } = new JSDOM("", { pretendToBeVisual: true });
const media = new window.EventTarget();
media.matches = false;
window.matchMedia = () => media;
global.requestAnimationFrame = window.requestAnimationFrame.bind(window);
global.window = window;
global.Element = window.Element;
global.HTMLElement = window.HTMLElement;
global.SVGElement = window.SVGElement;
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
  assert.equal(next.disabled, false);
  click(next);
  assert.equal(container.querySelector("input").max, "10");
  click(next);
  assert.equal(container.querySelector("input").max, "6");
  assert.equal(next.disabled, true);
});

function experimentPlayer(t) {
  const { loadLesson } = require("../.next/tests/lib/loadLesson");
  const lesson = loadLesson("forces");
  const container = document.createElement("div");
  const root = createRoot(container);
  t.after(() => act(() => root.unmount()));
  act(() => root.render(createElement(LessonPlayer, { lesson })));
  click(container.querySelectorAll('[aria-label="Learning levels"] button')[2]);
  const [previous, next] = container.querySelectorAll(
    '[aria-label="Lesson steps"] button',
  );
  for (let i = 0; i < 5; i++) click(next);
  function set(value) {
    const slider = container.querySelector("input");
    act(() => {
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set.call(slider, String(value));
      slider.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    assert.equal(slider.value, String(value));
  }
  return {
    container,
    previous,
    next,
    set,
    run: () => click(container.querySelector("section button")),
    cells: () =>
      Array.from(container.querySelectorAll("td"), (cell) => cell.textContent),
  };
}

test("reduced motion, repeated trials, zero force and independent resets", (t) => {
  media.matches = true;
  t.after(() => {
    media.matches = false;
  });
  const { container, previous, next, set, run, cells } = experimentPlayer(t);
  set(10);
  assert.deepEqual(cells(), []);
  run();
  assert.deepEqual(cells(), ["10 N", "5 m/s²", "10 m/s", "10 m"]);
  set(0);
  run();
  assert.deepEqual(cells(), [
    "0 N",
    "10 N",
    "0 m/s²",
    "5 m/s²",
    "0 m/s",
    "10 m/s",
    "0 m",
    "10 m",
  ]);
  run();
  assert.equal(cells()[1], "0 N");
  click(next);
  assert.deepEqual(cells(), []);
  set(1);
  run();
  set(6);
  run();
  assert.deepEqual(cells(), [
    "6 kg",
    "1 kg",
    "1 m/s²",
    "6 m/s²",
    "2 m/s",
    "12 m/s",
    "2 m",
    "12 m",
  ]);
  assert.match(container.textContent, /increased the mass/);
  set(3);
  run();
  assert.match(container.textContent, /decreased the mass/);
  run();
  assert.match(container.textContent, /settings stayed the same/);
  click(previous);
  assert.deepEqual(cells(), []);
  assert.equal(container.querySelector("input").value, "4");
});

test("animated run accelerates, restarts at zero and cancels on navigation", (t) => {
  const { container, next, set, run, cells } = experimentPlayer(t);
  const pending = new Map();
  let id = 0;
  t.mock.method(window, "requestAnimationFrame", (callback) => {
    pending.set(++id, callback);
    return id;
  });
  t.mock.method(window, "cancelAnimationFrame", (key) => pending.delete(key));
  function frame(time) {
    const callbacks = [...pending.values()];
    pending.clear();
    act(() => {
      for (const callback of callbacks) callback(time);
    });
  }
  set(10);
  run();
  assert.equal(container.querySelector("input").disabled, true);
  frame(0);
  frame(1000);
  assert.deepEqual(cells(), []);
  const robot = container.querySelector('div[style*="left:"]');
  assert.equal(robot.style.left, "25%");
  frame(2000);
  assert.equal(robot.style.left, "100%");
  assert.equal(cells()[2], "10 m/s");
  run();
  assert.equal(robot.style.left, "0%");
  assert.doesNotMatch(container.textContent, /Remember/);
  click(next);
  assert.equal(pending.size, 0);
  assert.deepEqual(cells(), []);
});

test("Remember repeats after each experiment and persists through slider changes", (t) => {
  media.matches = true;
  t.after(() => {
    media.matches = false;
  });
  const { container, run, set, next } = experimentPlayer(t);
  const check = () => {
    const panel = container.querySelector("section[aria-labelledby]");
    assert.equal(panel.querySelector("h2").textContent, "Remember");
    assert.deepEqual(
      Array.from(panel.querySelectorAll("strong"), (node) => node.textContent),
      ["Force", "Net force", "Mass", "Acceleration"],
    );
    assert.deepEqual(
      Array.from(container.querySelectorAll("[aria-describedby]")).flatMap(
        (node) =>
          node
            .getAttribute("aria-describedby")
            .split(" ")
            .map((id) => container.querySelector(`[id="${id}"]`).textContent),
      ),
      [
        "The combined effect of all forces acting on an object.",
        "A push or pull on an object.",
        "The amount of matter in an object.",
        "How quickly an object's speed or direction changes.",
      ],
    );
  };
  for (const value of [0, 6]) {
    assert.doesNotMatch(container.textContent, /Remember/);
    run();
    check();
    set(value);
    check();
    run();
    check();
    click(next);
  }
});

test("Learn explains completed trials while Explore keeps controls and measurements", (t) => {
  media.matches = true;
  t.after(() => {
    media.matches = false;
  });
  const { container, set, run, next } = experimentPlayer(t);
  const learn = () => container.querySelector('[aria-label="Learn"]');
  const explore = () => container.querySelector('[aria-label="Explore"]');
  const feedback = () =>
    Array.from(
      learn().querySelectorAll("[aria-live] p"),
      (p) => p.textContent,
    ).join(" ");
  assert.equal(feedback(), "");
  assert.equal(learn().querySelector("input,button,table"), null);
  assert.ok(explore().querySelector('input[type="range"]'));
  set(0);
  run();
  assert.match(
    feedback(),
    /The net force is 0 N. Its acceleration is 0 m\/s². The robot stays at rest/,
  );
  assert.doesNotMatch(feedback(), /pushes|increases/);
  run();
  assert.match(feedback(), /settings stayed the same.*stays at rest/);
  assert.match(feedback(), /Both runs ended at the same speed of 0 m\/s/);
  assert.doesNotMatch(feedback(), /increases by|pushes it forward/);
  assert.deepEqual(
    Array.from(learn().querySelectorAll("h2"), (h) => h.textContent),
    ["What happened and why", "Remember"],
  );
  assert.doesNotMatch(explore().textContent, /Remember|What happened|at rest/);
  assert.ok(explore().querySelector("table"));
  set(10);
  run();
  assert.match(feedback(), /increased the net force from 0 N to 10 N/);
  assert.match(feedback(), /Acceleration increased from 0 to 5 m\/s²/);
  set(0);
  run();
  assert.match(
    feedback(),
    /Final speed was 0 m\/s this time and 10 m\/s last time/,
  );
  assert.match(feedback(), /stays at rest/);
  click(next);
  assert.equal(feedback(), "");
  set(3);
  run();
  assert.equal(
    feedback(),
    "The robot has a mass of 3 kg. A net force of 6 N pushes it forward. Its acceleration is 2 m/s². This means its speed increases by 2 m/s every second. After 2 seconds, its speed is 4 m/s.",
  );
  const bold = Array.from(
    learn().querySelectorAll("[aria-live] strong"),
    (node) => node.textContent,
  );
  for (const term of [
    "mass",
    "3 kg",
    "net force",
    "6 N",
    "acceleration",
    "2 m/s²",
    "2 m/s",
    "2 seconds",
    "4 m/s",
  ])
    assert.ok(bold.includes(term), term);
  const first = feedback();
  set(5);
  assert.equal(feedback(), first);
  run();
  assert.match(
    feedback(),
    /increased the mass from 3 kg to 5 kg. Net force stayed at 6 N. Acceleration decreased from 2 to 1.2 m\/s². This means its speed increases by 1.2 m\/s every second. Final speed was 2.4 m\/s this time and 4 m\/s last time/,
  );
  run();
  assert.match(feedback(), /Both runs ended at the same speed of 2.4 m\/s/);
  set(1);
  run();
  assert.match(
    feedback(),
    /Final speed was 12 m\/s this time and 2.4 m\/s last time/,
  );
});

test("net force feedback uses the completed fractional acceleration", (t) => {
  media.matches = true;
  t.after(() => {
    media.matches = false;
  });
  const { container, set, run } = experimentPlayer(t);
  set(3);
  run();
  const feedback = container.querySelector('[aria-label="Learn"] [aria-live]');
  assert.deepEqual(
    Array.from(feedback.querySelectorAll("p"), (p) => p.textContent),
    [
      "The robot has a mass of 2 kg.",
      "A net force of 3 N pushes it forward.",
      "Its acceleration is 1.5 m/s². This means its speed increases by 1.5 m/s every second.",
      "After 2 seconds, its speed is 3 m/s.",
    ],
  );
  set(1);
  run();
  assert.match(
    feedback.textContent,
    /speed increases by 0.5 m\/s every second/,
  );
  assert.match(
    feedback.textContent,
    /Final speed was 1 m\/s this time and 3 m\/s last time/,
  );
});

test("one hours slider synchronizes the rental workspace without navigation", (t) => {
  const { loadLesson } = require("../.next/tests/lib/loadLesson");
  const lesson = loadLesson("linear-functions");
  const container = document.createElement("div");
  const root = createRoot(container);
  t.after(() => act(() => root.unmount()));
  act(() => root.render(createElement(LessonPlayer, { lesson })));
  assert.equal(container.querySelector("button,nav"), null);
  assert.equal(container.querySelectorAll("input").length, 1);
  const slider = container.querySelector('input[type="range"]');
  assert.deepEqual(
    [slider.min, slider.max, slider.step, slider.value],
    ["0", "6", "1", "0"],
  );
  assert.doesNotMatch(container.textContent, /\$11/);
  assert.equal(container.querySelectorAll("dt").length, 4);
  const plot = container.querySelector('[role="img"]');
  // CSSOM rounds fractional percentages when serializing inline styles.
  function checkPercent(actual, expected) {
    assert.ok(actual.endsWith("%"));
    assert.ok(Math.abs(Number.parseFloat(actual) - expected) < 0.0001);
  }
  const fixed = plot.querySelector("line").outerHTML;
  for (const h of [0, 1, 2, 3, 4, 5, 6, 0]) {
    const total = [3, 5, 7, 9, 11, 13, 15][h];
    act(() => {
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set.call(slider, String(h));
      slider.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    assert.equal(plot.querySelector("line").outerHTML, fixed);
    assert.ok(
      plot
        .getAttribute("aria-label")
        .includes(`Selected point (${h}, ${total})`),
    );
    checkPercent(plot.lastElementChild.style.left, (100 * h) / 6);
    checkPercent(plot.lastElementChild.style.bottom, (100 * total) / 15);
    const blocks = container.querySelectorAll("li");
    assert.equal(blocks.length, h + 1);
    blocks.forEach((block, i) => {
      assert.equal(block.textContent, i ? `Hour ${i} $2` : "Starting fee $3");
      checkPercent(block.style.width, (100 * (i ? 2 : 3)) / 15);
    });
    assert.deepEqual(
      Array.from(
        container.querySelectorAll('[aria-label="Equation"] p'),
        (p) => p.textContent,
      ),
      ["y = mx + b", "y = 2x + 3", `y = 2 × ${h} + 3`, `y = $${total}`],
    );
    const message = container.querySelector("[aria-live]").textContent;
    assert.ok(message.endsWith(`The total cost is $${total}.`));
    if (h === 4) assert.match(message, /multiply 4 by \$2 to get \$8/);
    else if (h === 0) assert.match(message, /no hourly charges/);
    else assert.ok(message.includes(`$${2 * h} more`));
  }
});

function fractionPlayer(t, reduced) {
  media.matches = reduced;
  const lesson = require("../.next/tests/lib/loadLesson").loadLesson(
    "equivalent-fractions",
  );
  const container = document.createElement("div");
  const root = createRoot(container);
  t.after(() => {
    act(() => root.unmount());
    media.matches = false;
  });
  act(() => root.render(createElement(LessonPlayer, { lesson })));
  const slider = container.querySelector("input");
  const replay = container.querySelector("button");
  const pizzas = [...container.querySelectorAll("figure svg")];
  const counts = () =>
    pizzas.map((svg) => [
      svg.querySelectorAll("path[data-eaten]").length,
      svg.querySelectorAll('path[data-eaten="true"]').length,
    ]);
  const fractions = () =>
    Array.from(container.querySelectorAll('[role="math"]'), (node) =>
      node.getAttribute("aria-label"),
    );
  const select = (n) =>
    act(() => {
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set.call(slider, String(n));
      slider.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  return {
    container,
    slider,
    replay,
    pizzas,
    counts,
    fractions,
    select,
    lesson,
  };
}

test("pizza sequence divides each whole, highlights slices, reveals fractions and replays", (t) => {
  const queued = new Map();
  let id = 0;
  t.mock.method(window, "setTimeout", (fn) => {
    queued.set(++id, fn);
    return id;
  });
  t.mock.method(window, "clearTimeout", (key) => queued.delete(key));
  const {
    container,
    slider,
    replay,
    pizzas,
    counts,
    fractions,
    select,
    lesson,
  } = fractionPlayer(t, false);
  assert.equal(pizzas.length, 2);
  assert.equal(
    pizzas[0].getAttribute("viewBox"),
    pizzas[1].getAttribute("viewBox"),
  );
  assert.equal(
    pizzas[0].getAttribute("class"),
    pizzas[1].getAttribute("class"),
  );
  assert.equal(container.querySelectorAll("button,input,nav").length, 2);
  assert.equal(replay.textContent, "Replay");
  assert.deepEqual(counts(), [
    [0, 0],
    [0, 0],
  ]);
  for (const expected of [
    [
      [4, 0],
      [0, 0],
    ],
    [
      [4, 0],
      [8, 0],
    ],
    [
      [4, 2],
      [8, 0],
    ],
    [
      [4, 2],
      [8, 4],
    ],
    [
      [4, 2],
      [8, 4],
    ],
  ]) {
    assert.deepEqual(fractions(), []);
    const [key, fn] = queued.entries().next().value;
    queued.delete(key);
    act(() => fn());
    assert.deepEqual(counts(), expected);
  }
  assert.deepEqual(fractions(), ["2 over 4", "4 over 8"]);
  assert.ok(container.textContent.includes(lesson.think));
  assert.ok(!container.textContent.includes(lesson.answer));
  select(12);
  assert.equal(container.querySelectorAll(".pizza-cut").length, 12);
  assert.equal(container.querySelectorAll(".pizza-shaded").length, 6);
  assert.equal(container.querySelector(".pizza-numerator").textContent, "6");
  assert.equal(container.querySelector(".pizza-denominator").textContent, "12");
  click(replay);
  assert.deepEqual(counts(), [
    [0, 0],
    [0, 0],
  ]);
  assert.equal(slider.value, "8");
  assert.deepEqual(fractions(), []);
  assert.ok(!container.textContent.includes(lesson.answer));
  select(2);
  assert.deepEqual(counts(), [
    [4, 2],
    [2, 1],
  ]);
  assert.equal(queued.size, 0);
});

test("reduced motion shows the completed story and keeps the original facts across all slider positions", (t) => {
  const { container, slider, replay, counts, fractions, select, lesson } =
    fractionPlayer(t, true);
  assert.deepEqual(
    [slider.min, slider.max, slider.step, slider.value],
    ["2", "12", "2", "8"],
  );
  assert.deepEqual(fractions(), ["2 over 4", "4 over 8"]);
  assert.deepEqual(counts(), [
    [4, 2],
    [8, 4],
  ]);
  assert.equal(container.querySelector("dl"), null);
  const shaded = () =>
    container
      .querySelector('figure:last-child svg path[fill^="url"]')
      .getAttribute("d");
  const originalShade = shaded();
  const original = container.querySelector("table").textContent;
  assert.match(original, /Total slices48Slices eaten24/);
  for (const n of lesson.divisions) {
    select(n);
    assert.deepEqual(counts(), [
      [4, 2],
      [n, n / 2],
    ]);
    assert.deepEqual(fractions(), [
      "2 over 4",
      `${n / 2} over ${n}`,
      `${n / 2} over ${n}`,
      "2 over 4",
      "4 over 8",
      "1 over 2",
    ]);
    assert.equal(shaded(), originalShade);
    const explanation = container.querySelector("[aria-live]").textContent;
    assert.ok(explanation.includes(`${n / 2} of ${n} equal slices`));
    assert.ok(
      explanation.includes(
        n === 8
          ? lesson.comparison.same
          : n < 8
            ? lesson.comparison.fewer
            : lesson.comparison.more,
      ),
    );
    assert.equal(
      container.querySelector(
        ".pizza-cut,.pizza-numerator,.pizza-denominator,.pizza-shaded",
      ),
      null,
    );
    assert.equal(container.querySelector("table").textContent, original);
    assert.match(
      container.textContent,
      /Alex's pizza has 8 equal slices. He eats 4 slices./,
    );
    assert.ok(container.textContent.includes(lesson.answer));
    assert.equal(container.querySelectorAll("dt").length, 3);
  }
  click(replay);
  assert.deepEqual(fractions(), ["2 over 4", "4 over 8"]);
  assert.equal(container.querySelector("dl"), null);
  assert.equal(slider.value, "8");
});

function waterPlayer(t, reduced) {
  media.matches = reduced;
  const lesson = require("../.next/tests/lib/loadLesson").loadLesson(
    "adding-fractions",
  );
  const container = document.createElement("div");
  const root = createRoot(container);
  t.after(() => {
    act(() => root.unmount());
    media.matches = false;
  });
  act(() => root.render(createElement(LessonPlayer, { lesson })));
  const slider = container.querySelector("input");
  const replay = container.querySelector("button");
  const vessels = [...container.querySelectorAll("figure svg")];
  const levels = () =>
    vessels.map((v) =>
      Array.from(v.querySelectorAll("[data-water]"), (rect) =>
        Number(rect.getAttribute("height")),
      ).reduce((a, b) => a + b, 0),
    );
  const live = container.querySelector("[aria-live]");
  const equation = () =>
    Array.from(live.querySelectorAll('[role="math"]'), (node) =>
      node.getAttribute("aria-label"),
    );
  function select(n) {
    act(() => {
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set.call(slider, String(n));
      slider.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  }
  return {
    container,
    lesson,
    slider,
    replay,
    vessels,
    levels,
    live,
    equation,
    select,
  };
}

test("water story synchronizes fills, equal partitions, addition, answer and Replay", (t) => {
  const queue = new Map();
  let id = 0;
  t.mock.method(window, "setTimeout", (fn) => {
    queue.set(++id, fn);
    return id;
  });
  t.mock.method(window, "clearTimeout", (key) => queue.delete(key));
  const {
    container,
    lesson,
    slider,
    replay,
    vessels,
    levels,
    live,
    equation,
    select,
  } = waterPlayer(t, false);
  assert.equal(container.querySelectorAll("input,button,nav").length, 2);
  assert.equal(vessels.length, 3);
  assert.equal(new Set(vessels.map((v) => v.getAttribute("viewBox"))).size, 1);
  assert.deepEqual(levels(), [0, 0, 0]);
  const start = ["1 over 2", "1 over 4"];
  const common = ["2 over 4", "1 over 4"];
  for (let stage = 1; stage <= 6; stage++) {
    const [key, fn] = queue.entries().next().value;
    queue.delete(key);
    act(() => fn());
    assert.deepEqual(levels(), [80, stage >= 2 ? 40 : 0, stage >= 5 ? 120 : 0]);
    assert.equal(
      vessels[0].querySelectorAll("g[transform]").length,
      stage >= 3 ? 3 : 1,
    );
    assert.equal(live.querySelector("p").textContent, lesson.steps[stage]);
    assert.deepEqual(
      equation(),
      stage < 4
        ? start
        : stage === 4
          ? ["1 over 2", "2 over 4"]
          : stage === 5
            ? [...start, ...common]
            : [...start, ...common, "3 over 4"],
    );
  }
  select(4);
  click(replay);
  assert.equal(slider.value, "1");
  assert.deepEqual(levels(), [0, 0, 0]);
  assert.equal(queue.size, 1);
  select(3);
  assert.equal(queue.size, 0);
  assert.deepEqual(levels(), [80, 120, 200]);
});

test("reduced motion and every water slider position keep liters and equations synchronized", (t) => {
  const { container, slider, replay, vessels, levels, live, equation, select } =
    waterPlayer(t, true);
  const original = container.querySelector("section").textContent;
  assert.deepEqual([slider.min, slider.max, slider.value], ["0", "4", "1"]);
  assert.deepEqual(levels(), [80, 40, 120]);
  for (const n of [0, 1, 2, 3, 4, 0]) {
    select(n);
    assert.deepEqual(levels(), [80, n * 40, 80 + n * 40]);
    assert.equal(
      new Set(vessels.map((v) => v.getAttribute("viewBox"))).size,
      1,
    );
    assert.equal(
      vessels[2].querySelector("clipPath rect").getAttribute("height"),
      n > 2 ? "240" : "160",
    );
    assert.deepEqual(equation().slice(0, 5), [
      "1 over 2",
      `${n} over 4`,
      "2 over 4",
      `${n} over 4`,
      `${n + 2} over 4`,
    ]);
    assert.ok(live.querySelector("p").textContent.length > 0);
    assert.equal(container.querySelector("section").textContent, original);
  }
  click(replay);
  assert.equal(slider.value, "1");
  assert.deepEqual(levels(), [80, 40, 120]);
});
