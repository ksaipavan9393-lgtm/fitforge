import indianFoods from '../data/indianFoods.json';

export const OFFLINE_INDIAN_FOODS = indianFoods;

const TOKEN_ALIASES = {
  chick: ['chicken', 'chick'],
  chkn: ['chicken', 'chkn'],
  egg: ['eggs', 'egg'],
  eggs: ['eggs', 'egg'],
  veg: ['vegetable', 'veg'],
};

export function normalizeSearchTokens(query) {
  const cleaned = String(query || '').trim().toLowerCase();
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => TOKEN_ALIASES[token] || [token]);
}

export function matchesFoodQuery(item, query) {
  const tokenGroups = Array.isArray(query) ? query : normalizeSearchTokens(query);
  if (tokenGroups.length === 0) return true;
  if (!item || typeof item !== 'object') return false;
  const haystack = `${item.name || ''} ${item.description || ''} ${item.category || ''} ${item.origin || ''} ${item.brand || ''}`.toLowerCase();
  return tokenGroups.every((candidates) =>
    candidates.some((term) => haystack.includes(term))
  );
}

export function filterFoodsByQuery(foods, query) {
  const list = Array.isArray(foods) ? foods : [];
  const tokenGroups = normalizeSearchTokens(query);
  if (tokenGroups.length === 0) return list;
  return list.filter((item) => matchesFoodQuery(item, tokenGroups));
}
