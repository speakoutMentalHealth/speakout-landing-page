import {examples0} from './part0.js';
import {examples1} from './part1.js';

export function teaching(unit) {
  return examples0[unit.id] || examples1[unit.id] || '';
}
