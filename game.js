/* ============================================
   FLAPPY BIRD — MODERN EDITION
   Game Engine
   ============================================ */

(() => {
    "use strict";

    // ---- Canvas Setup ----
    const canvas  = document.getElementById("gameCanvas");
    const ctx     = canvas.getContext("2d");

    const GAME_W = 420;
    const GAME_H = 680;

    function resizeCanvas() {
        const wrapRect = canvas.parentElement.getBoundingClientRect();
        const scale = Math.min(wrapRect.width / GAME_W, wrapRect.height / GAME_H, 1.3);
        canvas.width  = GAME_W;
        canvas.height = GAME_H;
        canvas.style.width  = `${GAME_W * scale}px`;
        canvas.style.height = `${GAME_H * scale}px`;
    }
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    // ---- State ----
    let state = "MENU"; // MENU | PLAYING | DEAD
    let score     = 0;
    let bestScore = parseInt(localStorage.getItem("flappy_best") || "0", 10);
    let frameCount = 0;

    // ---- Bird ----
    const bird = {
        x: 100,
        y: GAME_H / 2,
        w: 38,
        h: 30,
        vy: 0,
        gravity: 0.48,
        flapPower: -7.5,
        rotation: 0,
        flapFrame: 0,
    };

    // ---- Pipes ----
    const PIPE_W = 62;
    const PIPE_GAP = 155;
    const PIPE_SPEED = 2.6;
    const PIPE_INTERVAL = 95; // frames between pipe spawns
    let pipes = [];

    // ---- Particles ----
    let particles = [];
    let starParticles = [];

    // ---- Ground ----
    const GROUND_H = 80;
    let groundX = 0;

    // ---- Colors / Theme ----
    const SKY_GRADIENT_STOPS = [
        [0,    "#1a1a2e"],
        [0.45, "#16213e"],
        [0.75, "#0f3460"],
        [1,    "#533483"],
    ];

    const PIPE_GRADIENT = ["#2ecc71", "#27ae60"];
    const PIPE_RIM_COLOR = "#25a25a";

    // ---- DOM Elements ----
    const startScreen   = document.getElementById("start-screen");
    const gameoverScreen = document.getElementById("gameover-screen");
    const scoreDisplay  = document.getElementById("score-display");
    const finalScoreEl  = document.getElementById("final-score");
    const bestScoreEl   = document.getElementById("best-score");
    const newBestEl     = document.getElementById("new-best");
    const startBtn      = document.getElementById("start-btn");
    const restartBtn    = document.getElementById("restart-btn");

    // ---- Drawing Helpers ----

    function drawSkyGradient() {
        const grad = ctx.createLinearGradient(0, 0, 0, GAME_H);
        SKY_GRADIENT_STOPS.forEach(([stop, color]) => grad.addColorStop(stop, color));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, GAME_W, GAME_H);
    }

    // Parallax stars
    const BG_STARS = Array.from({ length: 60 }, () => ({
        x: Math.random() * GAME_W,
        y: Math.random() * (GAME_H - GROUND_H),
        r: Math.random() * 1.6 + 0.4,
        twinkle: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.3 + 0.1,
    }));

    function drawStars() {
        BG_STARS.forEach(s => {
            const alpha = 0.3 + 0.4 * Math.sin(s.twinkle + frameCount * 0.02);
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.fill();
        });
    }

    // Distant city silhouette
    function drawCitySilhouette() {
        ctx.fillStyle = "rgba(10, 10, 30, 0.5)";
        const baseY = GAME_H - GROUND_H;
        const buildings = [
            { x: 20, w: 35, h: 80 },
            { x: 60, w: 25, h: 55 },
            { x: 95, w: 40, h: 100 },
            { x: 145, w: 30, h: 65 },
            { x: 185, w: 50, h: 120 },
            { x: 240, w: 28, h: 50 },
            { x: 275, w: 45, h: 90 },
            { x: 330, w: 35, h: 70 },
            { x: 370, w: 40, h: 110 },
        ];
        buildings.forEach(b => {
            ctx.fillRect(b.x, baseY - b.h, b.w, b.h);
            // Tiny windows
            ctx.fillStyle = "rgba(247, 183, 49, 0.15)";
            for (let wy = baseY - b.h + 10; wy < baseY - 10; wy += 14) {
                for (let wx = b.x + 6; wx < b.x + b.w - 6; wx += 10) {
                    if (Math.random() > 0.4) ctx.fillRect(wx, wy, 4, 6);
                }
            }
            ctx.fillStyle = "rgba(10, 10, 30, 0.5)";
        });
    }

    function drawGround() {
        // Grass strip
        const gy = GAME_H - GROUND_H;
        const grassGrad = ctx.createLinearGradient(0, gy, 0, gy + 10);
        grassGrad.addColorStop(0, "#2ecc71");
        grassGrad.addColorStop(1, "#27ae60");
        ctx.fillStyle = grassGrad;
        ctx.fillRect(0, gy, GAME_W, 10);

        // Dirt
        ctx.fillStyle = "#8B6914";
        ctx.fillRect(0, gy + 10, GAME_W, GROUND_H - 10);

        // Dirt pattern lines
        ctx.strokeStyle = "rgba(0,0,0,0.1)";
        ctx.lineWidth = 1;
        for (let i = 0; i < GAME_W + 40; i += 40) {
            const px = ((i - groundX) % (GAME_W + 40) + (GAME_W + 40)) % (GAME_W + 40) - 20;
            ctx.beginPath();
            ctx.moveTo(px, gy + 14);
            ctx.lineTo(px + 20, gy + GROUND_H);
            ctx.stroke();
        }
    }

    // ---- Bird Drawing ----

    function drawBird() {
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.rotate(bird.rotation);

        // Body shadow
        ctx.fillStyle = "rgba(0,0,0,0.15)";
        ctx.beginPath();
        ctx.ellipse(2, 2, bird.w / 2, bird.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Body
        const bodyGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, bird.w / 2);
        bodyGrad.addColorStop(0, "#ffe066");
        bodyGrad.addColorStop(0.6, "#f7b731");
        bodyGrad.addColorStop(1, "#e67e22");
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, bird.w / 2, bird.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wing
        const wingFlap = Math.sin(bird.flapFrame * 0.6) * 6;
        ctx.fillStyle = "#e67e22";
        ctx.beginPath();
        ctx.ellipse(-4, 4 + wingFlap, 10, 6, -0.3, 0, Math.PI * 2);
        ctx.fill();

        // Eye (white)
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(10, -5, 7, 0, Math.PI * 2);
        ctx.fill();

        // Pupil
        ctx.fillStyle = "#1a1a2e";
        ctx.beginPath();
        ctx.arc(12, -5, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Eye shine
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.beginPath();
        ctx.arc(13.5, -7, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Beak
        ctx.fillStyle = "#fc5c65";
        ctx.beginPath();
        ctx.moveTo(16, -1);
        ctx.lineTo(24, 2);
        ctx.lineTo(16, 5);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    // ---- Pipe Drawing ----

    function drawPipe(p) {
        const topPipeBottom = p.topH;
        const botPipeTop    = p.topH + PIPE_GAP;

        // Pipe body gradient
        const grad = ctx.createLinearGradient(p.x, 0, p.x + PIPE_W, 0);
        grad.addColorStop(0, "#2ecc71");
        grad.addColorStop(0.3, "#58d68d");
        grad.addColorStop(0.7, "#2ecc71");
        grad.addColorStop(1, "#1e8449");

        // Top pipe
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, 0, PIPE_W, topPipeBottom);

        // Top pipe rim
        ctx.fillStyle = PIPE_RIM_COLOR;
        const rimH = 26;
        const rimOverhang = 6;
        roundRect(ctx, p.x - rimOverhang, topPipeBottom - rimH, PIPE_W + rimOverhang * 2, rimH, 6);
        ctx.fill();

        // Rim highlight
        ctx.fillStyle = "#58d68d";
        ctx.fillRect(p.x - rimOverhang + 3, topPipeBottom - rimH + 3, PIPE_W + rimOverhang * 2 - 6, 5);

        // Bottom pipe
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, botPipeTop, PIPE_W, GAME_H - botPipeTop - GROUND_H);

        // Bottom pipe rim
        ctx.fillStyle = PIPE_RIM_COLOR;
        roundRect(ctx, p.x - rimOverhang, botPipeTop, PIPE_W + rimOverhang * 2, rimH, 6);
        ctx.fill();

        ctx.fillStyle = "#58d68d";
        ctx.fillRect(p.x - rimOverhang + 3, botPipeTop + rimH - 8, PIPE_W + rimOverhang * 2 - 6, 5);

        // Pipe shine
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(p.x + 6, 0, 8, topPipeBottom - rimH);
        ctx.fillRect(p.x + 6, botPipeTop + rimH, 8, GAME_H - botPipeTop - rimH - GROUND_H);
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    // ---- Particles ----

    function spawnFlapParticles() {
        for (let i = 0; i < 5; i++) {
            particles.push({
                x: bird.x - 8,
                y: bird.y + 8,
                vx: -Math.random() * 2 - 0.5,
                vy: Math.random() * 2 + 0.5,
                life: 1,
                decay: Math.random() * 0.03 + 0.02,
                r: Math.random() * 3 + 1.5,
                color: `hsla(44, 100%, ${60 + Math.random() * 20}%, `,
            });
        }
    }

    function spawnScoreParticles(px, py) {
        for (let i = 0; i < 12; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 3 + 1;
            starParticles.push({
                x: px,
                y: py,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: Math.random() * 0.02 + 0.015,
                r: Math.random() * 3 + 2,
                color: `hsla(44, 100%, 70%, `,
            });
        }
    }

    function spawnDeathParticles() {
        for (let i = 0; i < 25; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 5 + 2;
            particles.push({
                x: bird.x,
                y: bird.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: Math.random() * 0.015 + 0.01,
                r: Math.random() * 4 + 2,
                color: `hsla(0, 80%, ${50 + Math.random() * 20}%, `,
            });
        }
    }

    function updateAndDrawParticles(arr) {
        for (let i = arr.length - 1; i >= 0; i--) {
            const p = arr[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= p.decay;
            if (p.life <= 0) {
                arr.splice(i, 1);
                continue;
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
            ctx.fillStyle = p.color + p.life + ")";
            ctx.fill();
        }
    }

    // ---- Collision Detection ----

    function checkCollision() {
        const bx = bird.x - bird.w / 2 + 6;
        const by = bird.y - bird.h / 2 + 4;
        const bw = bird.w - 12;
        const bh = bird.h - 8;

        // Ground / Ceiling
        if (by + bh >= GAME_H - GROUND_H || by <= 0) return true;

        for (const p of pipes) {
            // Top pipe
            if (bx + bw > p.x && bx < p.x + PIPE_W && by < p.topH) return true;
            // Bottom pipe
            if (bx + bw > p.x && bx < p.x + PIPE_W && by + bh > p.topH + PIPE_GAP) return true;
        }

        return false;
    }

    // ---- Score ----

    function checkScore() {
        for (const p of pipes) {
            if (!p.scored && p.x + PIPE_W < bird.x) {
                p.scored = true;
                score++;
                scoreDisplay.textContent = score;
                spawnScoreParticles(bird.x, bird.y - 30);
            }
        }
    }

    // ---- Game Actions ----

    function flap() {
        if (state !== "PLAYING") return;
        bird.vy = bird.flapPower;
        bird.flapFrame = 0;
        spawnFlapParticles();
    }

    function startGame() {
        state = "PLAYING";
        score = 0;
        frameCount = 0;
        pipes = [];
        particles = [];
        starParticles = [];
        bird.y  = GAME_H / 2;
        bird.vy = 0;
        bird.rotation = 0;
        bird.flapFrame = 0;

        startScreen.classList.add("hidden");
        gameoverScreen.classList.add("hidden");
        scoreDisplay.textContent = "0";
        scoreDisplay.classList.add("visible");
    }

    function die() {
        state = "DEAD";
        spawnDeathParticles();
        scoreDisplay.classList.remove("visible");

        let isNewBest = false;
        if (score > bestScore) {
            bestScore = score;
            localStorage.setItem("flappy_best", bestScore);
            isNewBest = true;
        }

        // Slight delay before showing game over
        setTimeout(() => {
            finalScoreEl.textContent = score;
            bestScoreEl.textContent  = bestScore;
            newBestEl.classList.toggle("hidden", !isNewBest);
            gameoverScreen.classList.remove("hidden");
        }, 600);
    }

    // ---- Main Loop ----

    function update() {
        if (state !== "PLAYING") return;

        frameCount++;

        // Bird physics
        bird.vy += bird.gravity;
        bird.y  += bird.vy;
        bird.flapFrame++;

        // Bird rotation (visual only)
        const targetRot = Math.min(bird.vy * 0.07, Math.PI / 3);
        bird.rotation += (targetRot - bird.rotation) * 0.12;

        // Ground scroll
        groundX = (groundX + PIPE_SPEED) % 40;

        // Spawn pipes
        if (frameCount % PIPE_INTERVAL === 0) {
            const minTop = 70;
            const maxTop = GAME_H - GROUND_H - PIPE_GAP - 70;
            const topH = Math.random() * (maxTop - minTop) + minTop;
            pipes.push({ x: GAME_W + 10, topH, scored: false });
        }

        // Move pipes
        for (const p of pipes) {
            p.x -= PIPE_SPEED;
        }

        // Remove offscreen pipes
        pipes = pipes.filter(p => p.x + PIPE_W > -10);

        // Collision
        if (checkCollision()) {
            die();
            return;
        }

        // Score
        checkScore();
    }

    function draw() {
        ctx.clearRect(0, 0, GAME_W, GAME_H);

        drawSkyGradient();
        drawStars();
        drawCitySilhouette();

        // Draw pipes
        pipes.forEach(drawPipe);

        // Draw particles
        updateAndDrawParticles(particles);
        updateAndDrawParticles(starParticles);

        // Draw bird
        drawBird();

        // Draw ground (on top)
        drawGround();
    }

    // Menu idle animation
    function menuIdleUpdate() {
        frameCount++;
        bird.y = GAME_H / 2 + Math.sin(frameCount * 0.04) * 12;
        bird.rotation = Math.sin(frameCount * 0.04) * 0.1;
        groundX = (groundX + 1) % 40;
    }

    function loop() {
        if (state === "MENU") {
            menuIdleUpdate();
        }
        update();
        draw();
        requestAnimationFrame(loop);
    }

    // ---- Input ----

    function handleInput(e) {
        if (state === "PLAYING") {
            e.preventDefault();
            flap();
        }
    }

    document.addEventListener("keydown", (e) => {
        if (e.code === "Space" || e.code === "ArrowUp") handleInput(e);
    });

    canvas.addEventListener("mousedown",  handleInput);
    canvas.addEventListener("touchstart", (e) => {
        e.preventDefault();
        handleInput(e);
    }, { passive: false });

    startBtn.addEventListener("click",   startGame);
    restartBtn.addEventListener("click", startGame);

    // Keyboard shortcut on overlays
    document.addEventListener("keydown", (e) => {
        if (e.code === "Space" || e.code === "Enter") {
            if (state === "MENU") startGame();
            // Don't auto-restart on space for game-over to prevent accidental restarts
        }
    });

    // ---- Boot ----
    loop();
})();
