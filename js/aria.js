// ---------------------------------------------------------------- config
const ASSETS = {
    images: {
        aria_idle: "assets/images/aria/aria_1.png",
        aria_press: "assets/images/aria/aria_2.png",
        bg_1: "assets/images/bg/bg_1.png",
        bg_2: "assets/images/bg/bg_2.png",
        mouse_up: "assets/images/mouse/mouse_black_1.png",
        mouse_down: "assets/images/mouse/mouse_black_2.png",
        particle_1: "assets/images/particle_1.png",
        particle_2: "assets/images/particle_2.png"
    },
    audio: {
        pop: "assets/audio/pop-39222.wav"
    }
};

const THEME = {
    bg: "rgb(126 214 190)",
    bgPattern: 0.4,         
    text: "#000",
    boot: {
        back: "#0b0a10",
        dim: "#5f8f86",
        ok: "#8fe6cb",
        hi: "#ff8fb8",
        warn: "#ff6b6b"
    }
};

const CREDITS = {
    author: "DelusionalRobot",
    repo: "github.com/DelusionalRobot/Small-Aria-Project",
    rights: "Aria (c) HoYoverse - fan project"
};

const PARTICLES_PER_CLICK = 3;
const PARTICLE_POOL = PARTICLES_PER_CLICK * 3;

// ---------------------------------------------------------------- utils
const lerp = (a, b, n) => (1 - n) * a + n * b;
const map = (n, a1, b1, a2, b2) => ((n - a1) / (b1 - a1)) * (b2 - a2) + a2;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

const Easing = {
    easeInExpo: x => x === 0 ? 0 : Math.pow(2, 10 * x - 10),
    easeInOutExpo: x => x === 0 ? 0 : x === 1 ? 1
        : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2,
    easeInQuint: x => x * x * x * x * x
};

let c, ctx, deltatime = 0, lastUpdate = 0;

function updateDeltatime() {
    const now = performance.now();
    deltatime = Math.min((now - lastUpdate) / 1000, 0.1);
    lastUpdate = now;
}

// ---------------------------------------------------------------- loading
const IMG = {}, SND = {};

function loadAssets(onAsset) {
    const settle = (store, key, src, el, ok, t0, resolve) => {
        store[key] = el;
        if (!ok) console.warn("missing: " + src);
        onAsset(src, ok, performance.now() - t0);
        resolve();
    };

    const one = (store, key, src, el, event) => new Promise(resolve => {
        const t0 = performance.now();
        el.addEventListener(event, () => settle(store, key, src, el, true, t0, resolve), { once: true });
        el.addEventListener("error", () => settle(store, key, src, el, false, t0, resolve), { once: true });
        el.src = src;
    });

    return Promise.all([
        ...Object.entries(ASSETS.images).map(([k, src]) => one(IMG, k, src, new Image(), "load")),
        ...Object.entries(ASSETS.audio).map(([k, src]) => one(SND, k, src, new Audio(), "canplaythrough"))
    ]);
}

// Isolate one colour channel of an image, keeping its alpha. dont change please.
// Saves shipping hand-made _r/_g/_b copies of every pose like the original did.
function channelOf(img, color) {
    const cv = document.createElement("canvas");
    cv.width = img.naturalWidth || 1;
    cv.height = img.naturalHeight || 1;

    const x = cv.getContext("2d");
    if (!img.naturalWidth) return cv;

    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = "multiply";
    x.fillStyle = color;
    x.fillRect(0, 0, cv.width, cv.height);
    x.globalCompositeOperation = "destination-in";
    x.drawImage(img, 0, 0);
    return cv;
}

// ---------------------------------------------------------------- entities
class Aria {

    constructor() {
        // poses[state] = [base, red, green, blue]
        this.poses = [IMG.aria_idle, IMG.aria_press].map(img => [
            img,
            channelOf(img, "#f00"),
            channelOf(img, "#0f0"),
            channelOf(img, "#00f")
        ]);

        this.state = 0;
        this.tint = 0;
        this.multiplier = 0;
        this.charging = false;

        this.audio = SND.pop;
        this.audio.volume = 0.8;
    }

    setState(state) { this.state = state; }
    start() { this.charging = true; }
    stop() { this.charging = false; }

    playAudio() {
        this.audio.currentTime = 0;
        this.audio.play().catch(() => { }); 
    }

    rect(img) {
        const h = c.height * 0.94;
        const w = h * ((img.naturalWidth || 1) / (img.naturalHeight || 1));
        return { x: (c.width - w) / 2, y: c.height - h, w, h };
    }

    draw(ctx) {
        const [base, r, g, b] = this.poses[this.state];
        const { x, y, w, h } = this.rect(base);

        if (this.tint <= 0) {
            ctx.drawImage(base, x, y, w, h);
            return;
        }

        const shake = (w * 0.006) * this.multiplier * Easing.easeInExpo(this.tint);
        let xAvg = 0, yAvg = 0;

        ctx.save();
        [r, g, b].forEach((layer, i) => {
            ctx.globalCompositeOperation = i === 0 ? "source-over" : "lighten";

            const ox = ((Math.random() * 2) - 1) * shake;
            const oy = ((Math.random() * 2) - 1) * shake;
            xAvg += ox / 3;
            yAvg += oy / 3;

            ctx.drawImage(layer, x + ox, y + oy, w, h);
        });

        ctx.globalAlpha = Easing.easeInOutExpo(this.tint) / 2;
        ctx.globalCompositeOperation = "multiply";
        ctx.filter = "hue-rotate(25deg) saturate(90%) brightness(1.5)";
        ctx.drawImage(b, x + xAvg, y + yAvg, w, h);
        ctx.restore();
    }

    update(dt) {
        const speed = 0.25;

        if (this.charging) {
            this.multiplier += dt;
            this.tint += dt * speed;
        } else {
            this.multiplier -= dt * 2;
            this.tint -= dt * speed * 4;
        }

        this.multiplier = clamp(this.multiplier, 0, 5);
        this.tint = clamp(this.tint, 0, 1);
    }
}

class Particle {

    constructor() {
        this.alive = false;
        this.damping = 0.99;
        this.maxLifetime = 100;
    }

    spawn(x, y, size) {
        this.image = Math.random() < 0.5 ? IMG.particle_1 : IMG.particle_2;
        this.x = x;
        this.y = y;
        this.size = size;
        this.scale = 1;
        this.alpha = 1;
        this.lifetime = 0;
        this.alive = true;
        this.angle = Math.random() * 2 * Math.PI;
        this.spin = Math.random() >= 0.5 ? -1 : 1;

        const forceAngle = map(Math.random(), 0, 1, (5 * Math.PI) / 4, (7 * Math.PI) / 4);
        this.fx = Math.cos(forceAngle) * 4;
        this.fy = Math.sin(forceAngle) * 4;
    }

    draw(ctx) {
        if (!this.alive) return;

        const size = this.size * this.scale;

        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.drawImage(this.image, -size / 2, -size / 2, size, size);
        ctx.restore();
    }

    update(dt) {
        if (!this.alive) return;

        const f = 200 * this.scale;

        this.x += this.fx * dt * f;
        this.y += this.fy * dt * f;
        this.fx *= this.damping;
        this.fy *= this.damping;
        this.y += dt * 2 * f; // this is gravity

        this.angle += this.spin * dt * lerp(2, 20, Easing.easeInQuint(this.alpha));

        this.lifetime += dt * 40;
        this.alpha = clamp(1 - (this.lifetime / this.maxLifetime), 0, 1);
        this.scale = lerp(this.scale, 0, dt * 0.25);

        if (this.lifetime > this.maxLifetime) this.alive = false;
    }
}

class Background {

    constructor() {
        this.frames = [IMG.bg_1, IMG.bg_2];
        this.elapsedTime = 0;
        this.position = { x: 0, y: 0 };
    }

    tile() {
        const s = c.height / 1080;
        const frame = this.frames[0];
        return { w: frame.naturalWidth * s, h: frame.naturalHeight * s };
    }

    draw(ctx) {
        ctx.save();
        ctx.fillStyle = THEME.bg;
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.globalAlpha = THEME.bgPattern;
        ctx.globalCompositeOperation = "screen";

        const frame = this.frames[Math.floor(this.elapsedTime) % 2];
        const { w, h } = this.tile();

        for (let x = this.position.x - w; x < c.width; x += w)
            for (let y = this.position.y - h; y < c.height; y += h)
                ctx.drawImage(frame, x, y, w, h);

        ctx.restore();
    }

    update(dt) {
        this.elapsedTime += dt * 2;

        const { w, h } = this.tile();
        const speed = c.height * 0.05 * dt;

        this.position.x = (this.position.x + speed) % w;
        this.position.y = (this.position.y + speed) % h;
    }
}

class MouseDisplay {

    constructor() {
        this.frames = [IMG.mouse_up, IMG.mouse_down];
        this.state = 0;
    }

    setState(state) { this.state = state; }

    draw(ctx) {
        // off height, not width: on an ultrawide this would otherwise be enormous
        const size = Math.floor(c.height * 0.178);
        ctx.drawImage(this.frames[this.state], 0, c.height - size, size, size);
    }
}

class FloatingText {

    constructor(x, y) {
        this.x = x + ((Math.random() * 2 - 1) * 10);
        this.originY = y;
        this.y = y;
        this.alpha = 1;
        this.lifetime = 0;
        this.maxLife = 100;
    }

    get dead() { return this.lifetime >= this.maxLife; }

    draw(ctx, size) {
        ctx.font = size + "px Arial";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(0,0,0," + this.alpha + ")";
        ctx.fillText("+1", this.x, this.y + (size / 2));
    }

    update(dt) {
        this.lifetime = Math.min(this.lifetime + dt * 100, this.maxLife);
        this.alpha = clamp(1 - (this.lifetime / this.maxLife), 0, 1);
        this.y = this.originY - (c.height * 0.111 * (1 - Easing.easeInExpo(this.alpha)));
    }
}

// ---------------------------------------------------------------- game
let clicked = 0;
let aria, background, mouseDisplay;
let floatingTexts = [];
let particles = [];
let particleIndex = 0;
let chargeTimeout;

// ---------------------------------------------------------------- boot terminal
const BOOT_CPS = 260;           // characters typed per second
const BOOT_LINE_PAUSE = 0.06;   
const BOOT_COLS = 54;           // widest line the terminal must fit, in characters

const boot = {
    lines: [],      // commits {text, cls}
    queue: [],      // waiting to be typed
    typing: null,   // {text, cls, n}
    pause: 0,
    loaded: false,  
    finished: false,
    skip: false,
    flash: 0,
    t: 0,

    push(text, cls = "dim") { this.queue.push({ text, cls }); },

    update(dt) {
        this.t += dt;

        if (this.pause > 0) { this.pause -= dt; return; }

        if (!this.typing) {
            if (!this.queue.length) {
                if (this.loaded) this.finished = true;
                return;
            }
            this.typing = { ...this.queue.shift(), n: 0 };
        }

        this.typing.n += BOOT_CPS * dt * (this.skip ? 24 : 1);

        if (this.typing.n >= this.typing.text.length) {
            this.lines.push(this.typing);
            this.typing = null;
            this.pause = this.skip ? 0 : BOOT_LINE_PAUSE;
        }
    },

    draw() {
        const unit = Math.min(c.height / 44, c.width / (BOOT_COLS * 0.62));
        const lineH = unit * 1.32;
        const x = unit * 1.6;
        const rows = Math.max(4, Math.floor((c.height - unit * 2.4) / lineH) - 1);
        let y = unit * 2.4;

        ctx.fillStyle = THEME.boot.back;
        ctx.fillRect(0, 0, c.width, c.height);

        ctx.save();
        ctx.globalAlpha = 0.92 + Math.random() * 0.08;  
        ctx.font = unit + "px ui-monospace, Consolas, monospace";
        ctx.textAlign = "left";

        for (const line of this.lines.slice(-rows)) {
            ctx.fillStyle = THEME.boot[line.cls];
            ctx.fillText(line.text, x, y);
            y += lineH;
        }

        let caret = x;
        if (this.typing) {
            const shown = this.typing.text.slice(0, Math.floor(this.typing.n));
            ctx.fillStyle = THEME.boot[this.typing.cls];
            ctx.fillText(shown, x, y);
            caret = x + ctx.measureText(shown).width + unit * 0.25;
        }

        if (!this.finished && Math.floor(this.t * 3) % 2 === 0) {
            ctx.fillStyle = THEME.boot.ok;
            ctx.fillRect(caret, y - unit * 0.78, unit * 0.5, unit * 0.92);
        }
        ctx.restore();

        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        for (let sy = 0; sy < c.height; sy += 4) ctx.fillRect(0, sy, c.width, 2);
        ctx.restore();
    },

    drawFlash() {
        if (this.flash <= 0) return;
        ctx.save();
        ctx.globalAlpha = this.flash;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.restore();
    }
};

function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.max(1, Math.round(window.innerWidth * dpr));
    c.height = Math.max(1, Math.round(window.innerHeight * dpr));
}

window.addEventListener("load", () => {
    c = document.querySelector("#canvas");
    ctx = c.getContext("2d");
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    lastUpdate = performance.now();

    boot.push("A-H0L0 TYPE INTELLIGENT TACTICAL CONSTRUCT", "hi");
    boot.push("firmware 2.6 / cold boot", "dim");
    boot.push("");
    boot.push("> whoami", "ok");
    boot.push("built by " + CREDITS.author, "hi");
    boot.push(CREDITS.repo);
    boot.push(CREDITS.rights);
    boot.push("");
    boot.push("> mount ./assets", "ok");

    loadAssets((src, ok, ms) => {
        const name = src.split("/").pop();
        boot.push("  " + (ok ? "[ OK ]" : "[FAIL]") + " " + name.padEnd(18, ".") + " " + ms.toFixed(0) + "ms",
            ok ? "dim" : "warn");
    }).then(() => {
        boot.push("");
        boot.push("> start projection", "ok");
        boot.push("PROJECTION ONLINE", "hi");
        boot.loaded = true;
    });

    const skip = () => { boot.skip = true; };
    window.addEventListener("keydown", skip, { once: true });
    window.addEventListener("pointerdown", skip, { once: true });

    requestAnimationFrame(bootLoop);
});

function bootLoop() {
    updateDeltatime();
    boot.update(deltatime);
    boot.draw();

    if (!boot.finished) return requestAnimationFrame(bootLoop);

    aria = new Aria();
    background = new Background();
    mouseDisplay = new MouseDisplay();
    particles = Array.from({ length: PARTICLE_POOL }, () => new Particle());

    boot.flash = 1;
    handleEvents();
    requestAnimationFrame(update);
}

function draw() {
    const fontSize = c.height * 0.036;

    background.draw(ctx);
    mouseDisplay.draw(ctx);

    ctx.fillStyle = THEME.text;
    ctx.textAlign = "left";
    ctx.font = fontSize + "px Arial";
    ctx.fillText("Clicked: " + clicked, 0, fontSize);

    aria.draw(ctx);

    for (const p of particles) p.draw(ctx);
    for (const t of floatingTexts) t.draw(ctx, fontSize);

    boot.drawFlash();
}

function update() {
    updateDeltatime();
    const dt = deltatime;

    draw();

    background.update(dt);
    aria.update(dt);
    for (const p of particles) p.update(dt);
    for (const t of floatingTexts) t.update(dt);

    floatingTexts = floatingTexts.filter(t => !t.dead);
    boot.flash = Math.max(0, boot.flash - dt * 1.6);

    requestAnimationFrame(update);
}

// ---------------------------------------------------------------- input
function handleEvents() {
    document.addEventListener("contextmenu", ev => ev.preventDefault());

    document.addEventListener("touchstart", ev => {
        ev.preventDefault();
        onPress(ev.touches[0]);
    }, { capture: true, passive: false });

    document.addEventListener("touchend", onRelease);

    document.addEventListener("mousedown", ev => {
        if (ev.buttons !== 1) return;
        onPress(ev);
    });

    document.addEventListener("mouseup", onRelease);
}

function onPress(point) {
    // client pixels -> canvas pixels cuz css letterboxes the cancvas
    const rect = c.getBoundingClientRect();
    const x = clamp((point.clientX - rect.left) / rect.width * c.width, 0, c.width);
    const y = clamp((point.clientY - rect.top) / rect.height * c.height, 0, c.height);

    floatingTexts.push(new FloatingText(x, y));

    for (let i = 0; i < PARTICLES_PER_CLICK; i++) {
        const size = clamp(Math.random() * (c.height * 0.053), c.height * 0.018, c.height * 0.053);
        particles[particleIndex++ % PARTICLE_POOL].spawn(x, y, size);
    }

    clicked++;
    aria.playAudio();
    aria.setState(1);
    mouseDisplay.setState(1);

    chargeTimeout = setTimeout(() => aria.start(), 500);
}

function onRelease() {
    clearTimeout(chargeTimeout);
    aria.setState(0);
    aria.stop();
    mouseDisplay.setState(0);
}
