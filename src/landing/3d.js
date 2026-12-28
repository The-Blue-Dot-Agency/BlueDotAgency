// /3d only: film play, pause and restart, plus passing utm_ tags on to the booking calendar so outreach tests can be told apart.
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

const tags = [...new URLSearchParams(window.location.search)].filter(([key]) => key.startsWith('utm_'));
for (const link of document.querySelectorAll('a[data-booking]')) {
  const url = new URL(link.href);
  for (const [key, value] of tags) url.searchParams.set(key, value);
  link.href = url.href;
}
