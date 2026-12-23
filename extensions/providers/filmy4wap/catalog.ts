// ============================================================
// Filmy4wap Provider — Catalog
// ============================================================

export const BASE_URL = 'https://1filmy4wap.plus';
export const MIRRORS = [BASE_URL, 'https://1filmy4wap.store'];

export const catalog = [
  { title: 'Latest Uploads', filter: '/' },
  { title: 'Bollywood', filter: '/category/bollywood/' },
  { title: 'Web Series', filter: '/category/hot-web-series/' },
  { title: 'Atrangii', filter: '/category/atrangii/' },
  { title: 'Ullu App', filter: '/category/ullu/' },
  { title: 'PrimePlay', filter: '/category/primeplay/' },
];

export const genres = [
  { title: 'AltBalaji', filter: '/category/altbalaji/' },
  { title: 'Uncut Web Series', filter: '/category/uncut-web-series/' },
  { title: 'CinePrime', filter: '/category/cineprime/' },
  { title: 'MoodX', filter: '/category/moodx/' },
  { title: 'VivaMax', filter: '/category/vivamax/' },
  { title: 'FlizMovies', filter: '/category/fliz-movies/' },
  { title: 'Hunters', filter: '/category/hunters/' },
  { title: 'ShemarooMe', filter: '/category/shemaroome/' },
];
