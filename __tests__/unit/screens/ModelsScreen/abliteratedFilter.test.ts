/**
 * The Text tab's default list leaves "abliterated" variants out; a search can still name them.
 */
import { hideAbliteratedUnlessSearched } from '../../../../src/screens/ModelsScreen/useTextModels';

const models = [
  { id: 'org/plain-model', name: 'Plain model', description: 'A helpful chat model.' },
  { id: 'org/qwen-abliterated', name: 'Qwen Abliterated', description: 'Uncensored variant.' },
  { id: 'org/other', name: 'Other', description: 'Something else.' },
];

it('hides abliterated models from the default Text list', () => {
  expect(hideAbliteratedUnlessSearched(models, '').map(model => model.id)).toEqual([
    'org/plain-model',
    'org/other',
  ]);
});

it('shows abliterated models when the person searches', () => {
  expect(hideAbliteratedUnlessSearched(models, 'qwen').map(model => model.id)).toContain('org/qwen-abliterated');
  expect(hideAbliteratedUnlessSearched(models, 'abliterated')).toHaveLength(3);
});
