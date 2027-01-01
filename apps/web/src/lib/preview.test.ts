import { expect, it } from 'vitest';
import { page } from '../../api/_shared';

it('never lets a title write its own HTML, and shows the KALA picture when there is nothing to show', () => {
  const html = page({ title: '"><script>x</script>', by: 'Ana', ai: 'made', picture: 'a/b.jpg' }, '/w/1', 'https://kala.example/api/picture?kind=work&id=1');
  expect(html).not.toContain('<script>');
  expect(html).toContain('Made by AI.');
  expect(html).toContain('https://kala.example/api/picture?kind=work&#38;id=1');
  expect(page(null, '/', 'x')).toContain('/share.png');
});
