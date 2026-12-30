const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export function createPlayer(root, icon) {
  const find = (selector) => root.querySelector(selector)
  const video = find('video')
  video.controls = false
  root.insertAdjacentHTML(
    'beforeend',
    `
    <button class="play-clip">${icon('play')}</button>
    <div class="transport">
      <input class="seek" type="range" min="0" max="1" value="0" step="0.1" aria-label="Позиция видео" disabled>
      <div class="tools">
        <button class="toggle"></button>
        <span class="clock"></span>
        <button class="sound"></button>
        <input class="volume" type="range" min="0" max="1" value="1" step="0.05" aria-label="Громкость">
        <button class="expand"></button>
      </div>
    </div>
    <div class="media-error" role="status" hidden></div>`,
  )
  const overlay = find('.play-clip')
  const toggle = find('.toggle')
  const sound = find('.sound')
  const volume = find('.volume')
  const seek = find('.seek')
  const expand = find('.expand')
  const error = find('.media-error')
  const time = find('.clock')
  let idle, durationLabel, title

  function button(el, name, label) {
    el.innerHTML = icon(name)
    el.title = label
    el.setAttribute('aria-label', label)
  }
  function reveal() {
    clearTimeout(idle)
    root.classList.remove('idle')
    if (!video.paused) idle = setTimeout(() => root.classList.add('idle'), 2600)
  }
  function syncPlay() {
    const paused = video.paused
    const action = video.ended ? 'Повторить' : paused ? 'Смотреть' : 'Пауза'
    button(toggle, video.ended ? 'restart' : paused ? 'play' : 'pause', action)
    overlay.setAttribute('aria-label', `${action}: ${title}`)
    root.classList.toggle('playing', !paused)
    if (paused) root.classList.remove('loading')
    reveal()
  }
  function progress() {
    const ready = Number.isFinite(video.duration) && video.duration > 0
    const now = ready ? video.currentTime : 0
    const end = ready ? clock(Math.round(video.duration)) : durationLabel
    seek.disabled = !ready
    seek.max = ready ? video.duration : 1
    seek.value = now
    seek.style.setProperty('--fill', `${(100 * now) / seek.max}%`)
    seek.setAttribute('aria-valuetext', `${clock(now)} из ${end}`)
    time.textContent = `${clock(now)} / ${end}`
  }
  function syncSound() {
    const silent = video.muted || video.volume === 0
    button(sound, silent ? 'volume-cross' : 'volume-loud', silent ? 'Включить звук' : 'Выключить звук')
    volume.value = silent ? 0 : video.volume
    volume.style.setProperty('--fill', `${volume.value * 100}%`)
  }
  function syncSize() {
    const full = document.fullscreenElement === root
    button(expand, full ? 'quit-full-screen' : 'full-screen', full ? 'Свернуть' : 'На весь экран')
    reveal()
  }
  function failed() {
    root.classList.remove('loading')
    error.hidden = false
    syncPlay()
  }
  function play() {
    if (video.error) video.load()
    error.hidden = true
    video.play().catch((e) => {
      if (e.name !== 'AbortError') failed()
    })
  }
  function togglePlay() {
    if (video.paused) play()
    else video.pause()
  }
  toggle.onclick = togglePlay
  overlay.onclick = togglePlay
  sound.onclick = () => {
    video.muted = !(video.muted || video.volume === 0)
    if (!video.volume) video.volume = 1
  }
  seek.oninput = () => {
    video.currentTime = +seek.value
    progress()
  }
  volume.oninput = () => {
    video.volume = +volume.value
    video.muted = video.volume === 0
  }
  expand.hidden = !((document.fullscreenEnabled && root.requestFullscreen) || video.webkitEnterFullscreen)
  expand.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.fullscreenEnabled && root.requestFullscreen) await root.requestFullscreen()
      else video.webkitEnterFullscreen()
    } catch {
      expand.hidden = true
    }
  }
  root.onfullscreenchange = syncSize
  root.onpointermove = root.onpointerdown = root.onfocusin = reveal
  root.onkeydown = (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    reveal()
    const key = event.key.toLowerCase()
    if (key === 'm') sound.click()
    else if (key === 'f' && !expand.hidden) expand.click()
    else if (key === 'k') togglePlay()
    else if (
      event.target.tagName !== 'INPUT' &&
      ['arrowright', 'arrowleft'].includes(key) &&
      !seek.disabled
    ) {
      video.currentTime = Math.max(
        0,
        Math.min(video.duration, video.currentTime + (key === 'arrowright' ? 5 : -5)),
      )
    } else return
    event.preventDefault()
    event.stopPropagation()
  }
  video.onplay = video.onpause = video.onended = syncPlay
  video.onwaiting = () => root.classList.add('loading')
  video.onplaying = () => root.classList.remove('loading')
  video.onvolumechange = syncSound
  video.ontimeupdate = video.ondurationchange = video.onloadedmetadata = progress
  video.onerror = failed
  syncSound()
  syncSize()
  return {
    play,
    load(clip, path) {
      video.pause()
      title = clip.title
      durationLabel = clip.time
      video.setAttribute('aria-label', title)
      video.poster = `${path}.webp`
      video.src = `${path}.mp4`
      // Setting src already resets the element. load() would override preload="none".
      error.innerHTML = `Видео не загрузилось. <a target="_blank" rel="noopener" href="https://t.me/mhcgranit/${clip.post}">Открыть в Telegram</a>`
      error.hidden = true
      syncPlay()
      progress()
    },
    destroy() {
      video.pause()
      clearTimeout(idle)
      video.onerror = null
      video.removeAttribute('src')
      video.load()
    },
  }
}
