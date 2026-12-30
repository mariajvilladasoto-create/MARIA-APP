import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MarkdownView, markdownToPlainText } from '../components/common/MarkdownView';

describe('MarkdownView & markdownToPlainText', () => {
  it('renders bold, headings, lists and links without raw asterisks', () => {
    const md = `### Resumen de Química
El **enlace iónico** transfiere *electrones*.

- **Marca B1:** Atracción electrostática
- Ver [Cambridge Syllabus](https://www.cambridgeinternational.org)`;

    const { container } = render(<MarkdownView content={md} />);
    expect(container.textContent).not.toContain('**');
    expect(container.textContent).not.toContain('###');
    expect(container.querySelector('strong')?.textContent).toBe('enlace iónico');
    expect(container.querySelector('em')?.textContent).toBe('electrones');
    expect(screen.getByRole('link', { name: 'Cambridge Syllabus' }).getAttribute('href')).toBe(
      'https://www.cambridgeinternational.org'
    );
  });

  it('strips markdown formatting cleanly in markdownToPlainText', () => {
    const plain = markdownToPlainText('### Ideas Clave\n- **Fuerza:** `F = ma`\n- *Energía*');
    expect(plain).not.toContain('**');
    expect(plain).not.toContain('###');
    expect(plain).toContain('• Fuerza: F = ma');
    expect(plain).toContain('• Energía');
  });
});
