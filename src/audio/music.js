// Plays public/music.mp3 on a loop.
let audio = null

export function setMusic(on) {
  if (!audio) {
    audio = new Audio(import.meta.env.BASE_URL + 'music.mp3')
    audio.loop = true
    audio.volume = 0.7
  }
  if (on) audio.play().catch((e) => console.warn('music.mp3 tidak bisa diputar:', e))
  else audio.pause()
}
