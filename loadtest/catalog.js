// Load test for the catalog pages (k6: https://grafana.com/docs/k6/). Shoppers browse: the home page, the book
// list, a category, a book, a search. Run it against staging, never production:
//
//   k6 run -e BASE_URL=https://staging.example.pk loadtest/catalog.js
//
// The target, 100,000 shoppers a month, is about 3,300 a day; at a busy hour, a few hundred browsing at once with a
// few seconds between pages. PEAK is the browsers at once (default 150). Record the result, the date and where it ran
// from in docs/OPERATIONS.md.

import http from 'k6/http';
import { check, group, sleep } from 'k6';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
const PEAK = Number(__ENV.PEAK || 150);

export const options = {
  scenarios: {
    browsing: {
      executor: 'ramping-vus',
      stages: [
        { duration: '1m', target: Math.round(PEAK / 3) },
        { duration: '3m', target: PEAK },
        { duration: '5m', target: PEAK },
        { duration: '1m', target: 0 },
      ],
    },
  },
  thresholds: {
    // Server time for a page, before the browser's own work: well inside the 2.5 s LCP budget on slow 4G.
    'http_req_duration{kind:page}': ['p(95)<800'],
    'http_req_duration{kind:api}': ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

/** Books and categories to visit, read once from the API. */
export function setup() {
  const works = http.get(`${BASE_URL}/api/v1/works?pageSize=48&facets=false`).json('items') || [];
  const categories = http.get(`${BASE_URL}/api/v1/categories`).json('categories') || [];
  if (works.length === 0) throw new Error(`No books at ${BASE_URL}: is the catalog loaded?`);
  return { slugs: works.map((w) => w.slug), categories: categories.map((c) => c.path) };
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const SEARCHES = ['habits', 'urdu', 'history', 'novel', 'islam', 'children'];

function page(path) {
  const res = http.get(`${BASE_URL}${path}`, {
    tags: { kind: 'page', name: path.split('?')[0].replace(/\/[^/]+$/, '/…') },
  });
  check(res, { [`${path} answers 200`]: (r) => r.status === 200 });
}

export default function (data) {
  group('browse', () => {
    page('/');
    sleep(2 + Math.random() * 3);
    page('/books');
    sleep(2 + Math.random() * 3);
    if (data.categories.length) {
      page(`/categories/${pick(data.categories)}`);
      sleep(2 + Math.random() * 3);
    }
    page(`/books/${pick(data.slugs)}`);
    sleep(3 + Math.random() * 5);
    const q = encodeURIComponent(pick(SEARCHES));
    const suggest = http.get(`${BASE_URL}/api/v1/search/suggest?q=${q}`, { tags: { kind: 'api', name: 'suggest' } });
    check(suggest, { 'suggestions answer 200': (r) => r.status === 200 });
    page(`/search?q=${q}`);
    sleep(2 + Math.random() * 3);
  });
}
