/* "A documentary about you": draws the film on a canvas, plays it, and turns it into an MP4 in the visitor's own browser. */
window.Film = (() => {
  const W = 1080, H = 1920, TOP = 330, PH = 1000, SR = 44100;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const TINT = [["#8A5A34", "#23150D"], ["#31566B", "#0D1820"], ["#5B4A7C", "#171226"], ["#1C2E4F", "#070B16"], ["#7D2E2E", "#1A0808"], ["#3F5B3A", "#10180E"]];
  let grain;
  function makeGrain() { if (grain) return; grain = Array.from({ length: 6 }, (_, n) => { const c = document.createElement("canvas"); c.width = 270; c.height = 250; const x = c.getContext("2d"), d = x.createImageData(270, 250); let r = n * 7919 + 1; for (let k = 0; k < d.data.length; k += 4) { r = (r * 1103515245 + 12345) & 0x7fffffff; const v = (r >> 16) & 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255; } x.putImageData(d, 0, 0); return c; }); }
  // scenes: [kind, seconds, data]
  function scenes(d) {
    const s = [["card", 2.6, ["Based on a\ntrue story.", "Unfortunately."]], ["title", 2.8]], ph = d.imgs || [];
    d.moments.forEach((m, i) => s.push(["moment", 2.9, { m, i, img: ph[i] }]));
    if (d.quote) s.push(["talk", 3.6, {}]);
    s.push(["end", 5, { img: ph[d.moments.length] || ph[ph.length - 1] }], ["credits", 4.6]);
    let t = 0; return s.map((x) => { const o = { kind: x[0], a: t, d: x[1], x: x[2] }; t += x[1]; return o; });
  }
  const duration = (d) => scenes(d).reduce((n, s) => n + s.d, 0);
  function lines(c, text, w) { const out = []; for (const p of String(text).split("\n")) { let l = ""; for (let word of p.split(" ")) { while (c.measureText(word).width > w && word.length > 1) { let n = word.length - 1; while (n > 1 && c.measureText(word.slice(0, n)).width > w) n--; if (l) { out.push(l); l = ""; } out.push(word.slice(0, n)); word = word.slice(n); } const q = l ? l + " " + word : word; if (l && c.measureText(q).width > w) { out.push(l); l = word; } else l = q; } out.push(l); } return out; }
  function text(c, t, x, y, size, o = {}) { let s = size, L; const f = o.f || "Manrope,sans-serif"; do { c.font = `${o.w || 800} ${s}px ${f}`; L = lines(c, t, o.max || 960); s -= 3; } while (L.length > (o.n || 3) && s > 26); c.fillStyle = o.c || "#FFF3C9"; c.textAlign = o.al || "center"; const lh = (s + 3) * (o.lh || 1.22); L.forEach((l, i) => c.fillText(l, x, y + i * lh)); return L.length * lh; }
  const SERIF = { f: '"Playfair Display",Georgia,serif' }, MONO = { f: '"Courier Prime","Courier New",monospace', w: 700 };
  function picture(c, img, tint, z, warm) {
    c.save(); c.beginPath(); c.rect(0, TOP, W, PH); c.clip(); c.translate(W / 2, TOP + PH / 2); c.scale(z, z);
    if (img) { const k = Math.max(W / img.width, PH / img.height), w = img.width * k, h = img.height * k; c.drawImage(img, -w / 2, -h / 2 - (h - PH) * 0.0, w, h); c.globalCompositeOperation = "multiply"; c.fillStyle = warm ? "rgba(255,190,120,.42)" : "rgba(214,178,140,.45)"; c.fillRect(-W, -H, 2 * W, 2 * H); c.globalCompositeOperation = "source-over"; }
    else { const g = c.createLinearGradient(0, -PH / 2, 0, PH / 2); g.addColorStop(0, warm ? "#E98A4B" : tint[0]); g.addColorStop(1, warm ? "#4A2238" : tint[1]); c.fillStyle = g; c.fillRect(-W, -PH, 2 * W, 2 * PH); }
    c.restore();
  }
  function film(c, t) { c.save(); c.globalAlpha = 0.16; c.globalCompositeOperation = "overlay"; c.drawImage(grain[Math.floor(t * 15) % 6], 0, TOP, W, PH); c.restore(); const g = c.createRadialGradient(W / 2, TOP + PH / 2, 280, W / 2, TOP + PH / 2, 800); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.72)"); c.fillStyle = g; c.fillRect(0, TOP, W, PH); const b = c.createLinearGradient(0, TOP, 0, TOP + 190); b.addColorStop(0, "rgba(0,0,0,.72)"); b.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = b; c.fillRect(0, TOP, W, 190); }
  const rec = (c, t) => { c.globalAlpha = Math.floor(t * 1.6) % 2 ? 0.2 : 1; text(c, "● REC", 1010, 415, 38, { ...MONO, c: "#FF6B5E", al: "right" }); c.globalAlpha = 1; };
  const sub = (c, t, u) => { c.globalAlpha = clamp((u - 0.2) / 0.3); text(c, t, W / 2, 1425, 60); c.globalAlpha = 1; };
  function draw(c, t, d, o = {}) {
    makeGrain(); const S = scenes(d), s = S.find((x) => t < x.a + x.d) || S[S.length - 1], u = Math.max(0, t - s.a), z = 1.02 + (u / s.d) * 0.07;
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
    if (s.kind === "card") { text(c, s.x[0], W / 2, 860, 118, { ...SERIF, c: "#F4EBDD" }); c.globalAlpha = clamp((u - 1.1) / 0.35); text(c, s.x[1], W / 2, 1140, 48, { ...MONO, c: "#B9AB94" }); }
    if (s.kind === "title") { c.globalAlpha = clamp(u / 0.4); const h = text(c, d.to, W / 2, 890, 190, { ...SERIF, c: "#F4EBDD", n: 2, max: 940, lh: 1.02 }); c.globalAlpha = clamp((u - 0.5) / 0.35); text(c, "2026: A DOCUMENTARY", W / 2, 890 + h, 50, { ...MONO, c: "#B9AB94" }); }
    if (s.kind === "moment") { picture(c, s.x.img, TINT[s.x.i % 6], z); if (!s.x.img) text(c, s.x.m[0].toUpperCase(), W / 2, 860, 150, { ...SERIF, c: "rgba(255,243,220,.92)", n: 1 }); film(c, t); if (s.x.img) text(c, s.x.m[0].toUpperCase(), 70, 415, 46, { ...MONO, c: "#F6D88A", al: "left" }); rec(c, t); sub(c, s.x.m[1], u); }
    if (s.kind === "talk") { picture(c, null, TINT[0], z); c.save(); c.translate(W / 2, TOP + PH / 2); c.scale(z, z); c.fillStyle = "#B4573C"; c.beginPath(); c.ellipse(0, 480, 320, 450, 0, Math.PI, 0); c.fill(); c.fillStyle = "#C98A62"; c.beginPath(); c.arc(0, -140, 150, 0, 7); c.fill(); c.fillStyle = "#241813"; c.beginPath(); c.arc(0, -165, 156, Math.PI, 0); c.quadraticCurveTo(60, -240, -156, -165); c.fill(); c.beginPath(); c.arc(-55, -125, 13, 0, 7); c.arc(55, -125, 13, 0, 7); c.fill(); c.strokeStyle = "#5A2A1C"; c.lineWidth = 10; c.lineCap = "round"; c.beginPath(); c.moveTo(-50, -65); c.quadraticCurveTo(0, -48, 50, -65); c.stroke(); c.restore(); film(c, t); text(c, "INTERVIEW", 70, 415, 46, { ...MONO, c: "#F6D88A", al: "left" }); rec(c, t); c.fillStyle = "rgba(11,7,5,.88)"; c.fillRect(60, 1150, 600, 130); text(c, d.who || "Best friend", 92, 1208, 50, { ...SERIF, c: "#F6D88A", al: "left", n: 1, max: 540 }); text(c, "knew the truth all along", 92, 1256, 34, { c: "#F4EBDD", al: "left", w: 600, n: 1, max: 540 }); sub(c, "“" + d.quote + "”", u); }
    if (s.kind === "end") { picture(c, s.x.img, TINT[4], z, true); if (!s.x.img) { c.save(); c.beginPath(); c.rect(0, TOP, W, PH); c.clip(); c.fillStyle = "#FFD98A"; c.beginPath(); c.arc(540, 940, 190, 0, 7); c.fill(); c.fillStyle = "#2C1424"; c.beginPath(); c.moveTo(0, 1090); c.quadraticCurveTo(280, 970, 560, 1080); c.quadraticCurveTo(820, 1180, 1080, 1080); c.lineTo(1080, 1400); c.lineTo(0, 1400); c.fill(); c.fillStyle = "#12070E"; c.beginPath(); c.arc(540, 950, 40, 0, 7); c.fill(); c.beginPath(); c.ellipse(540, 1130, 50, 135, 0, Math.PI, 0); c.fill(); c.restore(); } film(c, t); rec(c, t); u < 2.1 ? sub(c, "Nothing went to plan…", u) : sub(c, d.end, u - 2.1); }
    if (s.kind === "credits") { c.save(); c.translate(0, 120 - u * 52); const R = [["STARRING", d.to], ["DIRECTED BY", d.from || "Someone who loves you"], ["INTERVIEWS", d.quote ? d.who || "Best friend" : "Nobody. They ran."], ["CATERING", "Stress and chai"]]; R.forEach(([a, b], i) => { text(c, a, W / 2, 560 + i * 215, 38, { ...MONO, c: "#B9AB94" }); text(c, b, W / 2, 635 + i * 215, 68, { ...SERIF, c: "#F4EBDD", n: 1 }); }); text(c, "No planners were used\nin the making of this film.", W / 2, 1480, 40, { ...MONO, c: "#B9AB94" }); c.restore(); }
    c.globalAlpha = 1; text(c, "Made by @thedp.webstudio", W / 2, 260, 34, { ...MONO, c: "#8E826F" });
    if (o.preview) { c.save(); c.translate(W / 2, H / 2); c.rotate(-0.45); c.globalAlpha = 0.34; text(c, "PREVIEW", 0, 60, 210, { c: "#fff" }); c.restore(); c.globalAlpha = 1; }
    const left = duration(d) - t; if (left < 0.5) { c.fillStyle = `rgba(0,0,0,${clamp(1 - left / 0.5)})`; c.fillRect(0, 0, W, H); }
  }
  const fonts = () => Promise.all(['800 80px "Playfair Display"', '700 40px "Courier Prime"', "800 60px Manrope", "600 34px Manrope"].map((f) => document.fonts.load(f).catch(() => {})));
  const load = (src) => Promise.all(src.map((s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = s; }))).then((a) => a.filter(Boolean));
  // the original piano, made from scratch to fit the film's length
  async function music(sec) {
    const x = new OfflineAudioContext(1, Math.ceil(sec * SR), SR), out = x.createGain(); out.connect(x.destination); out.gain.setValueAtTime(0.75, Math.max(0, sec - 1.6)); out.gain.linearRampToValueAtTime(0, sec);
    const wave = x.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.4, 0.15, 0.06]), { disableNormalization: true });
    const note = (t, m, g, d = 3.2) => { if (t >= sec) return; const o = x.createOscillator(), v = x.createGain(); o.setPeriodicWave(wave); o.frequency.value = 440 * 2 ** ((m - 69) / 12); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(v).connect(out); o.start(t); o.stop(t + d); };
    const CH = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]]; note(0.1, 33, 0.22, 2.4);
    for (let t = 2.6, n = 0; t < sec - 1.5; t += 2.6, n++) { const c = CH[n % 4], w = t > sec - 11 ? 1.25 : 1; note(t, c[0], 0.2 * w, 3.6); [c[1], c[2], c[3], c[2]].forEach((m, j) => note(t + 0.35 + j * 0.55, m, 0.12 * w)); if (w > 1) note(t + 0.9, c[3] + 12, 0.1); }
    return x.startRendering();
  }
  async function viaCodecs(d, cv, on) {
    const V = window.VideoEncoder, A = window.AudioEncoder, sec = duration(d), N = Math.round(sec * 30); if (!V || !A || !window.Mp4Muxer) return null;
    let cfg; for (const [codec, w, h, b] of [["avc1.640028", 1080, 1920, 6e6], ["avc1.4D0028", 1080, 1920, 6e6], ["avc1.42E01F", 720, 1280, 3.5e6]]) { const k = { codec, width: w, height: h, bitrate: b, framerate: 30 }; try { if ((await V.isConfigSupported(k)).supported) { cfg = k; break; } } catch (e) {} } if (!cfg) return null;
    const ac = { codec: "mp4a.40.2", sampleRate: SR, numberOfChannels: 1, bitrate: 128000 }; try { if (!(await A.isConfigSupported(ac)).supported) return null; } catch (e) { return null; }
    let err; const mux = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: cfg.width, height: cfg.height }, audio: { codec: "aac", sampleRate: SR, numberOfChannels: 1 }, fastStart: "in-memory" });
    const v = new V({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => (err = e) }), a = new A({ output: (c, m) => mux.addAudioChunk(c, m), error: (e) => (err = e) }); v.configure(cfg); a.configure(ac);
    const pcm = (await music(sec)).getChannelData(0); for (let i = 0; i < pcm.length; i += 4096) { const p = pcm.slice(i, i + 4096), ad = new AudioData({ format: "f32", sampleRate: SR, numberOfFrames: p.length, numberOfChannels: 1, timestamp: Math.round((i * 1e6) / SR), data: p }); a.encode(ad); ad.close(); }
    cv.width = cfg.width; cv.height = cfg.height; const x = cv.getContext("2d"); x.setTransform(cfg.width / W, 0, 0, cfg.height / H, 0, 0);
    for (let i = 0; i < N; i++) { if (err) throw err; draw(x, i / 30, d); const f = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / 30), duration: 33333 }); v.encode(f, { keyFrame: i % 60 === 0 }); f.close(); while (v.encodeQueueSize > 6 && !err) await new Promise((r) => setTimeout(r, 4)); if (i % 5 === 0) { on(i / N); await new Promise((r) => setTimeout(r)); } }
    await v.flush(); await a.flush(); if (err) throw err; mux.finalize(); return new Blob([mux.target.buffer], { type: "video/mp4" });
  }
  // older phones: record it while it plays, in real time (only where the result is a real MP4)
  async function viaRecorder(d, cv, on, ctx) {
    const type = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4"].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)); if (!type || !cv.captureStream) return null;
    cv.width = 720; cv.height = 1280; const x = cv.getContext("2d"); x.setTransform(720 / W, 0, 0, 1280 / H, 0, 0); draw(x, 0, d); const sec = duration(d), dest = ctx.createMediaStreamDestination(), s = ctx.createBufferSource(); s.buffer = await music(sec); s.connect(dest);
    const r = new MediaRecorder(new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 4e6 }), parts = []; r.ondataavailable = (e) => e.data.size && parts.push(e.data); const end = new Promise((ok, no) => { r.onstop = ok; r.onerror = no; }); await ctx.resume(); r.start(500); s.start(); const t0 = performance.now();
    await new Promise((ok, no) => { (function f() { if (document.hidden) { s.stop(); r.stop(); return no(new Error("hidden")); } const t = (performance.now() - t0) / 1000; if (t >= sec) return ok(); draw(x, t, d); on(t / sec); requestAnimationFrame(f); })(); }); r.stop(); await end; return new Blob(parts, { type: "video/mp4" });
  }
  // can this browser make the video? (asked before anyone pays)
  async function canExport() {
    try { if (window.VideoEncoder && window.AudioEncoder && (await AudioEncoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: SR, numberOfChannels: 1, bitrate: 128000 })).supported) for (const [codec, width, height] of [["avc1.640028", 1080, 1920], ["avc1.42E01F", 720, 1280]]) if ((await VideoEncoder.isConfigSupported({ codec, width, height, bitrate: 35e5, framerate: 30 })).supported) return true; } catch (e) {}
    return !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && MediaRecorder.isTypeSupported("video/mp4"));
  }
  async function exportMP4(d, on = () => {}, ctx) { await fonts(); const cv = document.createElement("canvas"); let b = null; try { b = await viaCodecs(d, cv, on); } catch (e) { console.warn("fast export failed", e); } if (!b && ctx) b = await viaRecorder(d, document.createElement("canvas"), on, ctx); if (!b) throw new Error("unsupported"); on(1); return b; }
  return { W, H, draw, duration, load, fonts, music, exportMP4, canExport };
})();
