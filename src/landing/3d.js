// /3d only: film play, pause and restart, plus adding the utm_ tags to the booking email so outreach tests can be told apart.
const film = document.getElementById('film');
const toggle = document.getElementById('film-toggle');

const play = () => film.play().catch(() => {});
const sync = () => {
  toggle.setAttribute('aria-label', film.paused ? 'Play the film' : 'Pause the film');
  toggle.classList.toggle('paused', film.paused);
};

film.addEventListener('play', sync);
film.addEventListener('pause', sync);
toggle.addEventListener('click', () => (film.paused ? play() : film.pause()));
document.getElementById('film-restart').addEventListener('click', () => {
  film.currentTime = 0;
  play();
});
sync();

if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) play();

const tags = [...new URLSearchParams(window.location.search)]
  .filter(([key]) => key.startsWith('utm_'))
  .map(([, value]) => value.slice(0, 60))
  .join(' / ');
if (tags) {
  for (const link of document.querySelectorAll('a[data-booking]')) {
    link.href += encodeURIComponent(`\n\nRef: ${tags}`);
  }
}
