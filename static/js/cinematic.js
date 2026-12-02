const root = "static/reel/";
const player = document.querySelector("#reel-video");
const cards = document.querySelector("#reel-grid");
const filters = [...document.querySelectorAll(".reel-switch button")];
const status = document.querySelector("#reel-status");
const autoplay = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let currentKind;

function show(film) {
  status.textContent = "";
  player.poster = root + film.poster;
  player.src = root + film.video;
  player.setAttribute("aria-label", film.title);
  document.querySelector("#reel-title").textContent = film.code.toUpperCase() + " · " + film.title;
  document.querySelector("#reel-source").textContent = film.source;
  for (const tile of cards.querySelectorAll("button")) {
    tile.setAttribute("aria-pressed", String(tile.dataset.code === film.code));
  }
  history.replaceState(null, "", "#" + film.code);
  if (autoplay) player.play().catch(() => {});
}

function populate(films, selected) {
  if (selected.kind !== currentKind) {
    currentKind = selected.kind;
    for (const filter of filters) {
      filter.setAttribute("aria-pressed", String(filter.dataset.kind === currentKind));
    }
    const tiles = films.filter(f => f.kind === currentKind).map(film => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.dataset.code = film.code;
      const poster = document.createElement("img");
      poster.src = root + film.poster;
      poster.alt = "";
      poster.loading = "lazy";
      const label = document.createElement("span");
      label.textContent = film.code.toUpperCase() + " · " + film.title;
      tile.append(poster, label);
      tile.addEventListener("click", () => show(film));
      return tile;
    });
    cards.replaceChildren(...tiles);
  }
  show(selected);
}

player.addEventListener("error", () => {
  status.textContent = "This video could not be loaded.";
});

try {
  const response = await fetch(root + "manifest.json?v=3");
  if (!response.ok) throw new Error("Missing film manifest");
  const films = await response.json();
  for (const filter of filters) {
    const first = films.find(film => film.kind === filter.dataset.kind);
    filter.textContent += " · " + films.filter(film => film.kind === filter.dataset.kind).length;
    filter.addEventListener("click", () => populate(films, first));
  }
  populate(films, films.find(film => "#" + film.code === location.hash) ?? films[0]);
} catch {
  status.textContent = "The reconstruction films could not be loaded.";
}
