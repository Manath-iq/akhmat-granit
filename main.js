import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import schedule from './schedule.json'
import players from './team.json'

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => document.querySelectorAll(selector)
const media = `${import.meta.env.BASE_URL}media/`
const icon = (name) => `<svg aria-hidden="true"><use href="${media}icons.svg#${name}"/></svg>`
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const { teams, games } = schedule
const homeId = 549
const matchUrl = (game) => `https://rhl.fhr.ru/matchcenter/1432/${game.id}/`
const playerUrl = (player) => `https://rhl.fhr.ru/players/${player.id}/`
const dateText = (game, month = 'long') =>
  new Date(game.date).toLocaleDateString('ru-RU', { day: 'numeric', month, timeZone: 'Europe/Moscow' })
const timeText = (game) => game.date.slice(11, 16)
const fixture = $('.fixture')
const dialog = $('dialog')
const body = $('.dialog-body')
const menu = $('.menu-toggle')
let lenis

function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open))
  menu.innerHTML = icon(open ? 'close-circle' : 'hamburger-menu')
  $('nav').classList.toggle('open', open)
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') === 'false')
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target) && $('nav').classList.contains('open')) toggleMenu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('nav').classList.contains('open')) {
    toggleMenu(false)
    menu.focus()
  }
})

function show(title, html) {
  $('#dialog-title').textContent = title
  body.innerHTML = html
  lenis?.stop()
  dialog.showModal()
  dialog.scrollTop = 0
  if (!reduced.matches)
    gsap.fromTo(dialog, { y: 18, opacity: 0.2 }, { y: 0, opacity: 1, duration: 0.28, ease: 'power3.out' })
}
dialog.onclose = () => lenis?.start()
$('.dialog-head button').onclick = () => dialog.close()
dialog.onclick = (e) => {
  const box = dialog.getBoundingClientRect()
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
    if (e.target === dialog) dialog.close()
  }
}

function side(id) {
  const { name, place } = teams[id]
  return `<span class="side"><img src="${media}${id}.png" alt=""><span><b>${name}</b><small>${place}</small></span></span>`
}
function nextIndex() {
  return games.findIndex((game) => Date.parse(game.date) > Date.now())
}
let selected = Math.max(0, nextIndex())
function renderMatch(step = 0) {
  const first = nextIndex()
  const start = first < 0 ? 0 : first
  const count = games.length - start
  selected = start + ((Math.max(0, selected - start) + step + count) % count)
  const game = games[selected]
  const title =
    first < 0
      ? 'Архив сезона'
      : first === selected
        ? 'Ближайший матч'
        : game.home === homeId
          ? 'Домашний матч'
          : 'Выездной матч'
  fixture.href = matchUrl(game)
  fixture.target = '_blank'
  fixture.rel = 'noopener'
  fixture.innerHTML = `<span class="match-info"><span class="match-label">${title}</span>
    <strong>${dateText(game)}<i></i>${timeText(game)} <small>МСК</small></strong>
    <span class="arena">${icon('map-point')} ${game.city}, ${game.arena}</span></span>
    <span class="rivals">${side(game.home)}<span class="vs">VS</span>${side(game.away)}</span>`
  $('.controls').hidden = count < 2
  if (step && !reduced.matches)
    gsap.from(fixture.children, {
      x: step * 18,
      opacity: 0.3,
      duration: 0.32,
      stagger: 0.035,
      ease: 'power3.out',
    })
}
renderMatch()
$$('[data-step]').forEach((button) => (button.onclick = () => renderMatch(Number(button.dataset.step))))
let touch
fixture.addEventListener(
  'touchstart',
  (e) => {
    touch = e.touches[0]
  },
  { passive: true },
)
fixture.addEventListener('touchend', (e) => {
  if (!touch) return
  const delta = e.changedTouches[0].clientX - touch.clientX
  if (Math.abs(delta) > 50 && Math.abs(e.changedTouches[0].clientY - touch.clientY) < 40)
    renderMatch(-Math.sign(delta))
  touch = null
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderMatch()
})

function downloadGame(game) {
  const stamp = (date) => new Date(date).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const data = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Akhmat-Granit Fans//Hockey//RU',
    'BEGIN:VEVENT',
    `UID:${game.id}@manath-iq.github.io`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(game.date)}`,
    'DURATION:PT2H30M',
    `SUMMARY:${teams[game.home].name} — ${teams[game.away].name}`,
    `LOCATION:${game.city}\\, ${game.arena}`,
    `URL:${matchUrl(game)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  const link = document.createElement('a')
  link.download = `akhmat-${game.date.slice(0, 10)}.ics`
  link.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function listGames(filter) {
  const rows = games.filter((game) => filter === 'all' || game[filter] === homeId)
  $('.events').innerHTML = rows
    .map((game) => {
      const home = game.home === homeId
      const rival = home ? game.away : game.home
      const date = dateText(game, 'short')
      return `<div class="event">
      <time datetime="${game.date}">${date}<small>${timeText(game)}</small></time>
      <img src="${media}${rival}.png" alt="">
      <div><b>${teams[rival].name}</b><small>${home ? 'Дома' : 'Выезд'} · ${game.city}, ${game.arena}</small></div>
      <div class="event-actions">
        ${Date.parse(game.date) > Date.now() ? `<button data-save="${game.id}" title="Добавить в календарь" aria-label="Добавить в календарь на ${date}">${icon('calendar-plus')}</button>` : ''}
        <a href="${matchUrl(game)}" target="_blank" rel="noopener" title="Матч на сайте РХЛ" aria-label="Матч ${date} на сайте РХЛ">${icon('arrow-right-up')}</a>
      </div></div>`
    })
    .join('')
  $$('[data-save]').forEach(
    (button) => (button.onclick = () => downloadGame(games.find((game) => game.id === +button.dataset.save))),
  )
  $$('[data-filter]').forEach((button) =>
    button.setAttribute('aria-pressed', String(filter === button.dataset.filter)),
  )
}
$$('[data-calendar]').forEach(
  (link) =>
    (link.onclick = (e) => {
      e.preventDefault()
      show(
        'Календарь матчей',
        `<p>РХЛ · Январь — март 2027 · Время московское<br>Расписание на 30.12.2026. Сверяйте изменения <a class="source" style="margin:0" href="https://rhl.fhr.ru/teams/74/calendar/" target="_blank" rel="noopener">на сайте лиги</a>.</p>
    <div class="filters"><button data-filter="all">Все матчи</button><button data-filter="home">Дома</button><button data-filter="away">На выезде</button></div><div class="events"></div>`,
      )
      listGames('all')
      $$('[data-filter]').forEach((button) => (button.onclick = () => listGames(button.dataset.filter)))
    }),
)

$('[data-roster]').onclick = (e) => {
  e.preventDefault()
  const groups = ['Вратари', 'Защитники', 'Нападающие']
  const list = groups
    .map(
      (role) =>
        `<h3 class="subhead">${role}</h3>` +
        players
          .filter((p) => p.role === role)
          .sort((a, b) => a.number - b.number)
          .map(
            (p) =>
              `<a class="roster-row" target="_blank" rel="noopener" href="${playerUrl(p)}"><b>#${p.number}</b>${p.name}${icon('arrow-right-up')}</a>`,
          )
          .join(''),
    )
    .join('')
  show(
    'Заявка на матч',
    `<p>25 декабря 2026 · Кондопога<br>МХК «Динамо-Карелия» 3:5 «Ахмат-Гранит»</p>${list}
    <a class="source" href="https://rhl.fhr.ru/matchcenter/1432/905423/protocol/" target="_blank" rel="noopener">Протокол матча РХЛ</a>`,
  )
}
const profiles = {
  13: ['Нападающий · Капитан', 188, 88, 'Правый', 22, 5, 6, 14196],
  17: ['Нападающий', 175, 70, 'Левый', 23, 1, 11, 13734],
  88: ['Защитник', 183, 85, 'Левый', 13, 0, 1, 13633],
  14: ['Нападающий', 171, 68, 'Левый', 10, 2, 2, 13760],
}
$$('[data-player]').forEach(
  (card) =>
    (card.onclick = (e) => {
      e.preventDefault()
      const p = players.find((p) => p.number === +card.dataset.player)
      const [role, height, weight, grip, played, goals, assists, post] = profiles[p.number]
      show(
        `#${p.number} ${p.name}`,
        `<div class="bio"><img src="${media}${post}.webp" alt="${p.name}"><div>
    <h3 class="subhead">${role}</h3><p>${height} см · ${weight} кг · ${grip.toLowerCase()} хват</p>
    <p>РХЛ 2026/27 · На 25 декабря<br>Матчи: ${played} · Голы: ${goals} · Передачи: ${assists}</p>
    <a class="more" target="_blank" rel="noopener" href="${playerUrl(p)}">Профиль в РХЛ ${icon('arrow-right-up')}</a>
    <a class="source" target="_blank" rel="noopener" href="https://t.me/mhcgranit/${post}">Фото: МХК «Ахмат-Гранит»</a></div></div>`,
      )
    }),
)

gsap.registerPlugin(ScrollTrigger)
const motion = gsap.matchMedia()
motion.add('(prefers-reduced-motion: no-preference)', () => {
  lenis = new Lenis({ lerp: 0.14, anchors: true })
  lenis.on('scroll', ScrollTrigger.update)
  const tick = (time) => lenis?.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap
    .timeline({ defaults: { duration: 0.8, ease: 'power3.out' } })
    .from('.scene img', { scale: 1.09, duration: 1.5, ease: 'power2.out' }, 0)
    .from('.tag, h1 span', { x: -42, opacity: 0.18, stagger: 0.09 }, 0)
    .from('.actions, .score', { y: 24, opacity: 0.4, stagger: 0.12 }, 0.22)
  const hero = $('.hero')
  gsap.to('.scene picture', {
    yPercent: 10,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  })
  const spray = $('.spray')
  for (let i = 0; i < 36; i++) {
    const fleck = document.createElement('i')
    fleck.style.cssText = `left:${Math.random() * 100}%;top:${25 + Math.random() * 70}%`
    spray.append(fleck)
  }
  const drift = gsap.timeline({
    repeat: -1,
    scrollTrigger: { trigger: hero, toggleActions: 'play pause resume pause' },
  })
  for (const fleck of spray.children) {
    const start = Math.random() * 5
    drift
      .fromTo(
        fleck,
        { scale: Math.random() * 1.7 + 0.3 },
        {
          x: -60 - Math.random() * 125,
          y: -50 - Math.random() * 100,
          rotation: 150,
          ease: 'none',
          duration: 3,
        },
        start,
      )
      .to(fleck, { opacity: 0.78, duration: 0.7, repeat: 1, yoyo: true, repeatDelay: 1.6 }, start)
  }
  for (const block of $$('.block')) {
    gsap.from(block.querySelectorAll('h2,.player,.story'), {
      y: 32,
      opacity: 0.25,
      stagger: 0.07,
      duration: 0.7,
      ease: 'power3.out',
      scrollTrigger: { trigger: block, start: 'top 94%', once: true },
    })
  }
  document.fonts.ready.then(() => ScrollTrigger.refresh())
  return () => {
    gsap.ticker.remove(tick)
    lenis.destroy()
    lenis = null
    spray.replaceChildren()
  }
})
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) motion.revert()
})
