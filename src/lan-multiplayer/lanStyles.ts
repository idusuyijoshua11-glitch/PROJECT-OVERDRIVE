/* Styles for the LAN menu, LAN room and race screen. */

export const pwStyles = `
  @import url("https://fonts.googleapis.com/css2?family=Orbitron:wght@600;800;900&family=Rajdhani:wght@500;600;700&display=swap");

  .pw {
    --red: #ff2a2a;
    --red-hot: #ff4d3d;
    --red-deep: #b00e0e;
    --red-glow: rgba(255, 42, 42, 0.45);
    --bg: #050505;
    --panel: rgba(16, 12, 12, 0.88);
    --line: rgba(255, 60, 60, 0.18);
    --line-hi: rgba(255, 60, 60, 0.55);
    --text: #f3f3f3;
    --muted: #8b8585;
    --dim: #545050;
    --green: #39ff9a;
    --amber: #ffb02e;
    --display: "Orbitron", "Segoe UI", Arial, sans-serif;
    --body: "Rajdhani", "Segoe UI", Arial, sans-serif;
    --cut: 14px;
    position: relative;
    min-height: 100vh;
    width: 100%;
    overflow-x: hidden;
    padding: 26px 32px 48px;
    color: var(--text);
    font-family: var(--body);
    font-size: 16px;
    background:
      radial-gradient(ellipse 70% 45% at 50% -8%, rgba(255, 30, 30, 0.28), transparent 70%),
      radial-gradient(ellipse 40% 30% at 100% 100%, rgba(255, 30, 30, 0.10), transparent 70%),
      repeating-linear-gradient(45deg, #0a0a0a 0 3px, #070707 3px 6px),
      var(--bg);
  }

  .pw *, .pw *::before, .pw *::after {
    box-sizing: border-box;
  }

  .pw-scan {
    pointer-events: none;
    position: fixed;
    inset: 0;
    z-index: 0;
    background: repeating-linear-gradient(0deg, rgba(255,255,255,0.018) 0 1px, transparent 1px 3px);
  }

  .pw-edge {
    pointer-events: none;
    position: fixed;
    top: 0;
    bottom: 0;
    width: 3px;
    z-index: 0;
    background: linear-gradient(180deg, transparent, var(--red) 30%, var(--red) 70%, transparent);
    box-shadow: 0 0 18px var(--red-glow);
    opacity: 0.55;
    animation: pw-breathe 4s ease-in-out infinite;
  }

  .pw-edge--l { left: 0; }
  .pw-edge--r { right: 0; animation-delay: 2s; }

  .pw > *:not(.pw-scan):not(.pw-edge) {
    position: relative;
    z-index: 1;
  }

  .pw-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    max-width: 1180px;
    margin: 0 auto 34px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }

  .pw-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
  }

  .pw-brand strong {
    display: block;
    font-family: var(--display);
    font-weight: 900;
    letter-spacing: 3px;
    font-size: 15px;
  }

  .pw-brand small {
    display: block;
    color: var(--muted);
    letter-spacing: 3px;
    font-size: 11px;
    font-weight: 600;
  }

  .pw-brand-mark {
    width: 30px;
    height: 30px;
    background: var(--red);
    clip-path: polygon(30% 0, 100% 0, 70% 100%, 0 100%);
    box-shadow: 0 0 20px var(--red-glow);
  }

  .pw-chip {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 8px 16px;
    font-family: var(--display);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 2px;
    color: var(--muted);
    background: rgba(0,0,0,0.6);
    border: 1px solid var(--line);
    clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
  }

  .pw-chip-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 10px currentColor;
  }

  .pw-chip--connected {
    color: var(--green);
    border-color: rgba(57,255,154,0.35);
  }

  .pw-chip--connecting,
  .pw-chip--reconnecting {
    color: var(--amber);
    border-color: rgba(255,176,46,0.35);
  }

  .pw-chip--connecting .pw-chip-dot,
  .pw-chip--reconnecting .pw-chip-dot {
    animation: pw-blink 0.8s infinite;
  }

  .pw-chip--connection-failed {
    color: var(--red);
    border-color: var(--line-hi);
  }

  .pw-hero {
    max-width: 1180px;
    margin: 0 auto 30px;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 30px;
    flex-wrap: wrap;
  }

  .pw-kicker {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: var(--red);
    font-family: var(--display);
    font-weight: 800;
    font-size: 11px;
    letter-spacing: 5px;
  }

  .pw-kicker i {
    display: inline-block;
    width: 26px;
    height: 2px;
    background: var(--red);
    box-shadow: 0 0 8px var(--red);
  }

  .pw-hero h1 {
    margin: 8px 0 6px;
    font-family: var(--display);
    font-weight: 900;
    font-style: italic;
    font-size: clamp(44px, 8vw, 96px);
    line-height: 0.92;
    letter-spacing: 2px;
    text-shadow: 0 0 40px rgba(255, 42, 42, 0.25);
  }

  .pw-hero h1 em,
  .pw-race-heading h1 em {
    font-style: italic;
    color: transparent;
    -webkit-text-stroke: 2px var(--red);
    text-shadow: 0 0 30px var(--red-glow);
  }

  .pw-hero p {
    margin: 0;
    color: var(--muted);
    font-size: 18px;
    font-weight: 500;
    letter-spacing: 0.5px;
  }

  .pw-lights {
    display: flex;
    gap: 10px;
    padding: 14px 16px;
    background: #0b0b0b;
    border: 1px solid #1d1d1d;
    box-shadow: inset 0 0 20px #000, 0 10px 30px rgba(0,0,0,0.6);
  }

  .pw-light-pod {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px;
    background: linear-gradient(#161616, #0c0c0c);
    border-radius: 6px;
  }

  .pw-light {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #2a1010, #120606);
    border: 1px solid #000;
    transition: all 0.25s;
  }

  .pw-light.is-on {
    background: radial-gradient(circle at 35% 35%, #ff9a8a, var(--red) 45%, #7a0000);
    box-shadow: 0 0 16px var(--red), 0 0 40px var(--red-glow);
  }

  .pw--connecting .pw-light,
  .pw--reconnecting .pw-light {
    animation: pw-sequence 1.4s infinite;
  }

  .pw--connection-failed .pw-light.is-on {
    animation: pw-blink 0.6s infinite;
  }

  .pw-deck {
    max-width: 1180px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px;
  }

  .pw-card {
    position: relative;
    margin: 0;
    min-width: 0;
    padding: 20px 20px 22px;
    background:
      linear-gradient(160deg, rgba(255,42,42,0.07), transparent 40%),
      var(--panel);
    border: 1px solid var(--line);
    clip-path: polygon(0 0, calc(100% - var(--cut)) 0, 100% var(--cut), 100% 100%, var(--cut) 100%, 0 calc(100% - var(--cut)));
    backdrop-filter: blur(6px);
    transition: border-color 0.2s, transform 0.2s;
    display: flex;
    flex-direction: column;
  }

  .pw-card::before {
    content: "";
    position: absolute;
    left: 0;
    top: 0;
    height: 3px;
    width: 46%;
    background: linear-gradient(90deg, var(--red), transparent);
    box-shadow: 0 0 12px var(--red-glow);
  }

  .pw-card:hover {
    border-color: var(--line-hi);
    transform: translateY(-2px);
  }

  .pw-card--invite {
    border-color: var(--red);
    box-shadow: inset 0 0 40px rgba(255,42,42,0.12);
  }

  .pw-card--invite::before {
    width: 100%;
    animation: pw-breathe 1.6s infinite;
  }

  .pw-card-head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 14px;
  }

  .pw-card-head h2 {
    margin: 0;
    font-family: var(--display);
    font-weight: 800;
    font-size: 16px;
    letter-spacing: 3px;
    flex: 1;
  }

  .pw-num {
    font-family: var(--display);
    font-weight: 900;
    font-size: 22px;
    color: var(--red);
    font-style: italic;
    text-shadow: 0 0 12px var(--red-glow);
  }

  .pw-tag {
    font-family: var(--display);
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 2px;
    padding: 3px 7px;
    color: var(--muted);
    border: 1px solid var(--line);
  }

  .pw-copy {
    color: var(--muted);
    margin: 0 0 auto;
    line-height: 1.45;
    font-weight: 500;
  }

  .pw-label {
    display: flex;
    justify-content: space-between;
    font-family: var(--display);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 3px;
    color: var(--muted);
  }

  .pw-label span {
    color: var(--dim);
  }

  .pw-field,
  .pw-code-wrap {
    position: relative;
    margin: 8px 0 6px;
  }

  .pw-input {
    width: 100%;
    padding: 13px 14px;
    color: var(--text);
    background: #030303;
    border: 1px solid #2a1a1a;
    border-left: 3px solid var(--red-deep);
    outline: none;
    font-family: var(--body);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 1px;
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  .pw-input:focus {
    border-color: var(--red);
    box-shadow: 0 0 0 1px var(--red), 0 0 22px rgba(255,42,42,0.25);
  }

  .pw-input:disabled {
    opacity: 0.5;
  }

  .pw-input--code {
    font-family: var(--display);
    font-weight: 900;
    font-size: 24px;
    letter-spacing: 10px;
    text-align: center;
    color: var(--red-hot);
    text-shadow: 0 0 12px var(--red-glow);
  }

  .pw-input--code::placeholder {
    color: #3a2424;
  }

  .pw-hint {
    color: var(--dim);
    font-size: 13px;
    margin: 4px 0 0;
    font-weight: 500;
  }

  .pw-center {
    text-align: center;
  }

  .pw-settings {
    display: grid;
    gap: 12px;
    margin-top: 20px;
  }

  .pw-setting {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .pw-setting > span,
  .pw-room-settings span {
    color: var(--muted);
    font-family: var(--display);
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 2px;
  }

  .pw-select {
    width: 100%;
    min-height: 43px;
    padding: 10px 12px;
    color: var(--text);
    background: #030303;
    border: 1px solid #452020;
    border-left: 3px solid var(--red);
    outline: none;
    font-family: var(--display);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 1px;
    cursor: pointer;
  }

  .pw-select:focus {
    border-color: var(--red);
    box-shadow: 0 0 12px rgba(255,42,42,0.2);
  }

  .pw-select:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .pw-select option {
    color: white;
    background: #090909;
  }

  .pw-btn {
    position: relative;
    cursor: pointer;
    border: none;
    color: #fff;
    font-family: var(--display);
    font-weight: 800;
    font-size: 12px;
    letter-spacing: 2px;
    padding: 12px 18px;
    transition: transform 0.12s, filter 0.2s, opacity 0.2s, background 0.2s;
  }

  .pw-btn:disabled {
    opacity: 0.32;
    cursor: not-allowed;
    filter: grayscale(0.6);
  }

  .pw-btn:active:not(:disabled) {
    transform: translateY(1px) scale(0.99);
  }

  .pw-btn:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 3px;
  }

  .pw-btn--ghost {
    background: transparent;
    border: 1px solid var(--line-hi);
    color: var(--text);
    clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
  }

  .pw-btn--ghost:hover:not(:disabled) {
    background: rgba(255,42,42,0.12);
  }

  .pw-btn--launch {
    width: 100%;
    min-height: 50px;
    margin-top: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: linear-gradient(100deg, var(--red-deep), var(--red) 60%, var(--red-hot));
    clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%);
    box-shadow: 0 0 24px rgba(255,42,42,0.3);
    overflow: hidden;
  }

  .pw-btn--launch::after {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: -60%;
    width: 40%;
    background: linear-gradient(100deg, transparent, rgba(255,255,255,0.35), transparent);
    transform: skewX(-20deg);
    transition: left 0.5s;
  }

  .pw-btn--launch:hover:not(:disabled)::after {
    left: 120%;
  }

  .pw-btn--launch:hover:not(:disabled) {
    filter: brightness(1.12);
  }

  .pw-btn--launch b {
    font-size: 11px;
    letter-spacing: -2px;
    opacity: 0.85;
  }

  .pw-btn--launch span {
    position: relative;
    z-index: 1;
  }

  .pw-btn--sm {
    min-height: 44px;
    margin-top: 0;
    justify-content: center;
  }

  .pw-btn--abort {
    width: 100%;
    margin-top: 14px;
    min-height: 44px;
    background: repeating-linear-gradient(-45deg, #1a0a0a 0 10px, #120707 10px 20px);
    border: 1px solid var(--line-hi);
    color: var(--red-hot);
  }

  .pw-btn--abort:hover:not(:disabled) {
    background: var(--red-deep);
    color: #fff;
  }

  .pw-gauge-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .pw-gauge {
    width: 112px;
    height: 112px;
    flex: none;
  }

  .pw-gauge-track {
    fill: none;
    stroke: #1d1414;
    stroke-width: 8;
    stroke-linecap: round;
  }

  .pw-gauge-fill {
    fill: none;
    stroke-width: 8;
    stroke-linecap: round;
    filter: drop-shadow(0 0 4px var(--red));
    transition: stroke-dasharray 0.6s ease;
  }

  .pw-tick {
    stroke: #4a3a3a;
    stroke-width: 2;
  }

  .pw-tick--red {
    stroke: var(--red);
  }

  .pw-needle {
    transform-origin: 60px 60px;
    transition: transform 0.8s cubic-bezier(.3,1.6,.5,1);
  }

  .pw-needle line {
    stroke: #fff;
    stroke-width: 2.5;
    stroke-linecap: round;
    filter: drop-shadow(0 0 3px var(--red));
  }

  .pw-hub {
    fill: var(--red);
    stroke: #000;
    stroke-width: 2;
  }

  .pw-gauge-num {
    fill: #fff;
    font-family: var(--display);
    font-weight: 900;
    font-size: 18px;
    text-anchor: middle;
  }

  .pw-gauge-sub {
    fill: var(--muted);
    font-family: var(--display);
    font-size: 6.5px;
    letter-spacing: 1px;
    text-anchor: middle;
  }

  .pw-stats {
    margin: 0;
    display: grid;
    gap: 8px;
    flex: 1;
    min-width: 0;
  }

  .pw-stats div {
    border-left: 2px solid var(--line-hi);
    padding-left: 8px;
  }

  .pw-stats dt {
    font-family: var(--display);
    font-size: 8.5px;
    letter-spacing: 2px;
    color: var(--dim);
  }

  .pw-stats dd {
    margin: 1px 0 0;
    font-weight: 700;
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .pw-mono {
    font-family: Consolas, "Courier New", monospace;
    font-size: 12px !important;
  }

  .pw-green { color: var(--green); }
  .pw-amber { color: var(--amber); }
  .pw-dim { color: var(--dim); }

  .pw-msg {
    max-width: 1180px;
    margin: 16px auto 0;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 16px;
    background: rgba(10,8,8,0.92);
    border: 1px solid var(--line);
    font-weight: 600;
    font-size: 16px;
    overflow-wrap: anywhere;
    animation: pw-slide 0.3s ease;
  }

  .pw-msg strong {
    font-family: var(--display);
    font-size: 10px;
    letter-spacing: 3px;
    color: var(--muted);
    white-space: nowrap;
  }

  .pw-msg-flag {
    width: 22px;
    height: 16px;
    flex: none;
    background: var(--amber);
  }

  .pw-msg--success .pw-msg-flag {
    background: var(--green);
  }

  .pw-msg--error .pw-msg-flag {
    background: var(--red);
    animation: pw-blink 0.9s infinite;
  }

  .pw-msg--info .pw-msg-flag {
    background: conic-gradient(#fff 25%, #111 0 50%, #fff 0 75%, #111 0) 0 0 / 8px 8px;
  }

  .pw-room {
    max-width: 1180px;
    margin: 22px auto 0;
    padding: 24px;
    background: var(--panel);
    border: 1px solid var(--line-hi);
    clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 22px 100%, 0 calc(100% - 22px));
    box-shadow: inset 0 0 60px rgba(255,42,42,0.06);
    animation: pw-slide 0.4s ease;
  }

  .pw-room-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px;
    margin-bottom: 20px;
  }

  .pw-room-head h2 {
    margin: 6px 0 0;
    font-family: var(--display);
    font-weight: 900;
    font-style: italic;
    font-size: 28px;
    letter-spacing: 3px;
  }

  .pw-kicker--left i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--red);
    animation: pw-blink 1.2s infinite;
  }

  .pw-badge {
    font-family: var(--display);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 2px;
    padding: 8px 14px;
    color: var(--green);
    border: 1px solid rgba(57,255,154,0.35);
    clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
  }

  .pw-badge--full {
    color: var(--amber);
    border-color: rgba(255,176,46,0.4);
  }

  .pw-room-body {
    display: grid;
    grid-template-columns: 250px minmax(0, 1fr);
    gap: 28px;
  }

  .pw-room-settings {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 0;
  }

  .pw-room-settings > div {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px;
    background: #080606;
    border: 1px solid var(--line);
    border-top: 2px solid var(--red);
    min-width: 0;
  }

  .pw-room-settings strong {
    color: white;
    font-family: var(--display);
    font-size: 13px;
    letter-spacing: 1px;
    overflow-wrap: anywhere;
  }

  .pw-invite {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .pw-roomcode {
    display: flex;
    justify-content: space-between;
    gap: 4px;
    padding: 0;
    background: none;
    border: none;
    cursor: copy;
  }

  .pw-roomcode span {
    flex: 1;
    padding: 10px 0;
    text-align: center;
    font-family: var(--display);
    font-weight: 900;
    font-size: 26px;
    color: var(--red-hot);
    background: #030303;
    border: 1px solid #2c1a1a;
    border-bottom: 3px solid var(--red);
    text-shadow: 0 0 14px var(--red-glow);
    transition: transform 0.15s;
  }

  .pw-roomcode:hover span {
    transform: translateY(-2px);
  }

  .pw-roomcode:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 4px;
  }

  .pw-qr {
    position: relative;
    align-self: center;
    padding: 10px;
    background: #fff;
    margin-top: 6px;
  }

  .pw-qr svg {
    display: block;
  }

  .pw-qr-corner {
    position: absolute;
    width: 16px;
    height: 16px;
    border: 3px solid var(--red);
  }

  .pw-qr-corner--tl {
    top: -8px;
    left: -8px;
    border-right: 0;
    border-bottom: 0;
  }

  .pw-qr-corner--tr {
    top: -8px;
    right: -8px;
    border-left: 0;
    border-bottom: 0;
  }

  .pw-qr-corner--bl {
    bottom: -8px;
    left: -8px;
    border-right: 0;
    border-top: 0;
  }

  .pw-qr-corner--br {
    bottom: -8px;
    right: -8px;
    border-left: 0;
    border-top: 0;
  }

  .pw-link {
    margin: 0;
    color: #ff8a80;
    font-family: Consolas, "Courier New", monospace;
    font-size: 11px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .pw-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .pw-grid {
    list-style: none;
    margin: 0;
    padding: 0 0 30px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 18px;
    row-gap: 10px;
  }

  .pw-slot {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px 12px 0;
    min-height: 62px;
    border-top: 3px solid #e9e9e9;
    border-left: 1px solid #2a2a2a;
    background: linear-gradient(90deg, rgba(255,255,255,0.04), transparent 70%);
    animation: pw-slide 0.35s ease both;
  }

  .pw-slot--stagger {
    top: 30px;
  }

  .pw-slot--empty {
    border-top-color: #2c2c2c;
    background: transparent;
  }

  .pw-slot--you {
    border-top-color: var(--red);
    background: linear-gradient(90deg, rgba(255,42,42,0.16), transparent 75%);
    box-shadow: 0 -6px 18px -8px var(--red-glow);
  }

  .pw-slot--off {
    opacity: 0.55;
  }

  .pw-pos {
    flex: none;
    width: 46px;
    text-align: center;
    font-family: var(--display);
    font-weight: 900;
    font-style: italic;
    font-size: 18px;
    color: var(--muted);
  }

  .pw-slot--you .pw-pos {
    color: var(--red);
  }

  .pw-slot-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .pw-slot-name {
    font-weight: 700;
    font-size: 18px;
    letter-spacing: 1px;
    text-transform: uppercase;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pw-slot--empty .pw-slot-name {
    color: var(--dim);
    font-weight: 600;
  }

  .pw-slot-meta {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 12px;
  }

  .pw-slot-meta em {
    font-style: normal;
    font-weight: 700;
    letter-spacing: 1px;
  }

  .pw-pill {
    padding: 1px 6px;
    background: var(--red-deep);
    color: #fff;
    font-family: var(--display);
    font-size: 9px;
    letter-spacing: 1.5px;
    display: inline-flex;
    align-items: center;
  }

  .pw-pill--you {
    background: #fff;
    color: #000;
  }

  .pw-footer-note {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px dashed var(--line);
    display: flex;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    color: var(--muted);
    font-weight: 500;
  }

  .pw-race-control {
    grid-column: 1 / -1;
    padding: 20px;
    background: linear-gradient(145deg, rgba(255,42,42,0.09), rgba(0,0,0,0.55));
    border: 1px solid var(--line-hi);
    min-width: 0;
  }

  .pw-delay-setting {
    max-width: 320px;
    margin-top: 18px;
  }

  .pw-countdown-panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 20px 12px;
    background: rgba(0,0,0,0.5);
    border: 1px solid var(--line);
  }

  .pw-countdown-label,
  .pw-countdown-unit {
    font-family: var(--display);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 4px;
    color: var(--muted);
  }

  .pw-countdown-number {
    color: var(--red-hot);
    font-family: var(--display);
    font-size: clamp(64px, 12vw, 112px);
    line-height: 1.1;
    font-weight: 900;
    text-shadow: 0 0 30px var(--red-glow);
    animation: pw-countdown-pulse 1s ease-in-out infinite;
  }

  .pw-countdown-unit {
    color: var(--red);
  }

  .pw-race-status {
    padding: 20px;
    background: rgba(0,0,0,0.45);
    border-left: 3px solid var(--red);
  }

  .pw-race-status strong {
    color: var(--red-hot);
    font-family: var(--display);
    font-size: 13px;
    letter-spacing: 2px;
  }

  .pw-race-status p {
    color: var(--muted);
    margin: 8px 0 0;
  }

  .pw-race-screen {
    max-width: 1000px;
    margin: 30px auto;
  }

  .pw-race-heading {
    text-align: center;
    margin-bottom: 28px;
  }

  .pw-race-heading h1 {
    margin: 14px 0 8px;
    font-family: var(--display);
    font-size: clamp(42px, 8vw, 82px);
    font-weight: 900;
    font-style: italic;
    letter-spacing: 3px;
  }

  .pw-race-heading p {
    color: var(--muted);
    font-size: 17px;
  }

  .pw-race-visual {
    overflow: hidden;
    border: 1px solid var(--line-hi);
    background: #080808;
    box-shadow: 0 0 50px rgba(255,42,42,0.1);
  }

  .pw-race-visual-top,
  .pw-race-visual-bottom {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 18px;
    color: var(--muted);
    font-family: var(--display);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 2px;
  }

  .pw-track-visual {
    position: relative;
    height: 260px;
    overflow: hidden;
    background:
      linear-gradient(90deg, transparent 49.5%, rgba(255,255,255,0.08) 50%, transparent 50.5%),
      repeating-linear-gradient(0deg, #181818 0 24px, #202020 24px 48px);
    border-top: 1px solid #292929;
    border-bottom: 1px solid #292929;
  }

  .pw-track-line {
    position: absolute;
    inset: 22px 0;
    border-top: 4px solid #777;
    border-bottom: 4px solid #777;
    opacity: 0.65;
  }

  .pw-track-center {
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    border-top: 3px dashed rgba(255,255,255,0.45);
  }

  .pw-track-car {
    position: absolute;
    width: 64px;
    height: 28px;
    border-radius: 8px 14px 8px 8px;
    background: linear-gradient(180deg, #ff7777, #a60000);
    border: 1px solid #ff9a9a;
    box-shadow: 0 0 18px rgba(255,42,42,0.45);
  }

  .pw-track-car::before,
  .pw-track-car::after {
    content: "";
    position: absolute;
    top: 5px;
    width: 8px;
    height: 18px;
    background: #050505;
    border-radius: 3px;
  }

  .pw-track-car::before { left: -4px; }
  .pw-track-car::after { right: -4px; }

  .pw-track-car--one {
    top: 34%;
    left: 22%;
    transform: rotate(-3deg);
  }

  .pw-track-car--two {
    top: 58%;
    left: 53%;
    transform: rotate(2deg);
    background: linear-gradient(180deg, #eee, #555);
    border-color: #fff;
  }

  .pw-track-car--three {
    top: 25%;
    left: 76%;
    transform: rotate(4deg);
    background: linear-gradient(180deg, #777, #222);
    border-color: #aaa;
  }

  .pw-track-label {
    position: absolute;
    right: 18px;
    bottom: 12px;
    color: var(--red-hot);
    font-family: var(--display);
    font-size: 9px;
    letter-spacing: 2px;
  }

  .pw-race-info {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin: 16px 0;
  }

  .pw-race-info > div {
    padding: 16px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-top: 2px solid var(--red);
    min-width: 0;
  }

  .pw-race-info span {
    display: block;
    color: var(--muted);
    font-family: var(--display);
    font-size: 9px;
    letter-spacing: 2px;
  }

  .pw-race-info strong {
    display: block;
    margin-top: 8px;
    font-family: var(--display);
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .pw-race-roster {
    margin-top: 22px;
    padding: 20px;
    background: var(--panel);
    border: 1px solid var(--line);
  }

  .pw-race-player-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .pw-race-player {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 12px;
    background: #080808;
    border-left: 2px solid var(--red);
  }

  .pw-race-player strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .pw-race-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    flex-wrap: wrap;
    margin-top: 20px;
    padding: 18px;
    border: 1px solid var(--line);
    background: rgba(0,0,0,0.55);
  }

  .pw-race-actions p {
    flex: 1;
    min-width: 220px;
    margin: 0;
    color: var(--muted);
  }

  @keyframes pw-blink {
    50% { opacity: 0.2; }
  }

  @keyframes pw-breathe {
    0%, 100% { opacity: 0.35; }
    50% { opacity: 0.9; }
  }

  @keyframes pw-slide {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes pw-sequence {
    0%, 15% {
      background: radial-gradient(circle at 35% 35%, #2a1010, #120606);
      box-shadow: none;
    }
    30%, 70% {
      background: radial-gradient(circle at 35% 35%, #ff9a8a, #ff2a2a 45%, #7a0000);
      box-shadow: 0 0 16px #ff2a2a;
    }
    100% {
      background: radial-gradient(circle at 35% 35%, #2a1010, #120606);
      box-shadow: none;
    }
  }

  @keyframes pw-countdown-pulse {
    0%, 100% {
      transform: scale(1);
      opacity: 1;
    }
    50% {
      transform: scale(1.04);
      opacity: 0.75;
    }
  }

  @media (max-width: 1020px) {
    .pw-deck {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 760px) {
    .pw {
      padding: 18px 16px 36px;
    }

    .pw-top {
      margin-bottom: 22px;
    }

    .pw-brand small {
      display: none;
    }

    .pw-hero {
      align-items: flex-start;
    }

    .pw-light {
      width: 20px;
      height: 20px;
    }

    .pw-deck,
    .pw-room-body {
      grid-template-columns: 1fr;
    }

    .pw-invite {
      max-width: 320px;
      width: 100%;
      margin: 0 auto;
    }

    .pw-room {
      padding: 18px;
    }

    .pw-msg strong {
      display: none;
    }

    .pw-race-info {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 480px) {
    .pw-brand {
      display: none;
    }

    .pw-grid {
      grid-template-columns: 1fr;
    }

    .pw-slot--stagger {
      top: 0;
    }

    .pw-grid {
      padding-bottom: 0;
    }

    .pw-room-settings {
      grid-template-columns: 1fr;
    }

    .pw-race-player-list {
      grid-template-columns: 1fr;
    }

    .pw-race-info {
      grid-template-columns: 1fr 1fr;
    }

    .pw-track-visual {
      height: 200px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pw *,
    .pw *::before,
    .pw *::after {
      animation: none !important;
      transition: none !important;
    }
  }
`;

export const lobbyStyles = `
  /* ================================================================
     LAN ROOM (3D lobby + chat + race control)
     ================================================================ */

  /* .pw is width:100% + padding, so without this it overflows by 64px */
  .pw { box-sizing: border-box; }
  .pw-card--telemetry .pw-stats { flex: none; margin-bottom: 14px; }
  .pw--room { padding-bottom: 32px; }
  .pw--room .pw-msg { max-width: 1380px; }

  .lr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    gap: 18px;
    max-width: 1380px;
    margin: 0 auto;
    align-items: stretch;
  }

  .lr-stage {
    position: relative;
    height: min(74vh, 780px);
    min-height: 480px;
    border: 1px solid var(--line-hi);
    background: #050506;
    overflow: hidden;
    clip-path: polygon(var(--cut) 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, 0 100%, 0 var(--cut));
    box-shadow: 0 0 40px rgba(255, 42, 42, 0.12), inset 0 0 60px rgba(0, 0, 0, 0.6);
    touch-action: none;
  }

  .lr-stage > div:first-child { position: absolute !important; inset: 0; }

  .lr-hud {
    position: absolute;
    left: 14px;
    right: 14px;
    z-index: 20;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px;
    pointer-events: none;
  }
  .lr-hud--top { top: 14px; align-items: flex-start; }
  .lr-hud--bottom { bottom: 34px; }
  .lr-hud button { pointer-events: auto; }

  .lr-hud-box {
    padding: 8px 14px;
    background: rgba(5, 5, 6, 0.78);
    border: 1px solid var(--line);
    border-left: 3px solid var(--red);
    backdrop-filter: blur(6px);
  }
  .lr-hud-box--right { border-left: 1px solid var(--line); border-right: 3px solid var(--red); text-align: right; }
  .lr-hud-box span { display: block; font-size: 10px; letter-spacing: 3px; color: var(--muted); font-weight: 700; }
  .lr-hud-box strong { font-family: var(--display); font-size: 20px; letter-spacing: 4px; }

  .lr-cam {
    position: absolute;
    top: 74px;
    right: 14px;
    z-index: 20;
    padding: 7px 12px;
    background: rgba(5, 5, 6, 0.78);
    border: 1px solid var(--line-hi);
    color: var(--text);
    font: 700 11px var(--display);
    letter-spacing: 2px;
    cursor: pointer;
  }
  .lr-cam:hover { background: var(--red-deep); }

  .lr-emotes {
    display: flex;
    gap: 6px;
    padding: 6px;
    background: rgba(5, 5, 6, 0.78);
    border: 1px solid var(--line);
    backdrop-filter: blur(6px);
  }
  .lr-emotes button {
    width: 40px;
    height: 40px;
    border: 1px solid transparent;
    background: rgba(255, 255, 255, 0.04);
    font-size: 21px;
    cursor: pointer;
    transition: transform 0.12s, border-color 0.12s, background 0.12s;
  }
  .lr-emotes button:hover { transform: translateY(-3px) scale(1.08); border-color: var(--line-hi); background: rgba(255, 42, 42, 0.12); }
  .lr-emotes button:active { transform: scale(0.92); }

  .lr-ready {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 26px;
    border: 1px solid var(--red);
    background: linear-gradient(135deg, var(--red-deep), var(--red));
    color: #fff;
    font: 900 15px var(--display);
    letter-spacing: 3px;
    cursor: pointer;
    clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%);
    box-shadow: 0 0 24px var(--red-glow);
    animation: lr-pulse 1.6s ease-in-out infinite;
  }
  .lr-ready small {
    font: 700 10px var(--body);
    padding: 1px 6px;
    border: 1px solid rgba(255, 255, 255, 0.5);
    opacity: 0.8;
  }
  .lr-ready.is-ready {
    background: linear-gradient(135deg, #0a5a35, #1bbf6e);
    border-color: var(--green);
    box-shadow: 0 0 24px rgba(57, 255, 154, 0.4);
    animation: none;
  }

  .lr-help {
    position: absolute;
    bottom: 8px;
    left: 0;
    right: 0;
    z-index: 20;
    margin: 0;
    text-align: center;
    font-size: 11px;
    letter-spacing: 2px;
    color: rgba(255, 255, 255, 0.4);
    pointer-events: none;
  }

  .lr-countdown {
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: 21;
    transform: translate(-50%, -60%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 18px 34px;
    background: rgba(5, 5, 6, 0.72);
    border: 1px solid var(--line-hi);
    pointer-events: none;
    backdrop-filter: blur(4px);
  }
  .lr-countdown strong {
    font: 900 72px/1 var(--display);
    color: #fff;
    text-shadow: 0 0 30px var(--red-glow);
  }
  .lr-countdown > span { font: 700 12px var(--display); letter-spacing: 5px; color: var(--amber); }
  .lr-countdown-lights { display: flex; gap: 10px; }
  .lr-countdown-lights span {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #2a0707;
    border: 2px solid #120303;
    transition: background 0.15s, box-shadow 0.15s;
  }
  .lr-countdown-lights span.is-on { background: var(--red); box-shadow: 0 0 18px var(--red); }

  /* name tags + bubbles above avatars (drei <Html>) */
  .lr-tag {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    padding: 4px 10px;
    background: rgba(5, 5, 6, 0.85);
    border: 1px solid rgba(255, 255, 255, 0.16);
    color: #f3f3f3;
    font: 700 13px "Rajdhani", "Segoe UI", Arial, sans-serif;
    letter-spacing: 1px;
    pointer-events: none;
    user-select: none;
  }
  .lr-tag i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
  .lr-tag--you { border-color: rgba(255, 42, 42, 0.8); box-shadow: 0 0 12px rgba(255, 42, 42, 0.35); }
  .lr-tag--off { opacity: 0.5; }
  .lr-tag-crown { color: #ffb02e; }

  .lr-bubble-stack {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    pointer-events: none;
  }
  .lr-bubble {
    position: relative;
    width: max-content;
    max-width: 220px;
    padding: 7px 11px;
    background: #f3f3f3;
    color: #0a0a0a;
    font: 600 14px/1.25 "Rajdhani", "Segoe UI", Arial, sans-serif;
    border-radius: 10px;
    white-space: normal;
    word-break: break-word;
    animation: lr-pop 0.2s ease-out;
  }
  .lr-bubble::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: -6px;
    margin-left: -6px;
    border: 6px solid transparent;
    border-top-color: #f3f3f3;
    border-bottom: 0;
  }
  .lr-bubble--typing { display: flex; gap: 4px; padding: 9px 12px; }
  .lr-bubble--typing span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #555;
    animation: lr-dot 1s infinite;
  }
  .lr-bubble--typing span:nth-child(2) { animation-delay: 0.15s; }
  .lr-bubble--typing span:nth-child(3) { animation-delay: 0.3s; }
  .lr-emote { font-size: 34px; line-height: 1; animation: lr-emote 3s ease-out forwards; }

  /* side panel */
  .lr-side {
    display: flex;
    flex-direction: column;
    height: min(74vh, 780px);
    min-height: 480px;
    background: var(--panel);
    border: 1px solid var(--line);
    clip-path: polygon(0 0, calc(100% - var(--cut)) 0, 100% var(--cut), 100% 100%, var(--cut) 100%, 0 calc(100% - var(--cut)));
  }
  .lr-tabs { display: grid; grid-template-columns: repeat(4, 1fr); border-bottom: 1px solid var(--line); }
  .lr-tabs button {
    position: relative;
    padding: 13px 4px;
    background: transparent;
    border: 0;
    border-bottom: 2px solid transparent;
    color: var(--muted);
    font: 800 10.5px var(--display);
    letter-spacing: 1.5px;
    cursor: pointer;
  }
  .lr-tabs button:hover { color: var(--text); }
  .lr-tabs button.is-on { color: var(--text); border-bottom-color: var(--red); background: rgba(255, 42, 42, 0.07); }
  .lr-unread {
    position: absolute;
    top: 5px;
    right: 6px;
    min-width: 17px;
    padding: 1px 4px;
    border-radius: 9px;
    background: var(--red);
    color: #fff;
    font: 700 10px var(--body);
    font-style: normal;
  }
  .lr-panel { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px; }

  .lr-chat { display: flex; flex-direction: column; height: 100%; }
  .lr-chat-list { flex: 1; min-height: 0; overflow-y: auto; margin: 0; padding: 0 4px 0 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .lr-chat-empty { color: var(--dim); text-align: center; margin-top: 30px; }
  .lr-chat-msg {
    padding: 7px 10px;
    background: rgba(255, 255, 255, 0.03);
    border-left: 2px solid rgba(255, 255, 255, 0.12);
  }
  .lr-chat-msg--me { background: rgba(255, 42, 42, 0.07); border-left-color: var(--red); }
  .lr-chat-msg strong { font-weight: 700; letter-spacing: 0.5px; }
  .lr-chat-msg time { float: right; font-size: 11px; color: var(--dim); }
  .lr-chat-msg p { margin: 2px 0 0; color: #ddd; line-height: 1.3; word-break: break-word; }
  .lr-chat-sys { text-align: center; font-size: 12px; letter-spacing: 1px; color: var(--amber); }
  .lr-chat-sys span { padding: 2px 10px; border: 1px solid rgba(255, 176, 46, 0.25); background: rgba(255, 176, 46, 0.06); }
  .lr-typing { min-height: 20px; padding: 4px 2px; font-size: 12px; color: var(--muted); font-style: italic; }
  .lr-chat-form { display: flex; gap: 8px; }
  .lr-chat-input { flex: 1; min-width: 0; font-size: 15px !important; letter-spacing: 0.5px !important; text-transform: none !important; }
  .lr-send { flex: none; width: auto !important; min-width: 92px; padding: 0 18px; }

  .lr-driver-list { list-style: none; margin: 0 0 18px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .lr-driver {
    display: grid;
    grid-template-columns: 30px 12px 1fr auto auto;
    align-items: center;
    gap: 8px;
    padding: 9px 10px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid transparent;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 1px;
  }
  .lr-driver--me { border-color: var(--line-hi); }
  .lr-driver-pos { font-family: var(--display); color: var(--red); font-size: 11px; }
  .lr-dot { width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 8px currentColor; }
  .lr-driver-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 15px; overflow: hidden; }
  .lr-driver-pills { display: inline-flex; gap: 4px; }
  .lr-driver-actions { display: inline-flex; gap: 4px; }
  .lr-driver-actions button {
    width: 26px;
    height: 26px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }
  .lr-driver-actions button:hover { color: #fff; border-color: var(--red); background: rgba(255, 42, 42, 0.15); }
  .lr-swatches { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .lr-swatch {
    width: 30px;
    height: 30px;
    border: 2px solid rgba(0, 0, 0, 0.6);
    outline: 1px solid rgba(255, 255, 255, 0.15);
    cursor: pointer;
    transition: transform 0.12s;
  }
  .lr-swatch:hover:not(:disabled) { transform: scale(1.12); }
  .lr-swatch.is-on { outline: 2px solid #fff; transform: scale(1.12); }
  .lr-swatch:disabled { opacity: 0.18; cursor: not-allowed; }

  .lr-race { display: flex; flex-direction: column; gap: 14px; }
  .lr-race .pw-btn { width: 100%; }
  .lr-readybar { display: grid; grid-template-columns: 1fr auto; gap: 6px; font-size: 11px; letter-spacing: 2px; color: var(--muted); font-weight: 700; }
  .lr-readybar strong { font-family: var(--display); color: var(--text); }
  .lr-readybar-track { grid-column: 1 / -1; height: 6px; background: rgba(255, 255, 255, 0.06); }
  .lr-readybar-track i { display: block; height: 100%; background: var(--amber); transition: width 0.3s; }
  .lr-readybar.is-all .lr-readybar-track i { background: var(--green); box-shadow: 0 0 10px var(--green); }

  .lr-invite { border: 0 !important; background: none !important; padding: 0 !important; }

  /* session browser on the JOIN card */
  .lr-scan { margin-top: 16px; padding-top: 14px; border-top: 1px dashed var(--line); }
  .lr-scan-head { display: flex; justify-content: space-between; align-items: center; font-size: 11px; letter-spacing: 2px; color: var(--muted); font-weight: 700; margin-bottom: 8px; }
  .lr-scan-state { font-style: normal; font-size: 10px; padding: 2px 7px; border: 1px solid currentColor; }
  .lr-scan-state--ok { color: var(--green); }
  .lr-scan-state--scanning { color: var(--amber); }
  .lr-scan-state--offline { color: var(--red); }
  .lr-sessions { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-height: 210px; overflow-y: auto; }
  .lr-session {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr auto;
    grid-template-rows: auto auto;
    column-gap: 10px;
    padding: 9px 11px;
    text-align: left;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid var(--line);
    color: var(--text);
    font-family: var(--body);
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
  }
  .lr-session:hover:not(:disabled) { border-color: var(--red); background: rgba(255, 42, 42, 0.08); }
  .lr-session:disabled { opacity: 0.45; cursor: not-allowed; }
  .lr-session-code { grid-row: 1 / 3; align-self: center; font: 900 15px var(--display); letter-spacing: 3px; color: var(--red-hot); }
  .lr-session-host { font-weight: 700; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lr-session-meta { grid-column: 2; font-size: 11px; letter-spacing: 1.5px; color: var(--muted); }
  .lr-session-count { grid-column: 3; grid-row: 1 / 3; align-self: center; font: 800 14px var(--display); }

  /* race screen extras */
  .lr-race-bar { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin: -6px 0 16px; }

  @keyframes lr-pulse { 0%, 100% { box-shadow: 0 0 14px var(--red-glow); } 50% { box-shadow: 0 0 34px var(--red-glow); } }
  @keyframes lr-pop { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
  @keyframes lr-dot { 0%, 100% { opacity: 0.25; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-3px); } }
  @keyframes lr-emote {
    0% { transform: scale(0.2) translateY(10px); opacity: 0; }
    12% { transform: scale(1.3) translateY(0); opacity: 1; }
    22% { transform: scale(1); }
    80% { opacity: 1; transform: translateY(-14px); }
    100% { opacity: 0; transform: translateY(-26px); }
  }

  @media (max-width: 980px) {
    .lr { grid-template-columns: 1fr; }
    .lr-stage { height: 56vh; min-height: 340px; }
    .lr-side { height: auto; min-height: 420px; max-height: 70vh; }
    .lr-hud--bottom { flex-direction: column-reverse; align-items: center; }
    .lr-help { display: none; }
  }

  @media (max-width: 520px) {
    .lr-emotes button { width: 34px; height: 34px; font-size: 18px; }
    .lr-ready { padding: 11px 18px; font-size: 13px; }
    .lr-countdown strong { font-size: 52px; }
  }

  /* ================================================================
     LAN RACE (track view)
     ================================================================ */
  .lrr-page { padding: 0 !important; height: 100vh; overflow: hidden !important; }
  /* beats the generic ".pw > *" rule that forces position: relative */
  .pw > .lrr,
  .lrr {
    position: fixed !important;
    inset: 0;
    z-index: 40;
    background: #050506;
    color: #f3f3f3;
    font-family: var(--body);
    user-select: none;
    touch-action: none;
  }
  .lrr > div:first-child { position: absolute !important; inset: 0; }
  .lrr-hud { position: absolute; z-index: 20; pointer-events: none; display: flex; gap: 10px; }
  .lrr-hud--tl { top: 16px; left: 16px; align-items: stretch; }
  .lrr-hud--tr { top: 16px; right: 16px; flex-direction: column; align-items: flex-end; }
  .lrr-hud--bl { bottom: 16px; left: 16px; flex-direction: column; align-items: flex-start; }

  .lrr-pos, .lrr-laps, .lrr-times, .lrr-speed, .lrr-nitro, .lrr-standings, .lrr-map {
    background: rgba(5, 5, 6, 0.78);
    border: 1px solid rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(6px);
  }
  .lrr-pos, .lrr-laps { padding: 8px 16px; border-left: 3px solid var(--red); }
  .lrr-pos span, .lrr-laps span, .lrr-nitro span { display: block; font: 700 10px var(--display); letter-spacing: 3px; color: var(--muted); }
  .lrr-pos strong, .lrr-laps strong { font: 900 40px/1 var(--display); font-style: italic; }
  .lrr-pos small, .lrr-laps small { font-size: 16px; color: var(--muted); }
  .lrr-times { margin: 0; padding: 8px 14px; display: grid; gap: 2px; min-width: 170px; }
  .lrr-times div { display: flex; justify-content: space-between; gap: 14px; }
  .lrr-times dt { font: 700 10px var(--display); letter-spacing: 2px; color: var(--muted); align-self: center; }
  .lrr-times dd { margin: 0; font: 700 15px ui-monospace, Consolas, monospace; }
  .lrr-best { color: #c58bff; }

  .lrr-map { width: 190px; height: 230px; padding: 6px; }
  .lrr-standings { list-style: none; margin: 0; padding: 6px; min-width: 190px; max-height: 40vh; overflow: hidden; }
  .lrr-standings li { display: grid; grid-template-columns: 20px 10px 1fr auto; gap: 8px; align-items: center; padding: 3px 6px; font-weight: 700; font-size: 14px; }
  .lrr-standings li.is-me { background: rgba(255, 42, 42, 0.2); }
  .lrr-standings b { font-family: var(--display); font-size: 12px; color: var(--red-hot); }
  .lrr-standings i { width: 10px; height: 10px; border-radius: 50%; }
  .lrr-standings span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lrr-standings em { font-style: normal; font-size: 11px; color: var(--muted); }

  .lrr-speed { padding: 6px 16px; display: flex; align-items: baseline; gap: 8px; border-left: 3px solid var(--red); }
  .lrr-speed strong { font: 900 54px/1 var(--display); font-style: italic; font-variant-numeric: tabular-nums; }
  .lrr-speed span { font: 700 12px var(--display); color: var(--muted); }
  .lrr-nitro { padding: 6px 12px; width: 230px; }
  .lrr-nitro div { height: 8px; margin-top: 4px; background: rgba(255, 255, 255, 0.08); }
  .lrr-nitro i { display: block; height: 100%; background: linear-gradient(90deg, #2a8cff, #5ad1ff); box-shadow: 0 0 10px #5ad1ff; }
  .lrr-keys { margin: 0; font-size: 11px; letter-spacing: 1.5px; color: rgba(255, 255, 255, 0.45); }

  .pw > .lrr-exit,
  .pw > .lrr-end,
  .pw > .lrr-conn,
  .lrr-exit, .lrr-end {
    position: fixed !important;
    z-index: 60;
    padding: 9px 14px;
    background: rgba(5, 5, 6, 0.8);
    border: 1px solid var(--line-hi);
    color: var(--text);
    font: 800 11px var(--display);
    letter-spacing: 2px;
    cursor: pointer;
  }
  .lrr-exit { bottom: 16px; right: 16px; }
  .lrr-end { top: 16px; left: 50%; transform: translateX(-50%); color: var(--red-hot); }
  .lrr-exit:hover, .lrr-end:hover { background: var(--red-deep); color: #fff; }
  .lrr-conn { position: fixed !important; z-index: 60; top: 56px; left: 50%; transform: translateX(-50%); padding: 6px 14px; background: var(--amber); color: #000; font: 800 12px var(--display); letter-spacing: 2px; }

  .lrr-center {
    position: absolute;
    z-index: 25;
    top: 22%;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    pointer-events: none;
  }
  .lrr-center strong { font: 900 44px var(--display); font-style: italic; letter-spacing: 4px; text-shadow: 0 0 24px var(--red-glow); }
  .lrr-center > span { font: 700 12px var(--display); letter-spacing: 4px; color: rgba(255, 255, 255, 0.75); }
  .lrr-center--go strong { font-size: 110px; color: var(--green); text-shadow: 0 0 40px rgba(57, 255, 154, 0.7); animation: lrr-go 1.5s ease-out forwards; }
  .lrr-lights { display: flex; gap: 12px; padding: 12px 16px; background: rgba(5, 5, 6, 0.85); border: 1px solid rgba(255, 255, 255, 0.12); }
  .lrr-lights span { width: 38px; height: 38px; border-radius: 50%; background: #2a0606; border: 3px solid #120303; }
  .lrr-lights span.is-on { background: #ff1a1a; box-shadow: 0 0 26px #ff1a1a; }
  .lrr-flash {
    position: absolute; z-index: 25; top: 30%; left: 50%; transform: translateX(-50%);
    font: 900 50px var(--display); font-style: italic; letter-spacing: 5px;
    text-shadow: 0 0 24px var(--red-glow); pointer-events: none; animation: lrr-flash 1.8s ease-out forwards;
  }
  .lrr-warn {
    position: absolute; z-index: 25; top: 40%; left: 50%; transform: translateX(-50%);
    padding: 10px 22px; background: rgba(215, 25, 32, 0.9); font: 900 24px var(--display); letter-spacing: 4px;
    pointer-events: none; animation: lrr-blink 0.6s steps(2) infinite;
  }
  .lrr-warn--soft { background: rgba(255, 176, 46, 0.85); color: #000; font-size: 16px; animation: none; }

  .lrr-results, .lr-results {
    position: absolute;
    z-index: 30;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(560px, 92%);
    max-height: 86%;
    overflow-y: auto;
    padding: 22px 26px;
    background: rgba(8, 7, 8, 0.94);
    border: 1px solid var(--line-hi);
    box-shadow: 0 0 60px rgba(255, 42, 42, 0.25);
    text-align: center;
    animation: lr-pop 0.25s ease-out;
  }
  .lrr-results-kicker { font: 700 11px var(--display); letter-spacing: 5px; color: var(--red-hot); }
  .lrr-results h2, .lr-results h3 { margin: 6px 0 14px; font: 900 38px var(--display); font-style: italic; letter-spacing: 3px; }
  .lr-results h3 { font-size: 28px; }
  .lrr-results table { width: 100%; border-collapse: collapse; font-size: 15px; }
  .lrr-results th { font: 700 10px var(--display); letter-spacing: 2px; color: var(--muted); padding: 6px; text-align: left; }
  .lrr-results td { padding: 7px 6px; border-top: 1px solid rgba(255, 255, 255, 0.07); text-align: left; font-weight: 700; }
  .lrr-results td:nth-child(3), .lrr-results td:nth-child(4) { font-family: ui-monospace, Consolas, monospace; font-weight: 600; }
  .lrr-results td i, .lr-results li i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 8px; }
  .lrr-results tr.is-me td { background: rgba(255, 42, 42, 0.14); }
  .lrr-results p { margin: 14px 0 0; color: var(--muted); font-size: 13px; }
  .lr-results ol { list-style: none; margin: 0 0 16px; padding: 0; text-align: left; }
  .lr-results li { display: grid; grid-template-columns: 40px 18px 1fr auto; align-items: center; padding: 7px 8px; border-top: 1px solid rgba(255, 255, 255, 0.07); font-weight: 700; }
  .lr-results li.is-me { background: rgba(255, 42, 42, 0.14); }
  .lr-results li b { font-family: var(--display); color: var(--red-hot); }
  .lr-results li em { font-style: normal; font-family: ui-monospace, Consolas, monospace; }
  .lr-results .pw-btn { width: 100%; }
  .lr-auto-hint { margin: 0; color: var(--text) !important; }

  .lrr-tag { display: flex; align-items: center; gap: 6px; white-space: nowrap; padding: 3px 9px; background: rgba(5, 5, 6, 0.85); border: 1px solid rgba(255, 255, 255, 0.18); font: 700 13px "Rajdhani", "Segoe UI", Arial, sans-serif; color: #fff; pointer-events: none; }
  .lrr-tag i { width: 8px; height: 8px; border-radius: 50%; }

  .lrr-touch { position: absolute; inset: auto 0 0 0; z-index: 22; height: 0; }
  .lrr-touch button {
    position: absolute;
    bottom: 22px;
    width: 76px;
    height: 76px;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.25);
    background: rgba(5, 5, 6, 0.55);
    color: #fff;
    font: 900 13px var(--display);
    touch-action: none;
    -webkit-user-select: none;
  }
  .lrr-touch button:active { background: rgba(255, 42, 42, 0.55); }
  .lrr-touch-left { left: 18px; font-size: 26px !important; }
  .lrr-touch-right { left: 106px; font-size: 26px !important; }
  .lrr-touch-gas { right: 18px; width: 92px !important; height: 92px !important; background: rgba(57, 255, 154, 0.28) !important; }
  .lrr-touch-brake { right: 122px; }
  .lrr-touch-nitro { right: 40px; bottom: 128px !important; width: 62px !important; height: 62px !important; font-size: 10px !important; background: rgba(42, 140, 255, 0.35) !important; }
  .lrr:has(.lrr-touch) .lrr-hud--bl { bottom: 120px; }
  .lrr:has(.lrr-touch) .lrr-exit { bottom: auto; top: 16px; right: auto; left: 50%; transform: translateX(-50%); margin-top: 44px; }

  @keyframes lrr-go { 0% { transform: scale(0.4); opacity: 0; } 15% { transform: scale(1.15); opacity: 1; } 70% { opacity: 1; } 100% { transform: scale(1.4); opacity: 0; } }
  @keyframes lrr-flash { 0% { opacity: 0; transform: translate(-50%, 10px); } 15% { opacity: 1; transform: translate(-50%, 0); } 80% { opacity: 1; } 100% { opacity: 0; } }
  @keyframes lrr-blink { 50% { opacity: 0.35; } }

  @media (max-width: 760px) {
    .lrr-times, .lrr-keys { display: none; }
    .lrr-pos strong, .lrr-laps strong { font-size: 28px; }
    .lrr-map { width: 120px; height: 150px; }
    .lrr-standings { display: none; }
    .lrr-speed strong { font-size: 36px; }
    .lrr-nitro { width: 150px; }
    .lrr-center strong { font-size: 30px; }
    .lrr-lights span { width: 26px; height: 26px; }
    .lrr-results h2 { font-size: 26px; }
  }

  /* ================================================================
     RACE v4: tyres, hydration, pit lane, F1 flags
     ================================================================ */
  .lrr-hud--br { bottom: 64px; right: 16px; }
  .pw > .lrr-host { position: fixed !important; }
  .lrr-host { position: fixed; z-index: 60; top: 16px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; }
  .lrr-host button {
    padding: 9px 14px; background: rgba(5, 5, 6, 0.85); border: 1px solid var(--line-hi); color: var(--text);
    font: 800 11px var(--display); letter-spacing: 2px; cursor: pointer;
  }
  .lrr-host button.is-red { border-color: #e10600; color: #ff6b62; }
  .lrr-host button.is-green { border-color: #1fd16b; color: #1fd16b; background: rgba(10, 60, 30, 0.85); }
  .lrr-host button:hover { filter: brightness(1.3); }

  .lrr-tyres {
    width: 210px; padding: 10px 12px; background: rgba(5, 5, 6, 0.8);
    border: 1px solid rgba(255, 255, 255, 0.1); border-right: 3px solid var(--red); backdrop-filter: blur(6px);
  }
  .lrr-tyres-head { display: flex; align-items: center; gap: 8px; }
  .lrr-tyres-head span { font: 700 10px var(--display); letter-spacing: 3px; color: var(--muted); flex: 1; }
  .lrr-tyres-head b {
    width: 26px; height: 26px; border-radius: 50%; border: 3px solid; display: grid; place-items: center;
    font: 900 12px var(--display); background: #111;
  }
  .lrr-tyres-head em { font: 700 11px var(--display); font-style: normal; letter-spacing: 1px; }
  .lrr-tyres-car {
    position: relative; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 58px; margin: 10px 4px 8px;
  }
  .lrr-tyres-body {
    position: absolute; left: 50%; top: 4px; bottom: 4px; width: 38px; transform: translateX(-50%);
    border: 2px solid rgba(255, 255, 255, 0.2); border-radius: 14px 14px 8px 8px; background: rgba(255, 42, 42, 0.12);
  }
  .lrr-tyre { position: relative; height: 54px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: 3px 0; border: 1px solid rgba(255, 255, 255, 0.15); background: #0b0b0d; overflow: hidden; }
  .lrr-tyre i { position: absolute; left: 0; right: 0; bottom: 0; opacity: 0.28; transition: height 0.2s; }
  .lrr-tyre span { position: relative; font: 700 9px var(--display); color: var(--muted); letter-spacing: 1px; }
  .lrr-tyre strong { position: relative; font: 800 14px var(--display); }
  .lrr-tyres-foot { display: flex; justify-content: space-between; font: 700 11px var(--body); letter-spacing: 1px; color: var(--muted); }
  .lrr-temp--cold { color: #5ad1ff; }
  .lrr-temp--ok { color: var(--green); }
  .lrr-temp--hot { color: #ff7a1a; }

  .lrr-hydra { padding: 6px 12px; width: 230px; background: rgba(5, 5, 6, 0.78); border: 1px solid rgba(255, 255, 255, 0.1); }
  .lrr-hydra span { display: flex; justify-content: space-between; font: 700 10px var(--display); letter-spacing: 2px; color: var(--muted); }
  .lrr-hydra b { color: #5ad1ff; }
  .lrr-hydra div { height: 8px; margin: 4px 0 3px; background: rgba(255, 255, 255, 0.08); }
  .lrr-hydra i { display: block; height: 100%; background: linear-gradient(90deg, #1b6fd6, #5ad1ff); transition: width 0.3s; }
  .lrr-hydra small { font-size: 10px; letter-spacing: 1px; color: rgba(255, 255, 255, 0.45); }
  .lrr-hydra.is-low { border-color: #ffb02e; }
  .lrr-hydra.is-low b { color: #ffb02e; }
  .lrr-hydra.is-low i { background: linear-gradient(90deg, #ff7a1a, #ffb02e); }
  .lrr-hydra.is-critical { animation: lrr-blink 0.8s steps(2) infinite; border-color: #ff2a2a; }
  .lrr-dehydrated {
    position: absolute; inset: 0; z-index: 15; pointer-events: none;
    background: radial-gradient(ellipse at center, transparent 45%, rgba(160, 0, 0, 0.45) 100%);
    animation: lrr-pulse 1.4s ease-in-out infinite;
  }
  .lrr-limiter { margin-left: 6px; padding: 2px 6px; background: #ffd400; color: #000; font: 900 10px var(--display); font-style: normal; letter-spacing: 1px; }
  .lrr-pen { color: #ff6b62; margin-left: 6px; }

  .lrr-flag {
    position: absolute; z-index: 26; top: 62px; left: 50%; transform: translateX(-50%);
    display: flex; align-items: center; gap: 12px; padding: 8px 18px 8px 10px;
    background: rgba(5, 5, 6, 0.88); border: 2px solid; pointer-events: none; animation: lr-pop 0.2s ease-out;
  }
  .lrr-flag strong { display: block; font: 900 18px var(--display); letter-spacing: 3px; }
  .lrr-flag small { display: block; font: 600 13px var(--body); letter-spacing: 1px; color: rgba(255, 255, 255, 0.8); }
  .lrr-flag-cloth { width: 46px; height: 32px; animation: lrr-wave 0.6s ease-in-out infinite alternate; transform-origin: left center; border: 1px solid rgba(0, 0, 0, 0.5); }
  .lrr-flag--green { border-color: #1fd16b; } .lrr-flag--green strong { color: #1fd16b; } .lrr-flag--green .lrr-flag-cloth { background: #1fd16b; }
  .lrr-flag--yellow { border-color: #ffd400; } .lrr-flag--yellow strong { color: #ffd400; } .lrr-flag--yellow .lrr-flag-cloth { background: #ffd400; }
  .lrr-flag--yellow { animation: lrr-blink-soft 0.9s ease-in-out infinite; }
  .lrr-flag--red { border-color: #e10600; background: rgba(60, 0, 0, 0.9); } .lrr-flag--red strong { color: #ff4d45; } .lrr-flag--red .lrr-flag-cloth { background: #e10600; }
  .lrr-flag--white { border-color: #f5f5f5; } .lrr-flag--white .lrr-flag-cloth { background: #f5f5f5; }
  .lrr-flag--chequered { border-color: #f5f5f5; }
  .lrr-flag--chequered .lrr-flag-cloth { background: repeating-conic-gradient(#111 0 25%, #f5f5f5 0 50%) 0 0 / 12px 12px; }

  .lrr-pit {
    position: absolute; z-index: 26; left: 50%; bottom: 90px; transform: translateX(-50%);
    min-width: 320px; padding: 12px 18px; text-align: center;
    background: rgba(8, 7, 8, 0.9); border: 2px solid #ffd400;
  }
  .lrr-pit-kicker { font: 800 10px var(--display); letter-spacing: 3px; color: #ffd400; }
  .lrr-pit strong { display: block; margin: 4px 0 8px; font: 900 22px var(--display); letter-spacing: 2px; }
  .lrr-pit small { color: var(--muted); font-size: 12px; }
  .lrr-pit-bar { height: 8px; background: rgba(255, 255, 255, 0.1); margin-bottom: 6px; }
  .lrr-pit-bar i { display: block; height: 100%; background: #ffd400; }
  .lrr-pit-tyres { display: flex; gap: 8px; justify-content: center; }
  .lrr-pit-tyres button {
    width: 84px; padding: 6px 4px; background: #0d0d10; border: 2px solid; border-radius: 6px;
    font: 900 22px var(--display); cursor: pointer; opacity: 0.55;
  }
  .lrr-pit-tyres button small { display: block; font: 700 9px var(--display); letter-spacing: 1px; color: #ccc; }
  .lrr-pit-tyres button.is-on { opacity: 1; box-shadow: 0 0 14px currentColor; }

  .lrr-radio {
    position: absolute; z-index: 26; left: 16px; top: 120px; max-width: 320px; padding: 8px 12px;
    background: rgba(10, 20, 40, 0.9); border-left: 3px solid #5ad1ff; font: 700 14px var(--body); pointer-events: none;
    animation: lr-pop 0.2s ease-out;
  }
  .lrr-flash--penalty { color: #ff4d45; font-size: 28px !important; }
  .lrr-flash--pit { color: #ffd400; }

  .lrr-standings em { display: inline-flex; gap: 5px; align-items: center; }
  .lrr-standings u { text-decoration: none; padding: 0 4px; background: #ffd400; color: #000; font-weight: 900; font-size: 9px; }
  .lrr-standings q { quotes: none; font: 900 10px var(--display); }
  .lr-results li em small { color: var(--muted); font-size: 11px; font-family: var(--body); }
  .lrr-touch-drink { right: 210px; width: 60px !important; height: 60px !important; font-size: 22px !important; background: rgba(42, 140, 255, 0.3) !important; }
  .lrr:has(.lrr-touch) .lrr-hud--br { bottom: auto; top: 280px; transform: scale(0.8); transform-origin: top right; }

  @keyframes lrr-wave { from { transform: skewY(-4deg) scaleX(0.95); } to { transform: skewY(4deg) scaleX(1); } }
  @keyframes lrr-blink-soft { 50% { border-color: rgba(255, 212, 0, 0.3); } }
  @keyframes lrr-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }

  @media (max-width: 760px) {
    .lrr-tyres { width: 170px; }
    .lrr-tyres-car { gap: 6px 44px; }
    .lrr-hydra { width: 150px; }
    .lrr-flag strong { font-size: 13px; }
    .lrr-pit { min-width: 260px; }
  }

  /* ================================================================
     NEON GAUGE HUD (lanHud.tsx)
     ================================================================ */
  .lrr { --neon: #ff3b2f; --neon-soft: rgba(255, 59, 47, 0.45); --cyan: #4fd8ff; }
  .lrr-hud--lc { top: 112px; left: 16px; flex-direction: column; align-items: flex-start; }
  .lrr-hud--tr { top: 16px; right: 16px; flex-direction: column; align-items: flex-end; gap: 12px; }
  .lrr-hud--gauge-l { left: 10px; bottom: 22px; }
  .lrr-hud--gauge-r { right: 10px; bottom: 22px; }
  .lh-gauge { display: block; }
  .lrr-exit { left: 50% !important; right: auto !important; bottom: 10px !important; transform: translateX(-50%); }
  .lrr-pit { bottom: 70px !important; }
  .lrr-grid-keys { font: 600 11px var(--body); letter-spacing: 2px; color: rgba(255, 255, 255, 0.55); }

  /* neon restyle of the classic panels */
  .lrr-pos, .lrr-laps, .lrr-times, .lrr-standings, .lrr-map, .lrr-tyres {
    background: linear-gradient(180deg, rgba(10, 6, 10, 0.55), rgba(10, 6, 10, 0.25)) !important;
    border: 1px solid rgba(255, 59, 47, 0.35) !important;
    box-shadow: 0 0 18px rgba(255, 59, 47, 0.12), inset 0 0 18px rgba(255, 59, 47, 0.06);
    backdrop-filter: blur(3px);
  }
  .lrr-pos, .lrr-laps { border-left: 3px solid var(--neon) !important; }
  .lrr-pos strong, .lrr-laps strong { text-shadow: 0 0 14px var(--neon-soft); }
  .lrr-map { width: 170px; height: 200px; }
  .lrr-standings { min-width: 170px; }
  .lrr-tyres { border-right: 3px solid var(--neon) !important; }

  .lh-gauge { width: 300px; height: 250px; overflow: visible; filter: drop-shadow(0 0 10px rgba(255, 59, 47, 0.35)); }
  .lh-gauge text { font-family: var(--display); text-anchor: middle; fill: #fff; }
  .lh-ring-outer { fill: none; stroke: rgba(255, 59, 47, 0.55); stroke-width: 1.5; }
  .lh-ring { stroke: rgba(255, 59, 47, 0.25); stroke-width: 1; }
  .lh-track { fill: none; stroke: rgba(255, 255, 255, 0.08); stroke-width: 7; }
  .lh-track--thick { stroke-width: 11; }
  .lh-fill { fill: none; stroke-width: 7; stroke-linecap: butt; filter: drop-shadow(0 0 5px #ff4a1f); }
  .lh-fill--thick { stroke-width: 11; }
  .lh-redline { fill: none; stroke: rgba(255, 31, 61, 0.35); stroke-width: 3; }
  .lh-redline.is-on { stroke: #ff1f3d; filter: drop-shadow(0 0 6px #ff1f3d); animation: lh-flick 0.12s steps(2) infinite; }
  .lh-tick { stroke: rgba(255, 255, 255, 0.35); stroke-width: 1; }
  .lh-tick.is-major { stroke: rgba(255, 255, 255, 0.85); stroke-width: 2; }
  .lh-tick.is-hot { stroke: #ff3b3b; }
  .lh-tick-label { font-size: 10px; font-weight: 700; fill: rgba(255, 255, 255, 0.75) !important; }
  .lh-tick-label.is-hot { fill: #ff5a4a !important; }
  .lh-needle { stroke: #ffd2a0; stroke-width: 2.5; stroke-linecap: round; filter: drop-shadow(0 0 4px #ff8a1f); }
  .lh-hub { fill: rgba(10, 6, 8, 0.92); stroke: rgba(255, 138, 31, 0.8); stroke-width: 1.5; }
  .lh-gear { font-size: 30px; font-weight: 900; fill: #ffb347 !important; filter: drop-shadow(0 0 6px #ff8a1f); }
  .lh-gear-side { font-size: 13px; font-weight: 700; fill: rgba(255, 255, 255, 0.35) !important; }
  .lh-caption { font-size: 7px; font-weight: 700; letter-spacing: 2px; fill: rgba(255, 255, 255, 0.55) !important; }
  .lh-small { font-size: 11px; font-weight: 700; fill: rgba(255, 255, 255, 0.85) !important; }

  .lh-core-ring { fill: rgba(8, 5, 8, 0.85); stroke: rgba(255, 59, 47, 0.7); stroke-width: 2; }
  .lh-core-ring--inner { fill: none; stroke: rgba(255, 255, 255, 0.15); stroke-width: 1; }
  .lh-speed { font-size: 34px; font-weight: 900; filter: drop-shadow(0 0 8px rgba(255, 255, 255, 0.5)); }

  .lh-arc-frame { fill: none; stroke: rgba(255, 255, 255, 0.12); stroke-width: 1; }
  .lh-seg { fill: none; stroke: rgba(255, 255, 255, 0.08); stroke-width: 9; transition: stroke 0.15s; }
  .lh-side--nitro .lh-seg.is-on { stroke: #2a8cff; filter: drop-shadow(0 0 4px #2a8cff); }
  .lh-side--nitro .lh-seg.is-on.is-boost { stroke: #9fe6ff; filter: drop-shadow(0 0 8px #5ad1ff); }
  .lh-side--hydra .lh-seg.is-on { stroke: var(--cyan); filter: drop-shadow(0 0 4px var(--cyan)); }
  .lh-seg.is-on.is-warn { stroke: #ffb02e !important; filter: drop-shadow(0 0 5px #ffb02e) !important; animation: lh-flick 0.6s steps(2) infinite; }
  .lh-side-label { font-size: 9px; font-weight: 800; letter-spacing: 1px; }
  .lh-side-label--nitro { fill: #5ad1ff !important; }
  .lh-side-value { font-size: 11px; font-weight: 800; fill: var(--cyan) !important; }
  .lh-drive-box { fill: rgba(8, 5, 8, 0.85); stroke: var(--cyan); stroke-width: 1.5; filter: drop-shadow(0 0 4px var(--cyan)); }
  .lh-drive-box.is-pit { stroke: #ffd400; filter: drop-shadow(0 0 6px #ffd400); }
  .lh-drive { font-size: 13px; font-weight: 900; fill: var(--cyan) !important; }

  /* objective list (top-right) */
  .lh-obj { min-width: 260px; max-width: 320px; text-align: left; pointer-events: none; }
  .lh-obj-title {
    display: block; margin-bottom: 6px; font: 700 15px var(--body); letter-spacing: 1px;
    color: #ff4a3d; text-shadow: 0 0 10px rgba(255, 74, 61, 0.6);
  }
  .lh-obj ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
  .lh-obj-item { display: flex; align-items: center; gap: 8px; font: 600 14px var(--body); color: #f1e3c4; text-shadow: 0 1px 3px #000; animation: lr-pop 0.2s ease-out; }
  .lh-obj-item i { font-style: normal; font-size: 11px; width: 14px; text-align: center; }
  .lh-obj-item--done { color: rgba(255, 255, 255, 0.4); }
  .lh-obj-item--done span { text-decoration: line-through; }
  .lh-obj-item--done i { color: rgba(255, 255, 255, 0.4); }
  .lh-obj-item--active i { color: #ffcc33; }
  .lh-obj-item--warn { color: #ffd76a; }
  .lh-obj-item--warn i { color: #ffb02e; animation: lh-flick 0.8s steps(2) infinite; }
  .lh-obj-item--danger { color: #ff7a70; }
  .lh-obj-item--danger i { color: #ff2a2a; }
  .lh-obj-item--info i { color: var(--cyan); }

  @keyframes lh-flick { 50% { opacity: 0.45; } }

  @media (max-width: 1100px) {
    .lh-gauge { width: 240px; height: 200px; }
  }
  @media (max-width: 760px) {
    .lh-gauge { width: 170px; height: 142px; }
    .lrr-hud--lc { top: 96px; }
    .lh-obj { min-width: 0; max-width: 200px; }
    .lh-obj-item { font-size: 12px; }
    .lrr-tyres { display: none; }
  }
  /* phones: gauges sit above the touch buttons */
  .lrr:has(.lrr-touch) .lrr-hud--gauge-l,
  .lrr:has(.lrr-touch) .lrr-hud--gauge-r { bottom: 120px; transform: scale(0.75); transform-origin: bottom center; }

  /* ================================================================
     v6 REALISM: instrument finish, speed FX, tools
     ================================================================ */
  .lh-gauge { filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.7)); }
  .lh-gauge--rpm { height: 292px; }
  .lh-bezel { fill: none; stroke: url(#lh-bezel); stroke-width: 6; }
  .lh-ring { stroke: rgba(0, 0, 0, 0.6); stroke-width: 2; fill-opacity: 0.6; }
  .lh-ring-outer { display: none; }
  .lh-fill { filter: none; }
  .lh-track { stroke: rgba(255, 255, 255, 0.07); }
  .lh-tick.is-major { stroke: #f2f2f2; }
  .lh-tick-label { font-size: 9px; fill: #e9e9e9 !important; }
  .lh-needle { stroke: #ff2a1a; stroke-width: 3; filter: drop-shadow(0 0 2px rgba(255, 40, 20, 0.7)); }
  .lh-hub { fill: #0b0b0d; stroke: #5b5f66; stroke-width: 2; }
  .lh-gear { fill: #ffffff !important; filter: none; font-size: 32px; }
  .lh-speed { filter: none; font-family: "Orbitron", ui-monospace, monospace; }
  .lh-core-ring { fill: #0a0a0c; stroke: #3c3f45; stroke-width: 2.5; }
  .lh-fill--thick { opacity: 0.92; }
  .lh-led-bar { fill: #0b0b0d; stroke: #3c3f45; stroke-width: 1.5; }
  .lh-led { fill: #1b1c20; stroke: #000; stroke-width: 0.6; }
  .lh-led--g.is-on { fill: #2bff6a; filter: drop-shadow(0 0 3px #2bff6a); }
  .lh-led--r.is-on { fill: #ff2a2a; filter: drop-shadow(0 0 3px #ff2a2a); }
  .lh-led--b.is-on { fill: #3d8bff; filter: drop-shadow(0 0 3px #3d8bff); }
  .lh-led--max.is-on { fill: #3d8bff !important; filter: drop-shadow(0 0 6px #3d8bff) !important; }
  .lh-side--nitro .lh-seg.is-on { filter: none; }
  .lh-side--hydra .lh-seg.is-on { filter: none; }

  .lrr-pos, .lrr-laps, .lrr-times, .lrr-standings, .lrr-map, .lrr-tyres {
    background: linear-gradient(180deg, rgba(14, 15, 18, 0.82), rgba(8, 9, 11, 0.7)) !important;
    border: 1px solid rgba(255, 255, 255, 0.1) !important;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45) !important;
  }
  .lrr-pos, .lrr-laps { border-left: 3px solid #e10600 !important; }
  .lrr-pos strong, .lrr-laps strong { text-shadow: none; }
  .lrr-tyres { border-right: 3px solid #e10600 !important; }
  .lh-obj-title { text-shadow: 0 1px 2px #000; }

  .lrr-vignette {
    position: absolute; inset: 0; z-index: 12; pointer-events: none;
    background: radial-gradient(ellipse at center, transparent 55%, rgba(0, 0, 0, 0.45) 100%);
  }
  .lrr-streaks {
    position: absolute; inset: -5%; z-index: 13; pointer-events: none; opacity: 0;
    background:
      repeating-conic-gradient(from 0deg at 50% 46%, rgba(255, 255, 255, 0.16) 0deg 0.35deg, transparent 0.35deg 3.1deg);
    -webkit-mask-image: radial-gradient(ellipse at 50% 46%, transparent 32%, #000 72%);
    mask-image: radial-gradient(ellipse at 50% 46%, transparent 32%, #000 72%);
  }
  .lrr-hitflash {
    position: absolute; inset: 0; z-index: 14; pointer-events: none; opacity: 0;
    background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.08) 30%, rgba(255, 40, 20, 0.45) 100%);
  }
  .pw > .lrr-tools, .lrr-tools { position: absolute; z-index: 30; bottom: 10px; left: calc(50% + 90px); display: flex; gap: 6px; }
  .lrr-tools button {
    padding: 7px 10px; background: rgba(8, 9, 11, 0.8); border: 1px solid rgba(255, 255, 255, 0.15);
    color: #ddd; font: 700 10px var(--display); letter-spacing: 1.5px; cursor: pointer;
  }
  .lrr-tools button:hover { border-color: #e10600; color: #fff; }
  @media (max-width: 760px) { .lrr-tools { left: auto; right: 10px; bottom: auto; top: 64px; } }

  /* ================================================================
     GARAGE
     ================================================================ */
  .lr-tabs { grid-template-columns: repeat(5, 1fr) !important; }
  .lr-tabs button { font-size: 9.5px !important; letter-spacing: 1px !important; }
  .lr-garage .pw-hint { margin-top: 0; }
  .lr-cars { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .lr-car {
    width: 100%; text-align: left; padding: 10px 12px; cursor: pointer;
    background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); color: var(--text);
    font-family: var(--body); display: grid; grid-template-columns: 1fr; gap: 3px; transition: border-color 0.15s, background 0.15s;
  }
  .lr-car:hover:not(:disabled) { border-color: var(--line-hi); background: rgba(255, 42, 42, 0.06); }
  .lr-car.is-on { border-color: var(--red); background: rgba(255, 42, 42, 0.12); box-shadow: inset 3px 0 0 var(--red); }
  .lr-car:disabled { opacity: 0.55; cursor: not-allowed; }
  .lr-car-name { display: flex; justify-content: space-between; align-items: center; font: 800 14px var(--display); letter-spacing: 1.5px; }
  .lr-car-name em { font-style: normal; font: 700 9px var(--display); color: var(--green); letter-spacing: 2px; }
  .lr-car small { color: var(--muted); font-size: 13px; margin-bottom: 4px; }
  .lr-car-bar { display: grid; grid-template-columns: 70px 1fr; align-items: center; gap: 8px; }
  .lr-car-bar span { font: 700 9px var(--display); letter-spacing: 1.5px; color: var(--muted); }
  .lr-car-bar div { display: flex; gap: 3px; }
  .lr-car-bar i { flex: 1; height: 5px; background: rgba(255, 255, 255, 0.08); }
  .lr-car-bar i.is-on { background: linear-gradient(90deg, var(--red-deep), var(--red)); }
  .lr-driver-car { display: block; font-size: 10px; color: var(--muted); letter-spacing: 1px; }
`;

export const lanStyles = pwStyles + lobbyStyles;
