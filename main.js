import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { createPlayer } from './player.js'
import schedule from './schedule.json'
import players from './team.json'
import { ranking, results } from './standings.json'

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => document.querySelectorAll(selector)
const media = `${import.meta.env.BASE_URL}media/`
const icon = (name) => `<svg aria-hidden="true"><use href="${media}icons.svg#${name}"/></svg>`
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const { teams, games } = schedule
const homeId = 549
const crest = (id) => media + (id === homeId ? 'crest.svg' : `${id}.png`)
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
  menu.querySelector('use').setAttribute('href', media + 'icons.svg#' + (open ? 'close-circle' : 'hamburger-menu'))
  $('nav').classList.toggle('open', open)
}
menu.onclick = () => {
  const open = menu.getAttribute('aria-expanded') === 'false'
  toggleMenu(open)
  if (open) $('nav a').focus({ preventScroll: true })
}
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target) && $('nav').classList.contains('open')) toggleMenu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('nav').classList.contains('open')) {
    toggleMenu(false)
    menu.focus()
  }
})

function show(title, html, type = '') {
  $('.rink video').pause()
  dialog.className = type
  $('#dialog-title').textContent = title
  body.innerHTML = html
  if ($('nav').classList.contains('open')) {
    toggleMenu(false)
    menu.focus({ preventScroll: true })
  }
  lenis?.stop()
  dialog.showModal()
  dialog.scrollTop = 0
  if (!reduced.matches)
    gsap.fromTo(dialog, { y: 18, opacity: 0.2 }, { y: 0, opacity: 1, duration: 0.28, ease: 'power3.out' })
}
let releaseMedia
dialog.onclose = () => {
  releaseMedia?.()
  releaseMedia = null
  dialog.onkeydown = null
  body.replaceChildren()
  lenis?.start()
}
$('.dialog-head button').onclick = () => dialog.close()
dialog.onclick = (e) => {
  const box = dialog.getBoundingClientRect()
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
    if (e.target === dialog) dialog.close()
  }
}

function side(id) {
  const { name, place } = teams[id]
  return `<span class="side"><img src="${crest(id)}" alt=""><span><b>${name}</b><small>${place}</small></span></span>`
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
  fixture.setAttribute('aria-haspopup', 'dialog')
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
function swipe(element, step, vertical = false) {
  let touch
  element.addEventListener(
    'touchstart',
    (e) => {
      touch = e.touches.length === 1 ? e.touches[0] : null
      if (e.target.closest('.transport') || document.fullscreenElement) touch = null
    },
    { passive: true },
  )
  element.addEventListener('touchcancel', () => {
    touch = null
  })
  element.addEventListener('touchend', (e) => {
    if (!touch) return
    const dx = e.changedTouches[0].clientX - touch.clientX
    const dy = e.changedTouches[0].clientY - touch.clientY
    if (Math.abs(dx) > 50 && Math.abs(dy) < 40) step(-Math.sign(dx))
    else if (vertical && Math.abs(dy) > 50 && Math.abs(dx) < 40) step(-Math.sign(dy))
    touch = null
  })
}
swipe(fixture, renderMatch)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    renderMatch()
    renderHomeGames()
  }
})

function downloadGame(game) {
  const stamp = (date) => new Date(date).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  // RFC 5545 limits unfolded content to 75 octets per physical line.
  const encoder = new TextEncoder()
  function fold(line) {
    let bytes = 0
    let result = ''
    for (const char of line) {
      const length = encoder.encode(char).length
      if (bytes + length > 75) {
        result += '\r\n '
        bytes = 1
      }
      result += char
      bytes += length
    }
    return result
  }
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
  ].map(fold).join('\r\n')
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
      <img src="${crest(rival)}" alt="">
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
        `<p>РХЛ · Январь — март 2027 · МСК</p>
    <div class="filters"><button data-filter="all">Все матчи</button><button data-filter="home">Дома</button><button data-filter="away">На выезде</button></div><div class="events"></div>`,
      )
      listGames(link.dataset.calendar || 'all')
      $$('[data-filter]').forEach((button) => (button.onclick = () => listGames(button.dataset.filter)))
    }),
)

function renderHomeGames() {
  const upcoming = games.filter((game) => game.home === homeId && Date.parse(game.date) > Date.now())
  $('.home-games').innerHTML = upcoming.slice(0, 3).map((game) =>
    `<button data-game="${game.id}">
      <time datetime="${game.date}">${dateText(game)}<small>${timeText(game)} МСК</small></time>
      <img src="${crest(game.away)}" alt="">
      <span>${teams[game.away].name}<small>${teams[game.away].place}</small></span>
      ${icon('arrow-right')}
    </button>`
  ).join('') || '<p>Даты следующих домашних игр появятся в календаре РХЛ.</p>'
  $$('[data-game]').forEach((button) => {
    button.onclick = () => openGame(games.find((game) => game.id === +button.dataset.game))
  })
}
renderHomeGames()

function openGame(game) {
  const [host, guest] = [game.home, game.away].map((id) => ranking.find((team) => team.id === id))
  const upcoming = Date.parse(game.date) > Date.now()
  const date = new Date(game.date).toLocaleDateString('ru-RU', {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow',
  })
  const stats = [
    ['Место на Западе', 'rank'],
    ['Игры', 'played'],
    ['Шайбы', 'goals'],
    ['Очки', 'points'],
  ]
  show(
    upcoming ? (game.home === homeId ? 'Домашний матч' : 'Выездной матч') : 'Матч РХЛ',
    `<div class="game-details">
      <p>${date} · ${timeText(game)} МСК<br>${game.city}, ${game.arena}</p>
      <div class="final-score">${side(game.home)}<strong>VS</strong>${side(game.away)}</div>
      <div class="comparison">
        ${stats.map(([name, key]) => `<div><b>${String(host[key]).replace('-', ':')}</b>${name}<b>${String(guest[key]).replace('-', ':')}</b></div>`).join('')}
      </div>
      <div class="game-actions">
        ${upcoming ? `<button class="cta" data-save="${game.id}">В календарь ${icon('calendar-plus')}</button>` : ''}
        <a class="more" target="_blank" rel="noopener" href="${matchUrl(game)}">Матч в РХЛ ${icon('arrow-right-up')}</a>
      </div>
    </div>`,
  )
  if (upcoming) $('dialog [data-save]').onclick = () => downloadGame(game)
}
fixture.onclick = (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  openGame(games[selected])
}

function listRoster(lineupOnly) {
  const game = results.find((game) => game.lineup)
  const squad = lineupOnly ? players.filter((p) => game.lineup.includes(p.id)) : players
  const groups = ['Вратари', 'Защитники', 'Нападающие']
  const list = groups.map((role) => {
    const members = squad.filter((p) => p.role === role).sort((a, b) => a.number - b.number)
    return `<h3 class="subhead">${role} · ${members.length}</h3>` +
      members.map((p) =>
        `<a class="roster-row" target="_blank" rel="noopener" href="${playerUrl(p)}">
          <b>#${p.number}</b>${p.name}${icon('arrow-right-up')}</a>`
      ).join('')
  }).join('')
  $('.roster').innerHTML = lineupOnly
    ? `<p>${dateText(game)} 2026 · Кондопога<br>${teams[game.home].name} ${game.score} ${teams[game.away].name}</p>${list}
      <a class="more source" href="${matchUrl(game)}protocol/" target="_blank" rel="noopener">Протокол матча РХЛ ${icon('arrow-right-up')}</a>`
    : `<p>РХЛ 2026/27 · Игроков в составе — ${squad.length}<br>Капитан — Рашид Тесаев</p>${list}
      <a class="more source" href="${$('[data-roster]').href}" target="_blank" rel="noopener">Состав в РХЛ ${icon('arrow-right-up')}</a>`
  $$('[data-squad]').forEach((button) =>
    button.setAttribute('aria-pressed', String((button.dataset.squad === 'lineup') === lineupOnly)),
  )
}
$('[data-roster]').onclick = (e) => {
  e.preventDefault()
  show(
    'Состав команды',
    `<div class="filters">
      <button data-squad="all">Весь состав</button>
      <button data-squad="lineup">Заявка на матч</button>
    </div><div class="roster"></div>`,
  )
  listRoster(false)
  $$('[data-squad]').forEach((button) => (button.onclick = () => listRoster(button.dataset.squad === 'lineup')))
}
const profiles = {
  13: ['Нападающий · Капитан', 188, 88, 'Правый', 22, 5, 6],
  17: ['Нападающий', 175, 70, 'Левый', 23, 1, 11],
  88: ['Защитник', 183, 85, 'Левый', 13, 0, 1],
  14: ['Нападающий', 171, 68, 'Левый', 10, 2, 2],
}
function pager(label) {
  return `<div class="pager"><button aria-label="Предыдущий ${label}">${icon('arrow-left')}</button>
    <button aria-label="Следующий ${label}">${icon('arrow-right')}</button></div>`
}
function browse(element, move, vertical = false) {
  swipe(element, move, vertical)
  $$('dialog .pager button').forEach((button, i) => (button.onclick = () => move(i ? 1 : -1)))
  dialog.onkeydown = (event) => {
    if (event.target.tagName === 'INPUT' || document.fullscreenElement) return
    const steps = { ArrowRight: 1, ArrowLeft: -1, ...(vertical && { ArrowUp: -1, ArrowDown: 1 }) }
    if (steps[event.key]) {
      event.preventDefault()
      move(steps[event.key])
    }
  }
}
const cards = $$('[data-player]')
function openProfile(index) {
  show(
    'Игрок',
    `<div class="bio" aria-live="polite"></div>
    <div class="profile-nav"><a class="more" target="_blank" rel="noopener">Профиль в РХЛ ${icon('arrow-right-up')}</a>${pager('игрок')}</div>`,
    'profile',
  )
  const bio = $('.bio')
  function move(step) {
    index = (index + step + cards.length) % cards.length
    const card = cards[index]
    const p = players.find((p) => p.number === +card.dataset.player)
    const [role, height, weight, grip, played, goals, assists] = profiles[p.number]
    const [last, first] = p.name.split(' ')
    $('#dialog-title').textContent = `#${p.number} ${first} ${last}`
    $('.profile-nav a').href = playerUrl(p)
    bio.innerHTML = `<div class="portrait">
      <img src="${card.querySelector('img').src}" alt=""><b>${p.number}</b>
      <h3><span>${first}</span>${last}</h3></div>
      <div class="dossier"><strong>${role}</strong>
      <dl><div><dt>Рост</dt><dd>${height} см</dd></div><div><dt>Вес</dt><dd>${weight} кг</dd></div><div><dt>Хват</dt><dd>${grip}</dd></div></dl>
      <h4>РХЛ · Сезон 2026/27</h4>
      <div class="totals"><span><b>${played}</b>Игры</span><span><b>${goals}</b>Голы</span><span><b>${assists}</b>Передачи</span><span><b>${goals + assists}</b>Очки</span></div></div>`
    if (!reduced.matches) {
      gsap.from('.portrait img', { scale: 1.07, duration: 0.55, ease: 'power3.out' })
      gsap.from('.portrait b, .portrait h3, .dossier .totals span', {
        x: (step || 1) * 18,
        opacity: 0.2,
        stagger: 0.035,
        duration: 0.34,
        ease: 'power3.out',
      })
    }
  }
  move(0)
  browse(bio, move)
}
cards.forEach(
  (card, index) =>
    (card.onclick = (e) => {
      e.preventDefault()
      openProfile(index)
    }),
)

function renderRanking(button, animate = true) {
  const division = button.dataset.division
  // The source lists the entire league in tie-break order. Each conference has its own ranks.
  const rows =
    division === 'league'
      ? ranking
      : ranking.filter((t) => t.conference === division).sort((a, b) => a.rank - b.rank)
  for (const tab of $$('[data-division]')) tab.setAttribute('aria-pressed', String(tab === button))
  const table = $('.ranking table')
  table.setAttribute('aria-label', `РХЛ 2026/27 · ${button.textContent}`)
  const list = table.tBodies[0]
  list.innerHTML = rows
    .map((team, index) => {
      const form = [...team.form]
        .map((value) => `<i class="${value === 'В' ? 'win' : 'loss'}">${value}</i>`)
        .join('')
      return `<tr ${team.id === homeId ? 'class="ours"' : ''}>
      <td>${index + 1}</td><th scope="row"><span><img src="${crest(team.id)}" alt="">${team.name}</span></th>
      <td>${team.played}</td><td>${team.wins}</td><td>${team.losses}</td>
      <td class="goals">${team.goals.replace('-', ':')}</td><td class="form">${form}</td><td>${team.points}</td></tr>`
    })
    .join('')
  if (animate && !reduced.matches) {
    ScrollTrigger.refresh()
    gsap.from(list.rows, {
      opacity: 0.45,
      x: -10,
      duration: 0.32,
      stagger: { amount: 0.22 },
      ease: 'power2.out',
    })
  }
}
function renderSeason() {
  const club = ranking.find((t) => t.id === homeId)
  $('.season').innerHTML = `<img src="${crest(homeId)}" alt=""><h3>${club.name}</h3>
    <p>${club.rank}-е место на Западе</p>
    <div class="record" style="--won:${(100 * club.wins) / club.played}%" aria-hidden="true"><i></i></div>
    <div class="totals"><span><b>${club.played}</b>Игр</span><span><b>${club.wins}</b>Побед</span><span><b>${club.losses}</b>Поражений</span><span><b>${club.points}</b>Очков</span></div>`
  $('.results').innerHTML = results
    .map((game) => {
      const scores = game.score.split(':')
      return `<button class="result"><time datetime="${game.date}">${dateText(game, 'short')}</time>
      <span>${[game.home, game.away].map((id, i) => `<span><img src="${crest(id)}" alt="">${teams[id].name}<b>${scores[i]}</b></span>`).join('')}</span>
      ${game.extra ? '<small>Б</small>' : ''}${icon('arrow-right')}</button>`
    })
    .join('')
  $$('.result').forEach(
    (button, index) =>
      (button.onclick = () => {
        const game = results[index]
        show(
          `${dateText(game)} 2026`,
          `<div class="final-score">
      ${side(game.home)}<strong>${game.score}</strong>${side(game.away)}
    </div><p>По периодам: ${game.periods.join(' · ')}${game.extra === 'Б' ? '<br>Победа по буллитам' : ''}</p>
      <a class="more" target="_blank" rel="noopener" href="${matchUrl(game)}protocol/">Протокол матча ${icon('arrow-right-up')}</a>`,
        )
      }),
  )
}
renderSeason()
renderRanking($('[data-division="west"]'), false)
for (const tab of $$('[data-division]')) tab.onclick = () => renderRanking(tab)
$('.league-grid').hidden = false

const clips = [
  {
    post: 14184,
    date: '25 дек',
    time: '0:14',
    title: 'Ахмет Тааев. Борьба у борта',
    detail: 'Третий период. При счёте 2:5 Ахмет Тааев проводит силовой приём у скамейки «Динамо-Карелии».',
  },
  {
    post: 14177,
    date: '25 дек',
    time: '0:20',
    title: 'Егор Дубовец забрасывает пятую',
    detail: 'Егор Дубовец делает счёт 2:5 в третьем периоде. Передачи Никиты Ахметханова и Петра Енина.',
  },
  {
    post: 14156,
    date: '25 дек',
    time: '0:24',
    title: 'Артём Дерябин забивает в меньшинстве',
    detail:
      '«Ахмат-Гранит» перехватывает шайбу вчетвером. Артём Дерябин завершает контратаку и удваивает преимущество — 0:2.',
  },
  {
    post: 14087,
    date: '24 дек',
    time: '0:11',
    title: 'Гол капитана Рашида Тесаева',
    detail:
      'Никита Ахметханов отдаёт голевую передачу капитану. Тесаев забрасывает вторую шайбу в матче, который закончится со счётом 0:5.',
  },
]
const video = $('.rink video')
const broadcast = createPlayer($('.rink'), icon)
let currentClip = 0
$('.playlist').innerHTML = clips
  .map(
    (c) => `<button class="clip">
  <span><img loading="lazy" src="${media}clip-${c.post}.webp" alt=""><small>${c.time}</small></span>
  <span><time>${c.date} 2026</time>${c.title}</span></button>`,
  )
  .join('')
const playlist = $$('.clip')
function selectClip(index, direction = 0) {
  currentClip = (index + clips.length) % clips.length
  const c = clips[currentClip]
  broadcast.load(c, `${media}clip-${c.post}`)
  playlist.forEach((item, i) => item.setAttribute('aria-pressed', String(i === currentClip)))
  $('#video .position').textContent = `0${currentClip + 1} / 0${clips.length}`
  $('.caption').innerHTML = `<h3>${c.title}</h3><p>${c.detail}</p>`
  if (direction && !reduced.matches)
    gsap.fromTo(
      '.screen',
      { x: Math.sign(direction) * 12, opacity: 0.5 },
      { x: 0, opacity: 1, duration: 0.32, overwrite: true, ease: 'power2.out' },
    )
}
function stepClip(step) {
  selectClip(currentClip + step, step)
}
function startClip() {
  const bounds = video.getBoundingClientRect()
  if (bounds.top < 0 || bounds.bottom > innerHeight) {
    if (lenis) lenis.scrollTo(video, { offset: -18, immediate: true })
    else video.scrollIntoView({ block: 'center' })
  }
  broadcast.play()
}
playlist.forEach(
  (item, i) =>
    (item.onclick = () => {
      if (i !== currentClip) selectClip(i, i - currentClip)
      startClip()
    }),
)
$('#video .pager').hidden = false
for (const arrow of $$('[data-clip-step]')) arrow.onclick = () => stepClip(+arrow.dataset.clipStep)
swipe($('.screen'), stepClip)
selectClip(0)
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting && !document.fullscreenElement && !document.pictureInPictureElement) video.pause()
}).observe(video)

const articles = [
  'За 24 игры команда набрала 29 очков. У «Ахмат-Гранита» 14 побед, в том числе две по буллитам, и 10 поражений. Разница шайб — 70:66. Выше на одно очко расположились «Тверичи-СШОР» и «Красная Машина Академия».',
  '26 декабря капитан «Ахмат-Гранита» Рашид Тесаев отмечает двадцатилетие. В этом сезоне нападающий под номером 13 набрал 11 очков в 22 матчах. Одну из пяти шайб он забросил в Кондопоге 24 декабря с передачи Никиты Ахметханова.',
  'Две игры в Кондопоге принесли команде четыре очка. После сухой победы 5:0 «Ахмат-Гранит» выиграл вторую встречу со счётом 5:3. Артём Дерябин забил в меньшинстве, а в третьем периоде Егор Дубовец отправил в ворота хозяев пятую шайбу.',
]
const stories = $$('.story')
function readStory(index) {
  show(
    'Новости',
    `<article aria-live="polite"></article><div class="pager">
    <button aria-label="Предыдущая новость">${icon('arrow-left')}</button><span class="position"></span>
    <button aria-label="Следующая новость">${icon('arrow-right')}</button></div>`,
  )
  const article = $('dialog article')
  const move = (step) => {
    index = (index + step + stories.length) % stories.length
    const link = stories[index]
    article.innerHTML = `<time>${link.querySelector('time').textContent}</time><h3>${link.querySelector('h3').textContent}</h3><p>${articles[index]}</p><a class="more" target="_blank" rel="noopener" href="${link.href}">Публикация клуба ${icon('arrow-right-up')}</a>`
    $('dialog .position').textContent = `${index + 1} / ${stories.length}`
    if (step && !reduced.matches)
      gsap.fromTo(
        article,
        { x: step * 12, opacity: 0.35 },
        { x: 0, opacity: 1, duration: 0.25, overwrite: true },
      )
  }
  move(0)
  browse(article, move)
}
stories.forEach(
  (link, i) =>
    (link.onclick = (e) => {
      e.preventDefault()
      readStory(i)
    }),
)

const reels = [
  { post: 12723, title: 'В форму за секунду', time: '0:08' },
  { post: 12713, title: 'За кулисами медиадня', time: '0:24' },
  { post: 13930, title: 'Вечер в Мурманске', time: '0:35' },
  { post: 12712, title: 'Ещё один подход', time: '0:17' },
  { post: 13929, title: 'Утро на выезде', time: '0:17' },
  { post: 12714, title: 'Вся команда в кадре', time: '0:12' },
]
function openReel(index) {
  show(
    'Вне игры',
    `<div class="rink"><video playsinline preload="none"></video></div>
    <div class="reel-nav"><h3 aria-live="polite"></h3>${pager('ролик')}</div>`,
    'viewer',
  )
  const screen = $('.viewer .rink')
  const player = createPlayer(screen, icon)
  releaseMedia = () => {
    player.destroy()
    selectReel(index, true)
  }
  function move(step) {
    index = (index + step + reels.length) % reels.length
    const reel = reels[index]
    $('.reel-nav h3').textContent = reel.title
    player.load(reel, `${media}reel-${reel.post}`)
    player.play()
    if (step && !reduced.matches)
      gsap.fromTo(
        screen.querySelector('video'),
        { yPercent: step * 9, opacity: 0.4 },
        { yPercent: 0, opacity: 1, duration: 0.32, ease: 'power3.out', overwrite: true },
      )
  }
  move(0)
  browse(screen, move, true)
}
const strip = $('.reel-strip')
strip.innerHTML = reels
  .map(
    (reel) => `<button class="reel" tabindex="-1">
  <img loading="lazy" draggable="false" src="${media}reel-${reel.post}.webp" alt="">
  <span>${reel.time}</span><i>${icon('play')}</i><b>${reel.title}</b></button>`,
  )
  .join('')
const reelCards = $$('.reel')
// Preload even the offscreen posters as the carousel approaches the viewport.
const posters = new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) return
    for (const image of strip.querySelectorAll('img')) image.loading = 'eager'
    posters.disconnect()
  },
  { rootMargin: '700px 0px' },
)
posters.observe(strip)
const reelDots = document.createElement('div')
reelDots.className = 'reel-dots'
reelDots.innerHTML = reels.map((reel) => `<button aria-label="Выбрать: ${reel.title}"></button>`).join('')
strip.after(reelDots)
const count = reels.length
const reelPosition = { value: 1 }
let currentReel = 1
// Keep the nearest copy of each card on a continuous loop, including while dragging.
function distanceFromCenter(index) {
  return gsap.utils.wrap(-count / 2, count / 2, index - reelPosition.value)
}
function drawReels() {
  reelCards.forEach((card, i) => {
    const distance = distanceFromCenter(i)
    const d = Math.abs(distance)
    // Each neighbour is 16% smaller. Integrate the scale to keep the gaps even.
    const x = distance * (1.07 - 0.08 * d) * 100
    card.style.transform = `translateX(${x - 50}%) scale(${1 - 0.16 * d})`
    card.style.opacity = Math.max(0, 1 - d * 0.22 - Math.max(0, d - 2))
    card.style.visibility = d >= 2.5 ? 'hidden' : 'visible'
  })
}
function selectReel(index, focus = false) {
  currentReel = gsap.utils.wrap(0, count, index)
  const value = reelPosition.value + distanceFromCenter(currentReel)
  gsap.killTweensOf(reelPosition)
  if (reduced.matches || value === reelPosition.value) {
    reelPosition.value = value
    drawReels()
  } else {
    gsap.to(reelPosition, { value, duration: 0.48, ease: 'power3.out', onUpdate: drawReels })
  }
  reelCards.forEach((card, i) => {
    const active = i === currentReel
    const { title, time } = reels[i]
    card.tabIndex = active ? 0 : -1
    card.setAttribute('aria-current', String(active))
    card.setAttribute(
      'aria-label',
      `${active ? 'Смотреть' : 'Выбрать'}: ${title}, ${time}, ${i + 1} из ${count}`,
    )
    reelDots.children[i].setAttribute('aria-current', String(active))
  })
  if (focus) reelCards[currentReel].focus({ preventScroll: true })
}
selectReel(currentReel)
reelCards.forEach((card, i) => {
  card.onclick = (event) => {
    if (event.detail && dragged) return
    if (i === currentReel) openReel(i)
    else selectReel(i, true)
  }
  reelDots.children[i].onclick = () => selectReel(i)
})
$('#reels .pager').hidden = false
$$('#reels .pager button').forEach((button, i) => {
  button.onclick = () => selectReel(currentReel + (i ? 1 : -1))
})
$('#reels').onkeydown = (event) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  selectReel(currentReel + (event.key === 'ArrowLeft' ? -1 : 1), true)
}
let drag,
  dragged = false
strip.onpointerdown = (event) => {
  if (!event.isPrimary || event.button !== 0) return
  dragged = false
  drag = { id: event.pointerId, start: event.clientX, width: reelCards[0].offsetWidth }
}
strip.onpointermove = (event) => {
  if (drag?.id !== event.pointerId) return
  const dx = drag.start - event.clientX
  if (!dragged) {
    if (Math.abs(dx) < 8) return
    dragged = true
    strip.setPointerCapture(event.pointerId)
    gsap.killTweensOf(reelPosition)
    drag.origin = reelPosition.value
  }
  reelPosition.value = drag.origin + dx / drag.width
  drawReels()
}
strip.onpointerup = strip.onpointercancel = (event) => {
  if (drag?.id !== event.pointerId) return
  if (dragged) {
    const delta = reelPosition.value - drag.origin
    const steps = Math.abs(delta) > 0.14 ? Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta))) : 0
    selectReel(event.type === 'pointercancel' ? currentReel : Math.round(drag.origin) + steps)
  }
  drag = null
}
strip.onpointerleave = () => {
  if (!dragged) drag = null
}
let lastWheel = -Infinity
strip.onwheel = (event) => {
  if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
  event.preventDefault()
  if (event.timeStamp - lastWheel > 180) selectReel(currentReel + Math.sign(event.deltaX))
  lastWheel = event.timeStamp
}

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
  gsap.from('.player b', {
    x: -46,
    opacity: 0,
    duration: 0.52,
    stagger: 0.09,
    ease: 'power3.out',
    scrollTrigger: { trigger: '.players', start: 'top 89%', once: true },
  })
  gsap.from('.record i', {
    scaleX: 0,
    duration: 1,
    ease: 'power3.out',
    scrollTrigger: { trigger: '.season', start: 'top 85%', once: true },
  })
  gsap.from('.result', {
    y: 18,
    opacity: 0.25,
    stagger: 0.065,
    duration: 0.52,
    ease: 'power3.out',
    scrollTrigger: { trigger: '.results', start: 'top 90%', once: true },
  })
  gsap.from('.clip', {
    y: 20,
    opacity: 0.35,
    stagger: 0.07,
    duration: 0.55,
    ease: 'power3.out',
    scrollTrigger: { trigger: '.playlist', start: 'top 92%', once: true },
  })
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
