// Doorbell Talk Card: live view with a push-to-talk button. Hold to speak, release to listen.
// The picture comes from the WebRTC Camera card, the microphone uses its own connection.
// https://github.com/eisi484/doorbell-talk-card
const TEXTS = {
  en: {
    idle: 'Hold to talk', connecting: 'Connecting …', talking: 'Speak now',
    https: 'The microphone only works over https.',
    denied: 'Microphone access is blocked. Please allow it in the settings.',
    nomic: 'The microphone could not be opened.',
    timeout: 'No connection to the doorbell. Please try again.',
    lost: 'The talk connection was lost.',
    refused: 'The doorbell is not accepting a call right now.',
    noha: 'No connection to Home Assistant.',
    failed: 'The talk connection could not be set up.',
  },
  de: {
    idle: 'Gegensprechen (halten)', connecting: 'Verbinde …', talking: 'Jetzt sprechen',
    https: 'Das Mikrofon geht nur über die https-Adresse.',
    denied: 'Das Mikrofon ist nicht erlaubt. Bitte in den Einstellungen freigeben.',
    nomic: 'Das Mikrofon lässt sich nicht öffnen.',
    timeout: 'Keine Verbindung zur Klingel. Bitte noch einmal versuchen.',
    lost: 'Die Sprechverbindung ist abgebrochen.',
    refused: 'Die Klingel nimmt gerade kein Gespräch an.',
    noha: 'Keine Verbindung zu Home Assistant.',
    failed: 'Die Sprechverbindung ließ sich nicht aufbauen.',
  },
};

class DoorbellTalkCard extends HTMLElement {
  setConfig(config) {
    if (!config.url) throw new Error('Missing `url`');
    this._config = {linger: 10, ...config};
    if (!this.shadowRoot) this._build();
    this._createCamera();
  }

  set hass(hass) {
    const language = this._hass && this._hass.language;
    this._hass = hass;
    if (this._camera) this._camera.hass = hass;
    if (this._button && hass && hass.language !== language) this._render();
  }

  get _texts() {
    const language = (this._hass && this._hass.language) || navigator.language || 'en';
    return TEXTS[language.split('-')[0]] || TEXTS.en;
  }

  static getStubConfig() { return {url: ''}; }
  getCardSize() { return 7; }
  getGridOptions() { return {columns: 12, rows: 'auto'}; }

  _build() {
    this.attachShadow({mode: 'open'}).innerHTML = `
      <style>
        :host { display: block; }
        button {
          display: flex; align-items: center; justify-content: center; gap: 12px;
          box-sizing: border-box; width: 100%; min-height: 72px; margin-top: 8px; padding: 12px;
          border: 0; border-radius: var(--ha-card-border-radius, 12px);
          background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff);
          font: inherit; font-size: 18px; font-weight: 500; cursor: pointer;
          touch-action: none; user-select: none; -webkit-user-select: none;
          -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;
        }
        button:focus-visible { outline: 3px solid var(--primary-text-color, #000); outline-offset: 2px; }
        button[data-state=connecting] { background: var(--warning-color, #ffa600); color: #000; }
        button[data-state=talking] { background: var(--error-color, #db4437); color: #fff; }
        button * { pointer-events: none; }
        #msg { margin: 8px 4px 0; color: var(--error-color, #db4437); }
        #msg:empty { display: none; }
      </style>
      <div id="cam"></div>
      <button type="button" data-state="idle"><ha-icon icon="mdi:microphone"></ha-icon><span></span></button>
      <div id="msg" role="alert"></div>`;
    this._button = this.shadowRoot.querySelector('button');
    this._msg = this.shadowRoot.querySelector('#msg');
    const b = this._button;
    b.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      try { b.setPointerCapture(ev.pointerId); } catch (e) { /* not essential */ }
      this._press();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) {
      b.addEventListener(type, () => this._release());
    }
    b.addEventListener('contextmenu', ev => ev.preventDefault());
    b.addEventListener('keydown', ev => {
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      ev.preventDefault();
      if (!ev.repeat) this._press();
    });
    b.addEventListener('keyup', ev => {
      if (ev.key === ' ' || ev.key === 'Enter') this._release();
    });
    this._onHidden = () => { if (document.hidden) this._stop(); };
    this._onBlur = () => this._release();
    this._render();
  }

  async _createCamera() {
    const {url} = this._config;
    const helpers = await window.loadCardHelpers();
    if (url !== this._config.url) return;
    const camera = helpers.createCardElement({
      type: 'custom:webrtc-camera', ui: true, url, mode: 'mse', media: 'video,audio',
    });
    if (this._hass) camera.hass = this._hass;
    this._camera = camera;
    this.shadowRoot.querySelector('#cam').replaceChildren(camera);
  }

  connectedCallback() {
    document.addEventListener('visibilitychange', this._onHidden);
    window.addEventListener('blur', this._onBlur);
  }

  disconnectedCallback() {
    document.removeEventListener('visibilitychange', this._onHidden);
    window.removeEventListener('blur', this._onBlur);
    this._stop();
  }

  _render() {
    const ready = this._session && this._session.ready;
    const state = !this._held ? 'idle' : ready ? 'talking' : 'connecting';
    if (state === 'talking' && this._button.dataset.state !== 'talking' && navigator.vibrate) navigator.vibrate(40);
    this._button.dataset.state = state;
    this._button.querySelector('span').textContent = this._texts[state];
    // Mute the door while talking to avoid feedback (iOS ignores the volume).
    const video = this._camera && this._camera.video;
    if (video) video.volume = state === 'talking' ? 0 : 1;
  }

  _press() {
    if (this._held) return;
    this._held = true;
    this._msg.textContent = '';
    clearTimeout(this._lingerTimer);
    if (!this._session) this._start();
    this._apply();
  }

  _release() {
    if (!this._held) return;
    this._held = false;
    this._apply();
    // Stay connected but muted for a moment, so the next press works at once.
    clearTimeout(this._lingerTimer);
    this._lingerTimer = setTimeout(() => this._stop(), this._config.linger * 1000);
  }

  _apply() {
    const s = this._session;
    if (s && s.track) s.track.enabled = !!this._held;
    this._render();
  }

  _stop(message) {
    clearTimeout(this._lingerTimer);
    const s = this._session;
    this._session = null;
    this._held = false;
    if (s) {
      clearTimeout(s.timeout);
      if (s.track) s.track.stop();
      if (s.pc) s.pc.close();
      if (s.ws) s.ws.close();
    }
    if (message) this._msg.textContent = message;
    this._render();
  }

  async _start() {
    const s = this._session = {ready: false};
    const alive = () => this._session === s;
    const fail = message => { if (alive()) this._stop(message); };
    try {
      if (!navigator.mediaDevices) return fail(this._texts.https);
      let media;
      try {
        media = await navigator.mediaDevices.getUserMedia({
          audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true},
        });
      } catch (e) {
        return fail(e.name === 'NotAllowedError'
          ? this._texts.denied
          : this._texts.nomic);
      }
      const [track] = media.getAudioTracks();
      if (!alive()) return track.stop();
      s.track = track;
      this._apply();
      s.timeout = setTimeout(() => fail(this._texts.timeout), 20000);

      const path = '/api/webrtc/ws?' + new URLSearchParams({url: this._config.url});
      const signed = await this._hass.callWS({type: 'auth/sign_path', path});
      if (!alive()) return;
      const signature = signed.path.match(/[?&]((authSig|embed)=[^&]*)$/)[1];
      const ws = s.ws = new WebSocket('ws' + this._hass.hassUrl(path + '&' + signature).substring(4));
      const pc = s.pc = new RTCPeerConnection({
        bundlePolicy: 'max-bundle',
        iceServers: [{urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302']}],
      });
      const send = value => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(value)); };

      pc.addEventListener('icecandidate', ev => send({
        type: 'webrtc/candidate', value: ev.candidate ? ev.candidate.toJSON().candidate : '',
      }));
      pc.addEventListener('connectionstatechange', () => {
        if (!alive()) return;
        if (pc.connectionState === 'connected') {
          clearTimeout(s.timeout);
          s.ready = true;
          this._render();
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          fail(this._texts.lost);
        }
      });
      ws.addEventListener('message', ev => {
        if (typeof ev.data !== 'string' || !alive()) return;
        const msg = JSON.parse(ev.data);
        if (msg.type === 'webrtc/candidate') {
          pc.addIceCandidate({candidate: msg.value, sdpMid: '0'}).catch(e => console.warn(e));
        } else if (msg.type === 'webrtc/answer') {
          pc.setRemoteDescription({type: 'answer', sdp: msg.value}).catch(e => console.warn(e));
        } else if (msg.type === 'error') {
          console.warn('doorbell-talk-card', msg.value);
          fail(this._texts.refused);
        }
      });
      ws.addEventListener('close', () => {
        if (!s.ready) fail(this._texts.noha);
      });
      ws.addEventListener('open', async () => {
        try {
          pc.addTransceiver(track, {direction: 'sendonly'});
          await pc.setLocalDescription(await pc.createOffer());
          send({type: 'webrtc/offer', value: pc.localDescription.sdp});
        } catch (e) {
          console.warn(e);
          fail(this._texts.failed);
        }
      });
    } catch (e) {
      console.warn(e);
      fail(this._texts.failed);
    }
  }
}

if (!customElements.get('doorbell-talk-card')) customElements.define('doorbell-talk-card', DoorbellTalkCard);

window.customCards = window.customCards || [];
if (!window.customCards.some(card => card.type === 'doorbell-talk-card')) {
  window.customCards.push({
    type: 'doorbell-talk-card',
    name: 'Doorbell Talk Card',
    description: 'Live view with a push-to-talk button',
    documentationURL: 'https://github.com/eisi484/doorbell-talk-card',
  });
}
