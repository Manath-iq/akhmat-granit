import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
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
  $('video').pause()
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
function swipe(element, step) {
  let touch
  element.addEventListener(
    'touchstart',
    (e) => {
      touch = e.touches.length === 1 ? e.touches[0] : null
      // Leave the native seek bar and fullscreen controls to the browser.
      if (
        touch &&
        e.target.tagName === 'VIDEO' &&
        (document.fullscreenElement || touch.clientY > e.target.getBoundingClientRect().bottom - 64)
      )
        touch = null
    },
    { passive: true },
  )
  element.addEventListener('touchend', (e) => {
    if (!touch) return
    const delta = e.changedTouches[0].clientX - touch.clientX
    if (Math.abs(delta) > 50 && Math.abs(e.changedTouches[0].clientY - touch.clientY) < 40)
      step(-Math.sign(delta))
    touch = null
  })
}
swipe(fixture, renderMatch)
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
        `<div class="bio"><img src="${card.querySelector('img').src}" alt="ИИ-портрет: ${p.name}"><div>
    <h3 class="subhead">${role}</h3><p>${height} см · ${weight} кг · ${grip.toLowerCase()} хват</p>
    <p>РХЛ 2026/27 · На 25 декабря</p>
    <div class="totals"><span><b>${played}</b>Игр</span><span><b>${goals}</b>Голы</span><span><b>${assists}</b>Передачи</span><span><b>${goals + assists}</b>Очки</span></div>
    <a class="more" target="_blank" rel="noopener" href="${playerUrl(p)}">Профиль в РХЛ ${icon('arrow-right-up')}</a>
    <a class="source" target="_blank" rel="noopener" href="https://t.me/mhcgranit/${post}">ИИ-портрет по фотографии клуба</a></div></div>`,
      )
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
  if (animate && !reduced.matches)
    gsap.from(list.rows, {
      opacity: 0.45,
      x: -10,
      duration: 0.32,
      stagger: { amount: 0.22 },
      ease: 'power2.out',
    })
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
const play = $('.play-clip')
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
  video.pause()
  video.controls = false
  video.setAttribute('aria-label', c.title)
  video.poster = `${media}clip-${c.post}.webp`
  video.src = `${media}clip-${c.post}.mp4`
  play.hidden = false
  play.setAttribute('aria-label', `Смотреть: ${c.title}`)
  playlist.forEach((item, i) => item.setAttribute('aria-pressed', String(i === currentClip)))
  $('#video .position').textContent = `0${currentClip + 1} / 0${clips.length}`
  $('.caption').innerHTML =
    `<h3>${c.title}</h3><p>${c.detail}</p><a href="https://t.me/mhcgranit/${c.post}" target="_blank" rel="noopener">${c.date} 2026 · Telegram клуба ${icon('arrow-right-up')}</a>`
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
  const focused = document.activeElement === play
  play.hidden = true
  video.controls = true
  if (focused) video.focus({ preventScroll: true })
  video.play().catch((error) => {
    if (error.name === 'AbortError') return
    play.hidden = false
    play.setAttribute('aria-label', 'Попробовать снова')
    $('.caption p').textContent = 'Видео не загрузилось. Попробуйте ещё раз или откройте запись в Telegram.'
  })
}
play.onclick = startClip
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
  swipe(article, move)
  $$('dialog .pager button').forEach((button, i) => (button.onclick = () => move(i === 0 ? -1 : 1)))
}
stories.forEach(
  (link, i) =>
    (link.onclick = (e) => {
      e.preventDefault()
      readStory(i)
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
