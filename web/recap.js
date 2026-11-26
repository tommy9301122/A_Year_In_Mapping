const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-US');
const format = n => number.format(n);
const message = byId('recap-message');
const card = byId('story-card');
let reportUrl = '/';
try {
  const saved = sessionStorage.getItem('ayim-report');
  if (saved && /^[?#]/.test(saved)) reportUrl += saved;
} catch {}
document.querySelector('.return-link').href = reportUrl;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function period(meta) {
  return (meta.release === 'final' ? 'Full year' : 'Preview') + ' · ' + meta.start + ' — ' + meta.end + ' UTC';
}

// The displayed share card and the downloaded PNG use the same pixels.
function shareImage({user, personal, community, meta}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 850;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#222133';
  ctx.fillRect(0, 0, 1200, 850);
  ctx.save();
  ctx.strokeStyle = '#45364c';
  ctx.lineWidth = 16;
  for (const radius of [132, 175, 218]) {
    ctx.beginPath(); ctx.arc(1100, 72, radius, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  function label(text, x, y, size, color, weight = 600, width = 1056) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillText(text, x, y, width);
  }
  const pink = '#ff98c8', cream = '#fff7f2', muted = '#d0c9d7';
  label('osu!   /   A YEAR IN MAPPING', 72, 88, 29, pink);
  label(String(meta.year), 68, 249, 166, cream, 800);
  label(user ? user.username + '’s year in mapping' : 'The mapping community', 74, 326, 56, cream, 700);
  const metrics = personal
    ? [[personal.sets,'Ranked sets hosted'], [personal.difficulties,'Difficulties on your sets'],
       [community.sets,'Community Ranked sets'], [community.mappers,'Ranked hosts worldwide']]
    : [[community.sets,'Community Ranked sets'], [community.mappers,'Ranked hosts worldwide'],
       [community.difficulties,'Ranked difficulties'], [community.newcomers,'First-time Ranked hosts']];
  metrics.forEach(([value, name], i) => {
    const x = 74 + (i % 2) * 547, y = 383 + Math.floor(i / 2) * 170;
    ctx.fillStyle = '#675467'; ctx.fillRect(x, y, 490, 2);
    label(format(value), x, y + 88, 73, i === 0 ? pink : cream, 750, 490);
    label(name, x, y + 133, 30, muted, 500, 490);
  });
  ctx.fillStyle = '#ff98c8'; ctx.fillRect(0, 766, 1200, 84);
  label(period(meta), 74, 820, 28, '#322237');
  const alt = [meta.year + ' A Year In Mapping', user?.username, ...metrics.map(([v,n]) => format(v) + ' ' + n), period(meta)].filter(Boolean).join('. ');
  const image = new Image(1200, 850);
  image.alt = alt;
  image.src = canvas.toDataURL('image/png');
  byId('save-card').href = image.src;
  byId('save-card').download = 'year-in-mapping-' + meta.year + '.png';
  const share = new URL('https://twitter.com/intent/tweet');
  share.search = new URLSearchParams({text:personal
    ? 'I hosted ' + format(personal.sets) + ' Ranked beatmapsets in osu! in ' + meta.year + '. #AYearInMapping'
    : 'The osu! mapping community ranked ' + format(community.sets) + ' beatmapsets in ' + meta.year + '. #AYearInMapping',
    url:location.origin + '/'});
  byId('share-x').href = share.href;
  return image;
}

function showStory(data) {
  const {community:c, personal:p, user, meta} = data;
  const slides = [
    {section:'Community', title:'A year on the Ranked list', value:format(c.sets), unit:'Ranked beatmapsets',
      detail:format(c.difficulties) + ' difficulties across all four game modes.'},
    {section:'Community', title:'The people behind the maps', value:format(c.mappers), unit:'Ranked beatmapset hosts',
      detail:format(c.newcomers) + ' hosted their first Ranked set this year.'}
  ];
  if (p) {
    slides.push({section:user.username, title:'Your year as a host', value:format(p.sets), unit:'Ranked beatmapsets hosted',
      detail:format(p.difficulties) + ' difficulties on your sets, with ' + format(p.plays) + ' cumulative plays at the snapshot.'});
    const s = p.spotlight;
    slides.push({section:user.username, title:'Your most favourited set', song:s.title, artist:s.artist, id:s.id,
      value:format(s.favourites), unit:'favourites at the snapshot'});
  }
  let index = 0, image;
  const total = slides.length + 1;
  const previous = byId('previous'), next = byId('next');
  function draw() {
    const slide = slides[index];
    card.replaceChildren();
    card.className = slide ? 'story-card ' + (index < 2 ? 'community-card' : 'personal-card') : 'image-card';
    if (slide) {
      card.append(element('div','story-kicker','osu!  /  ' + meta.year + '  /  ' + slide.section),
        element('h1','story-heading',slide.title));
      if (slide.song) {
        const link = element('a','spotlight-song',slide.song);
        link.href = 'https://osu.ppy.sh/beatmapsets/' + slide.id;
        link.target = '_blank'; link.rel = 'noopener';
        card.append(link, element('p','spotlight-artist',slide.artist));
      }
      card.append(element('strong','hero-value',slide.value), element('p','hero-unit',slide.unit));
      if (slide.detail) card.append(element('p','story-detail',slide.detail));
      card.append(element('small','story-date',period(meta)));
    } else {
      image ??= shareImage(data);
      card.append(image);
    }
    byId('share-actions').hidden = !!slide;
    byId('progress').replaceChildren(...Array.from({length:total}, (_, i) => element('i',i <= index ? 'filled' : '','')));
    byId('position').textContent = (index + 1) + ' / ' + total;
    previous.disabled = index === 0;
    next.textContent = slide ? 'Next' : 'Finish review';
  }
  previous.onclick = () => { if (index > 0) { index--; draw(); card.focus(); } };
  next.onclick = () => {
    if (index === slides.length) { location.assign(reportUrl); return; }
    index++; draw(); card.focus();
  };
  draw();
  byId('story').hidden = false;
}
async function loadStory() {
  byId('recap-retry').hidden = true;
  byId('story').hidden = true;
  message.textContent = 'Loading your year in mapping…';
  try {
    const response = await fetch('/api/recap', {cache:'no-store'});
    if (!response.ok) throw new Error();
    const data = await response.json();
    const errors = {failed:'We couldn’t complete osu! login.', cancelled:'osu! login was cancelled.',
      unavailable:'osu! login is currently unavailable. You can still explore the community review.'};
    const reason = new URLSearchParams(location.search).get('login');
    message.textContent = errors[reason] || '';
    if (!data.user && reason !== 'unavailable') {
      const link = element('a','inline-login','Log in with osu!');
      link.href = '/auth/osu/login'; link.target = '_top';
      message.append(' ',link,' for your personal review.');
    }
    showStory(data);
  } catch {
    message.textContent = 'Could not load the review.';
    byId('recap-retry').hidden = false;
  }
}
byId('recap-retry').onclick = loadStory;
loadStory();
window.addEventListener('pageshow', event => { if (event.persisted) loadStory(); });
