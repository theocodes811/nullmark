import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../App';

describe('App scaffold smoke test', () => {
  it('renders Nullmark shell', () => {
    render(<App />);
    expect(screen.getByText('Nullmark')).toBeInTheDocument();
  });
});
