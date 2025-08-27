
const audioEl = document.getElementById('audio');
const playBtn = document.getElementById('playBtn');
const sourceSel = document.getElementById('source');
const modeSel = document.getElementById('mode');
const themeSel = document.getElementById('theme');
const sensitivityEl = document.getElementById('sensitivity');
const smoothingEl = document.getElementById('smoothing');
const barCountEl = document.getElementById('barCount');
const barsWrap = document.getElementById('bars');
const dotsWrap = document.getElementById('dots');
const waveCanvas = document.getElementById('wave');
const metaEl = document.getElementById('meta');
const stage = document.getElementById('stage');
const dropzone = document.getElementById('dropzone');


let ctx, analyser, dataArray, timeArray, rafId;
let fileSourceNode, micSourceNode, gainNode;
let micSteam = null;

function sizeCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    waveCanvas.width = waveCanvas.clientWidth * dpr;
    waveCanvas.height = waveCanvas.clientHeight * dpr;

};

sizeCanvas();

window.addEventListener('resize', sizeCanvas);

function setTheme(theme) {
    const root = document.documentElement;
    const themes = {
        violet: { h: 260, bg: '#0b0f19' },
        ocean: { h: 200, bg: '#07161b' },
        sunset: { h: 15, bg: '#170d0a' },
        neon: { h: 130, bg: '#06140f' },
    };

    const t = themes[theme] || themes.violet;
    root.style.setProperty('--hue', t.h);
    root.style.setProperty('--bg', t.bg);
};

themeSel.addEventListener('change', e => setTheme(e.target.value));
setTheme(themeSel.value);

function updateBarCount(n) {
    document.documentElement.style.setProperty('--bars', n);
    barsWrap.innerHTML = '';
    for (let i = 0; i < n; i++) {
        const div = document.createElement('div');
        div.className = 'bar';
        const cap = document.createElement('div');
        cap.className = 'cap';
        div.appendChild(cap);
        barsWrap.appendChild(div);
    };

    // reset dots to circle 
    dotsWrap.innerHTML = '';
    const radius = Math.min(stage.clientWidth, stage.clientHeight) * 0.42;
    for (let i = 0; i < n; i++) {
        const dot = document.createElement('div');
        dot.className = 'dot';
        const ang = (i / n) * Math.PI * 2;
        dot.style.left = `calc(50% + ${Math.cos(ang) * radius}px)`;
        dot.style.top = `calc(50% + ${Math.sin(ang) * radius}px)`;
        dotsWrap.appendChild(dot);

    }
};

updateBarCount(parseInt(barCountEl.value, 10));
barCountEl.addEventListener('input', e => updateBarCount(parseInt(e.target.value, 10)));


// Drag & drop file 
['dragenter', 'dragover'].forEach(ev => {
    dropzone.addEventListener(ev, e => {
        e.preventDefault();
        dropzone.classList.add('drag');
    })
});

['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, e => {
    e.preventDefault();
    dropzone.classList.remove('drag')
}));

dropzone.addEventListener('drop', e => {
    const file = e.dataTransfer.files?.[0];
    if (file) loadFile(file);
});

document.getElementById('file').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
});



async function ensureContext() {
    if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = parseInt(smoothingEl.value);
        dataArray = new Uint8Array(analyser.frequencyBinCount);
        timeArray = new Uint8Array(analyser.fftSize);
    };

    if (!gainNode) {
        gainNode = ctx.createGain();
        gainNode.gain.value = parseFloat(sensitivityEl.value);
    }

};

function connectChain(sourceNode) {
    try {
        if (fileSourceNode) fileSourceNode.disconnect();



    } catch (error) {

    }

    try {
        if (micSourceNode) micSourceNode.disconnect();
    } catch (error) {

    }


    sourceNode.connect(gainNode);
    gainNode.connect(analyser);
    analyser.connect(ctx.destination);
};

function loadFile(file) {
    const url = URL.createObjectURL(file);
    audioEl.src = url;
    audioEl.load();
    metaEl.innerHTML = `
    <strong>
    Loaded:
    </strong> ${file.name} <span style="opacity:.8;">${(file.size / 1024 / 1024).toFixed()} MB</span>`;

    playBtn.disabled = false;
};


sourceSel.addEventListener('change', async () => {
    const src = sourceSel.value;
    if (src === 'file') {
        dropzone.style.opacity = 1;
        dropzone.style.pointerEvents = 'auto';
        playBtn.textContent = 'Play';

        if (micSteam) {
            micSteam.getTracks().forEach(t => t.stop());
            micSteam = null
        }

        if (ctx && ctx.state === 'suspended') await ctx.resume();

    } else {
        // mic 
        dropzone.style.opacity = .5;
        dropzone.style.pointerEvents = 'none';
        metaEl.textContent = 'Microphone selected. Click Play to start live input.';
        playBtn.disabled = false;
        if (!ctx) {
            await ensureContext();
        }
    }
});


playBtn.addEventListener('click', async () => {
    const src = sourceSel.value;
    await ensureContext();
    analyser.smoothingTimeConstant = parseFloat(smoothingEl.value);
    gainNode.gain.value = parseFloat(sensitivityEl.value);

    if (src === 'file') {

        if (!fileSourceNode) {
            fileSourceNode = ctx.createMediaElementSource(audioEl);
        };
        connectChain(fileSourceNode);
        if (ctx.state === 'suspended') await ctx.resume();
        if (audioEl.paused) { 
            audioEl.play(); 
            playBtn.textContent = 'Pause'; 
            start(); 
        } else {
            audioEl.pause();
            playBtn.textContent = 'Play'
        }

    } else {
        // mic 
        if (!micSteam) {
            try {
                micSteam = await navigator.mediaDevices.getUserMedia({ audio: true })
            } catch (error) {
                alert('Microphone access denied.');
                return;
            }
            micSourceNode = ctx.createMediaStreamSource(micSteam);
            connectChain(micSourceNode);
        }
        if (ctx.state === 'suspended') {
            await ctx.resume();
            playBtn.textContent = 'Live Pause';
            start();
        } else {
            await ctx.suspend();
            playBtn.textContent = 'Live';
            cancelAnimationFrame(rafId);
        }
    }
});

// keyboard toggle 
window.addEventListener('keydown', async (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        playBtn.click();
    }
});

// React to sliders 
sensitivityEl.addEventListener('input', () => {
    if (gainNode) {
        gainNode.gain.value = parseFloat(sensitivityEl.value);
    }
});
smoothingEl.addEventListener('input', () => {
    if (analyser) {
        analyser.smoothingTimeConstant = parseFloat(smoothingEl.value);
    }
});

// Mode switching visibility 
modeSel.addEventListener('change', () => {
    barsWrap.style.display = (modeSel.value === 'bars') ? 'grid' : 'none';
    dotsWrap.style.display = (modeSel.value === 'dots') ? 'grid' : 'none';
    waveCanvas.style.display = (modeSel.value === 'wave') ? 'block' : 'none';
});

modeSel.dispatchEvent(new Event('change'));

function start() {
    cancelAnimationFrame(rafId);
    loop();
};

function loop() {
    rafId = requestAnimationFrame(loop);
    if (!analyser) {
        return;
    };

    analyser.getByteFrequencyData(dataArray);
    const n = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--bars'));

    const step = Math.max(1, Math.floor(dataArray.length / n));

    const bars = barsWrap.children;
    const dots = dotsWrap.children;
    let avg = 0;
    for (let i = 0; i < n; i++) {
        const v = dataArray[i * step];
        avg += v;
        const h = Math.max(8, (v / 255) * (stage.clientHeight * 0.9));
        if (bars[i]) {
            const bar = bars[i];
            const cap = bar.firstChild;
            const prev = parseFloat(bar.style.height || '10');
            bar.style.height = h + 'px';
            const capY = Math.max(h, (parseFloat(cap.style.bottom || '0')) * 0.92 + 0.08 * h);
            cap.style.bottom = capY + 'px';
        }
        if (dots[i]) {
            dots[i].style.transform = `scale(${0.6 + (v / 255) * 1.2})`;
        }
    };

    avg /= n;
    const baseHue = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hue'));
    const hue = (baseHue + avg * 0.05) % 360;
    document.documentElement.style.setProperty('--hue', hue);
    // wave from 
    const c = waveCanvas.getContext('2d');
    analyser.getByteTimeDomainData(timeArray);
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const W = waveCanvas.width;
    const H = waveCanvas.height;
    c.clearRect(0, 0, W, H);
    c.lineWidth = 2 * dpr;
    const grad = c.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, `hsl(${hue} 90% 60%)`);
    grad.addColorStop(1, `hsl(${(hue + 50) % 360} 90% 55%)`);
    c.strokeStyle = grad;
    c.beginPath();
    const slice = W / timeArray.length;
    for (let i = 0; i < timeArray.length; i++) {
        const v = timeArray[i] / 128.0;
        const y = v * H / 2;
        const x = i * slice;
        if (i === 0) {
            c.moveTo(x, y);
        } else {
            c.lineTo(x, y);
        }
    };
    c.stroke();
};

audioEl.addEventListener('ended', () => {
    playBtn.textContent = 'Play'
});

