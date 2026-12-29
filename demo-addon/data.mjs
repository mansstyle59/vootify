// Add-on de démonstration : musique sous licence libre, vérifiée dans les fichiers d'origine (voir LICENCES.md).
const H = "Tanner Helland", V = "Songs from an American Video Game", T = "Tanner Helland (Dot) Com";
const t = (file, title, artist, album, duration) => ({ id: "omdemo:t:" + file, file, title, artist, album, duration });
export const TRACKS = [
  t("memory-away", "A Memory Away", H, V, 126), t("crossroads", "Crossroads", H, V, 242), t("deeper", "Deeper", H, V, 258), t("defiance", "Defiance", H, V, 165),
  t("familiar-roads", "Familiar Roads", H, V, 223), t("king-of-the-desert", "King of the Desert", H, V, 202), t("syntheticity", "Syntheticity", H, V, 205), t("forest-awakes", "The Forest Awakes", H, V, 125),
  t("home", "Home", H, T, 90), t("hidden-tears", "Hidden Tears", H, T, 106), t("leaving-millie", "Leaving Millie", H, T, 153), t("lost-islands", "Lost Islands", H, T, 94),
  t("now-or-never", "Now or Never", H, T, 86), t("surreptitious", "Surreptitious", H, T, 73), t("wild-waters", "Wild Waters", H, T, 82),
  t("clementi", "Sonatine n° 1 en do majeur, Allegro", "Aaron Dunn", "Muzio Clementi, Sonatine n° 1", 97),
];
const of = (album) => TRACKS.filter((x) => x.album === album), pick = (...f) => f.map((n) => TRACKS.find((x) => x.file === n));
const album = (slug, name, artist, description, tracks) => ({ type: "album", slug, id: "omdemo:a:" + slug, name, artist, description, tracks });
const list = (slug, name, description, tracks) => ({ type: "playlist", slug, id: "omdemo:p:" + slug, name, artist: "O Music, démonstration", description, tracks });
const CC = "Musique de Tanner Helland (tannerhelland.com), licence Creative Commons Attribution 4.0.";
export const ITEMS = [
  album("jeu-video", V + " (extraits)", H, CC, of(V)), album("dot-com", T + " (extraits)", H, CC, of(T)),
  album("clementi", "Muzio Clementi, Sonatine n° 1", "Aaron Dunn", "Enregistrement du domaine public.", of("Muzio Clementi, Sonatine n° 1")),
  list("se-poser", "Pour se poser", "Piano et titres calmes. " + CC, pick("leaving-millie", "home", "hidden-tears", "memory-away", "familiar-roads")),
  list("en-route", "En route", "Pour avancer. " + CC, pick("crossroads", "defiance", "syntheticity", "now-or-never", "king-of-the-desert")),
  list("grands-espaces", "Grands espaces", "Îles, forêts et déserts. " + CC, pick("forest-awakes", "lost-islands", "wild-waters", "king-of-the-desert", "deeper")),
];
export const ARTISTS = [H, "Aaron Dunn"].map((name) => { const slug = name.toLowerCase().replace(/\W+/g, "-");
  return { type: "artist", slug, id: "omdemo:r:" + slug, name, tracks: TRACKS.filter((x) => x.artist === name), items: ITEMS.filter((a) => a.artist === name) }; });

export const GENRES = { Calme: "se-poser", Énergie: "en-route", Évasion: "grands-espaces" };
export const genre = (base, g) => ({ metas: ((ITEMS.find((x) => x.slug === GENRES[g]) || {}).tracks || []).map((x) => card(base, x)) });
export const manifest = (search) => ({
  id: "omusic.demo", version: "1.0.0", name: "Musique libre (démonstration)", description: "Quelques titres sous licence libre pour découvrir O Music.",
  types: ["playlist", "album", "track", "artist"], resources: ["catalog", "meta", "stream"], idPrefixes: ["omdemo:"],
  catalogs: [["playlist", "Playlists"], ["album", "Albums"], ["track", "Titres à découvrir"], ["artist", "Artistes"]].map(([type, name]) => ({ type, id: "demo", name, extra: [...(search ? [{ name: "search" }] : []), ...(type === "track" ? [{ name: "genre", options: Object.keys(GENRES) }] : [])] })),
});
const coverOf = (x) => (x.type ? x.slug : ITEMS.find((a) => a.type === "album" && a.tracks.includes(x)).slug);
const poster = (base, x) => `${base}/covers/${coverOf(x)}.jpg`;
const link = (category, o) => ({ name: o.name, category, url: `stremio:///detail/${o.type}/${encodeURIComponent(o.id)}` });
const card = (base, x) => (x.file ? { id: x.id, type: "track", name: x.title, artist: x.artist, duration: x.duration, poster: poster(base, x) } : { id: x.id, type: x.type, name: x.name, artist: x.artist, poster: poster(base, x), posterShape: "square" });
const video = (base, x, i) => ({ id: x.id, title: x.title, artist: x.artist, album: x.album, episode: i + 1, season: 1, duration: x.duration, thumbnail: poster(base, x) });
export const catalog = (base, type, q = "") => { const has = (s) => s.toLowerCase().includes(q.toLowerCase());
  return { metas: (type === "track" ? TRACKS : [...ITEMS, ...ARTISTS].filter((x) => x.type === type)).filter((x) => has(`${x.title || x.name} ${x.artist || ""}`)).map((x) => card(base, x)) }; };
export function meta(base, id) {
  const x = [...ITEMS, ...ARTISTS, ...TRACKS].find((o) => o.id === id); if (!x) return { meta: null };
  if (x.file) return { meta: { ...card(base, x), videos: [video(base, x, 0)] } };
  const artist = ARTISTS.find((a) => a.name === x.artist);
  return { meta: { ...card(base, x), description: x.description || "", videos: x.tracks.map((o, i) => video(base, o, i)), links: x.items ? x.items.map((o) => link("Albums", o)) : artist && x.type === "album" ? [link("Artists", artist)] : [] } };
}
export const stream = (base, id) => { const x = TRACKS.find((o) => o.id === id); return { streams: x ? [{ name: "MP3 128", title: x.title, url: `${base}/audio/${x.file}.mp3` }] : [] }; };
