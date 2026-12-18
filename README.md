# Doorbell Talk Card

A Home Assistant dashboard card with a live view and a **push-to-talk button**: hold it to speak at the door, release it to just listen.

- Opens with picture and sound; the microphone stays off until you press the button.
- The picture keeps running while you talk, because the microphone uses its own connection.
- The door's sound is muted while you talk, to avoid feedback (not on iOS, which doesn't let pages set the volume).
- After you release the button, the connection stays open but muted for 10 seconds, so the next press works at once.
- English and German, following your Home Assistant language.

## Requirements

- [WebRTC Camera](https://github.com/AlexxIT/WebRTC) (it shows the picture and connects to go2rtc)
- A go2rtc stream that has sound and **two-way audio**
- Home Assistant opened over **https**; browsers block the microphone otherwise

Tested with an Aqara G410 doorbell, set up with [Aqara Camera 2-way Audio](https://github.com/absent42/Aqara-Camera-2-Way-Audio), on Home Assistant 2026.12 with WebRTC Camera 3.7.1. Other cameras with two-way audio in go2rtc should work, but are untested.

## Installation

**Marketplace or HACS:** add `https://github.com/eisi484/doorbell-talk-card` as a custom repository (HACS category: Dashboard) and install it.

**Manually:** copy `doorbell-talk-card.js` to `/config/www/` and add `/local/doorbell-talk-card.js` as a dashboard resource of type *JavaScript module*.

Then reload the page, or reset the frontend cache in the app.

## Configuration

```yaml
type: custom:doorbell-talk-card
url: my_doorbell
```

| Option | Default | Description |
|---|---|---|
| `url` | required | Name of the go2rtc stream |
| `linger` | `10` | Seconds the muted connection stays open after you release the button |

## Talking from outside your home

The picture goes through Home Assistant, but the microphone needs a WebRTC connection to go2rtc. If that fails on mobile data, either forward port 8555 or add a TURN server to `go2rtc.yaml`:

```yaml
webrtc:
  ice_servers:
    - urls: ["stun:stun.l.google.com:19302"]
    - urls: ["turn:turn.example.com:3478"]
      username: "USER"
      credential: "PASSWORD"
```

Restart Home Assistant afterwards.

## Troubleshooting

- **"The microphone only works over https."** Open Home Assistant through its https address, in the app too.
- **The button stays on "Connecting …"** Check the WebRTC connection, see above.
- **"The doorbell is not accepting a call right now."** go2rtc refused the connection. Check that the stream name is right and that the stream has two-way audio.

## Deutsch

Karte mit Live-Bild und Knopf zum Gegensprechen: halten zum Sprechen, loslassen zum Zuhören. Sie braucht die Integration WebRTC Camera, einen go2rtc-Stream mit Zwei-Wege-Audio und Home Assistant über https. Die Texte erscheinen auf Deutsch, wenn Home Assistant auf Deutsch eingestellt ist.

## License

[MIT](LICENSE)
