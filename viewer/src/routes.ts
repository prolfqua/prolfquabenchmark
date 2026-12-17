// The page and its view in the URL hash, e.g. #results/pareto/Astral_DIANN, so every view has a link.

export const PAGES = [
  ['overview', 'Overview'],
  ['summary', 'Summary'],
  ['results', 'Benchresults'],
  ['methods', 'Methods'],
  ['history', 'Score history'],
  ['simulations', 'Simulations']
] as const

export type Page = typeof PAGES[number][0]

export interface Route { page: Page; parts: string[] }

export function parseRoute (hash: string): Route {
  const [page, ...parts] = hash.replace(/^#/, '').split('/').map(decodeURIComponent)
  const known = PAGES.find(([key]) => key === page)
  return known ? { page: known[0], parts } : { page: 'overview', parts: [] }
}

export function formatRoute (route: Route): string {
  return '#' + [route.page, ...route.parts].map(encodeURIComponent).join('/')
}
