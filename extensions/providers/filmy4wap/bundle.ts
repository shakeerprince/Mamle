// Use concrete CommonJS properties for new Function on Hermes. The ES
// entry point stays available for Metro's static provider import.
import {
  BASE_URL, baseUrl, catalog, genres,
  getPosts, getSearchPosts, getMeta, getEpisodes, getStream,
} from './index';

declare const module: { exports: unknown };

module.exports = {
  BASE_URL, baseUrl, catalog, genres,
  getPosts, getSearchPosts, getMeta, getEpisodes, getStream,
};

