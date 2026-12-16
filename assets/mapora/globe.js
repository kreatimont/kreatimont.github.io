// The hero's planet: Mapora itself. Drag to spin, tap a country to light it up, or type its name.
(async () => {
  // Mapora's lines. Russian ones avoid the past tense, which would guess the visitor's gender.
  const TEXT = {
    en: {
      first: n => `${n}! That's your first. Where else?`,
      five: n => `${n}! Five places. The app has room for your cities too.`,
      more: (n, count) => `${n}! That makes ${count}.`,
      off: n => `${n} is off the map again.`,
      already: n => `${n} is already lit up.`,
      missing: q => `I can't find "${q}". Try its English name.`,
      clear: "All clear. Where have you been?",
    },
    ru: {
      first: n => `${n}! Начало положено. Что дальше?`,
      five: n => `${n}! Уже пять. А в приложении можно отмечать и города.`,
      more: (n, count) => `${n}! Мест на карте: ${count}.`,
      off: n => `${n}: убираю с карты.`,
      already: n => `${n} уже на карте.`,
      missing: q => `Не нахожу «${q}». Проверь название.`,
      clear: "Карта чистая. С чего начнём?",
    },
  };
  const lang = document.documentElement.lang in TEXT ? document.documentElement.lang : "en", text = TEXT[lang];
  const $ = id => document.getElementById(id);
  const canvas = $("globe"), planet = $("planet"), face = $("face"), eyes = $("eyes"), bubble = $("bubble");
  const picker = $("picker"), input = $("place"), reset = $("reset");
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const OCEAN = ["#f6fbff", "#d9e8f5"], LAND = [195, 220, 241], VISITED = [47, 194, 124];

  const projection = d3.geoOrthographic().clipAngle(90).precision(.4).rotate([-12, -34]);
  let R = 0, world = [], tapped = false, dirty = true, visible = true, flight = null, ripple = null, spin = [0, 0];
  const lit = new Map();      // place -> when it was lit
  const fading = new Map();   // place -> when it was switched off

  const mix = k => `rgb(${LAND.map((c, i) => Math.round(c + (VISITED[i] - c) * k)).join()})`;
  const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

  function resize() {
    const size = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
    const pixels = Math.round(size * dpr);
    if (!size || (canvas.width === pixels && R === size / 2)) return;
    R = size / 2;
    canvas.width = canvas.height = pixels;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    projection.translate([R, R]).scale(R);
    draw(performance.now());   // resizing clears the canvas; waiting for the next frame would show it empty
  }

  // Countries are drawn here rather than with d3.geoPath: its horizon clipping has to guess which side of a ring is
  // inside, and a wrong guess fills the whole globe for a frame. Here points beyond the horizon slide to the globe's
  // edge, so a shape can only get thinner as it turns away.
  const unit = ([lon, lat]) => {
    const l = lon * Math.PI / 180, f = lat * Math.PI / 180;
    return [Math.cos(f) * Math.cos(l), Math.cos(f) * Math.sin(l), Math.sin(f)];
  };
  let east, north, toward;
  function aim() {
    const [l, p] = projection.rotate(), a = -l * Math.PI / 180, b = -p * Math.PI / 180;
    east = [-Math.sin(a), Math.cos(a), 0];
    north = [-Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b)];
    toward = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
  }
  function trace(place) {
    for (const ring of place.rings) {
      let seen = false;
      for (let i = 0; i < ring.length && !seen; i += 3)
        seen = ring[i] * toward[0] + ring[i + 1] * toward[1] + ring[i + 2] * toward[2] > 0;
      if (!seen) continue;
      for (let i = 0; i < ring.length; i += 3) {
        let x = ring[i] * east[0] + ring[i + 1] * east[1], y = ring[i] * north[0] + ring[i + 1] * north[1] + ring[i + 2] * north[2];
        if (ring[i] * toward[0] + ring[i + 1] * toward[1] + ring[i + 2] * toward[2] < 0) {
          const d = Math.hypot(x, y) || 1;
          x /= d; y /= d;
        }
        if (i) ctx.lineTo(R + x * R, R - y * R); else ctx.moveTo(R + x * R, R - y * R);
      }
      ctx.closePath();
    }
  }

  function draw(now) {
    aim();
    const g = ctx.createRadialGradient(R, R * .7, R * .2, R, R, R);
    g.addColorStop(0, OCEAN[0]); g.addColorStop(.7, OCEAN[0]); g.addColorStop(1, OCEAN[1]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(R, R, R, 0, 7); ctx.fill();
    ctx.lineJoin = "round"; ctx.lineWidth = Math.max(.7, R / 450); ctx.strokeStyle = OCEAN[0];

    const center = projection.invert([R, R]), colored = [];
    ctx.beginPath();
    for (const p of world) {
      if (d3.geoDistance(center, p.center) > Math.PI / 2 + p.reach) continue;
      if (lit.has(p) || fading.has(p)) colored.push(p); else trace(p);
    }
    ctx.fillStyle = mix(0); ctx.fill(); ctx.stroke();
    for (const p of colored) {
      const k = lit.has(p) ? ease((now - lit.get(p)) / 500) : 1 - ease((now - fading.get(p)) / 300);
      ctx.fillStyle = mix(k);
      ctx.beginPath(); trace(p); ctx.fill(); ctx.stroke();
      if (p.reach < .012 && d3.geoDistance(center, p.center) < Math.PI / 2) {   // a speck needs a dot to be seen
        const [x, y] = projection(p.center);
        ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
      }
      if (fading.has(p) && k <= 0) fading.delete(p);
    }
    if (ripple) {
      const k = (now - ripple.at) / 800;
      if (k >= 1) ripple = null;
      else if (d3.geoDistance(center, ripple.point) < Math.PI / 2) {
        const [x, y] = projection(ripple.point);
        ctx.beginPath(); ctx.arc(x, y, 6 + ease(k) * R * .22, 0, 7);
        ctx.strokeStyle = `rgba(${VISITED.join()},${.8 * (1 - k)})`; ctx.lineWidth = 3; ctx.stroke();
      }
    }
  }

  let last = 0;
  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    if (visible && world.length) {
      const [l, p] = projection.rotate();
      if (flight) {
        const k = ease((now - flight.at) / 900);
        projection.rotate([flight.from[0] + flight.by[0] * k, flight.from[1] + flight.by[1] * k]);
        if (k >= 1) { const then = flight.then; flight = null; then(); }
        dirty = true;
      } else if (!drag && Math.hypot(...spin) > .002) {
        turn(l + spin[0] * dt, p + spin[1] * dt);
        spin = spin.map(v => v * Math.pow(.995, dt));
      } else if (!tapped && !drag && !still.matches) {
        turn(l + dt * .004, p);
      }
      const busy = ripple || fading.size || [...lit.values()].some(t => now - t < 600);
      if (dirty || busy) { dirty = false; draw(now); }
    }
    requestAnimationFrame(frame);
  }
  const turn = (l, p) => { projection.rotate([l, Math.max(-75, Math.min(75, p))]); dirty = true; };

  // ---- Mapora's reactions
  let smileTimer;
  function say(text, happy) {
    bubble.textContent = text;
    clearTimeout(smileTimer);
    face.classList.toggle("smile", !!happy);
    if (happy) smileTimer = setTimeout(() => face.classList.remove("smile"), 1400);
  }
  addEventListener("pointermove", e => {
    const b = face.getBoundingClientRect();
    const x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, d = Math.hypot(x, y) || 1;
    const far = Math.min(1, d / 300);
    eyes.setAttribute("transform", `translate(${(x / d * far * 16).toFixed(1)} ${(y / d * far * 12).toFixed(1)})`);
  }, { passive: true });

  function toggle(p, point) {
    const now = performance.now();
    tapped = true; dirty = true;
    if (lit.has(p)) {
      lit.delete(p); fading.set(p, now);
      say(text.off(p.n));
    } else {
      fading.delete(p); lit.set(p, now);
      if (!still.matches) ripple = { at: now, point };
      const n = lit.size;
      say(n === 1 ? text.first(p.n) : n === 5 ? text.five(p.n) : text.more(p.n, n), true);
    }
    reset.hidden = !lit.size;
  }

  function placeAt(x, y) {
    if (Math.hypot(x - R, y - R) > R) return null;
    const point = projection.invert([x, y]);
    const hit = world.find(p => p.n && d3.geoDistance(point, p.center) < p.reach + .01 && d3.geoContains(p.shape, point));
    if (hit) return { place: hit, point };
    // Near miss: the closest small place under a fingertip
    let best = null, near = 14 / R;
    for (const p of world) if (p.n && p.reach < .06) {
      const d = d3.geoDistance(point, p.center);
      if (d < near) { near = d; best = p; }
    }
    return best && { place: best, point: best.center };
  }

  // ---- Dragging and tapping
  let drag = null;
  const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener("pointerdown", e => {
    if (e.button) return;
    drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 };
    spin = [0, 0]; flight = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!drag) { if (e.pointerType === "mouse") canvas.classList.toggle("over", !!placeAt(...at(e))); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t);
    drag.moved += Math.hypot(dx, dy);
    if (drag.moved < 5) return;
    canvas.classList.add("dragging");
    const k = 57.3 / R, [l, p] = projection.rotate();
    turn(l + dx * k, p - dy * k);
    spin = still.matches ? [0, 0] : [dx * k / dt, -dy * k / dt];
    Object.assign(drag, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  });
  canvas.addEventListener("pointerup", e => {
    if (!drag) return;
    const wasTap = drag.moved < 5;
    if (e.timeStamp - drag.t > 80) spin = [0, 0];
    drag = null; canvas.classList.remove("dragging");
    if (!wasTap) { tapped = true; return; }
    const hit = placeAt(...at(e));
    if (hit) toggle(hit.place, hit.point);
  });
  canvas.addEventListener("pointercancel", () => { drag = null; canvas.classList.remove("dragging"); });

  // ---- Typing a name
  const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  // Safari's suggestion list takes the first Enter for itself; a full name doesn't need it
  input.addEventListener("keydown", e => {
    const q = plain(input.value);
    if (e.key !== "Enter" || e.isComposing || !world.some(p => p.n && (plain(p.n) === q || plain(p.en) === q))) return;
    e.preventDefault();
    picker.requestSubmit();
  });
  picker.addEventListener("submit", e => {
    e.preventDefault();
    const q = plain(input.value);
    if (!q) { input.focus(); return; }
    const named = world.filter(p => p.n);
    const p = named.find(p => plain(p.n) === q || plain(p.en) === q) || named.find(p => plain(p.n).startsWith(q) || plain(p.en).startsWith(q));
    if (!p) { say(text.missing(input.value.trim())); return; }
    input.value = "";
    tapped = true; spin = [0, 0];
    const light = () => lit.has(p) ? say(text.already(p.n), true) : toggle(p, p.center);
    const from = projection.rotate(), to = [-p.center[0], Math.max(-75, Math.min(75, -p.center[1] + 26))];   // above the eyes
    if (still.matches) { turn(...to); light(); return; }
    flight = { at: performance.now(), from, by: [((to[0] - from[0]) % 360 + 540) % 360 - 180, to[1] - from[1]], then: light };
  });
  reset.addEventListener("click", () => {
    const now = performance.now();
    for (const p of lit.keys()) fading.set(p, now);
    lit.clear(); reset.hidden = true; dirty = true;
    say(text.clear);
  });

  // ---- Start
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(planet);
  resize();
  const load = async name => (await fetch(`/assets/mapora/data/${name}.json`)).json();
  const [places, names] = await Promise.all([load("world"), lang === "en" ? {} : load(`names-${lang}`)]);
  world = places.map(({ id, n: en, g }) => {
    const n = en && (names[id] || en);
    const shape = { type: "MultiPolygon", coordinates: g };
    // Aim at the biggest piece: France, not the midpoint between France and its islands
    const main = g.reduce((a, b) => d3.geoArea({ type: "Polygon", coordinates: b }) > d3.geoArea({ type: "Polygon", coordinates: a }) ? b : a);
    const center = d3.geoCentroid({ type: "Polygon", coordinates: main });
    let reach = 0;
    for (const poly of g) for (const c of poly[0]) reach = Math.max(reach, d3.geoDistance(center, c));
    const rings = g.flat().map(ring => Float64Array.from(ring.flatMap(unit)));
    return { id, n, en, shape, rings, center, reach };
  });
  $("places").append(...world.filter(p => p.n).sort((a, b) => a.n.localeCompare(b.n, lang)).map(p => new Option(p.n, p.n)));
  picker.hidden = false;
  dirty = true;
  requestAnimationFrame(frame);
})();
