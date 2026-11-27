import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CommandPalette } from '../components/common/CommandPalette';
import { InspectorRail } from '../components/editor/InspectorRail';
import { LandingPage } from '../components/landing/LandingPage';
import { computeLuhnCheckDigit } from '../engine';
import { useNullmarkStore } from '../store/useNullmarkStore';
import { selectActiveScanData } from '../utils/analyticsSelectors';

describe('UI Components & Store Integration', () => {
  beforeEach(() => {
    useNullmarkStore.getState().resetSession({ clearAudit: true });
  });

  it('renders LandingPage, cycles Live Specimen modes, and enters workspace', () => {
    render(<LandingPage />);
    expect(
      screen.getByText('Your sensitive data. Your browser. Your control.'),
    ).toBeInTheDocument();

    const partialRadio = screen.getByRole('radio', { name: 'Partial' });
    fireEvent.click(partialRadio);
    expect(partialRadio).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('p******@example.com')).toBeInTheDocument();

    const fullRadio = screen.getByRole('radio', { name: 'Full' });
    fireEvent.click(fullRadio);
    expect(screen.getAllByText('[REDACTED]').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Open Workspace/i }));
    expect(useNullmarkStore.getState().showLanding).toBe(false);
    expect(useNullmarkStore.getState().activeView).toBe('dashboard');
  });

  it('filters and executes commands in CommandPalette', () => {
    const onClose = vi.fn();
    const onCopy = vi.fn();

    render(<CommandPalette onClose={onClose} onCopySanitized={onCopy} />);
    const input = screen.getByLabelText('Search commands');
    fireEvent.change(input, { target: { value: 'Full Block' } });

    const option = screen.getByRole('option', {
      name: /Mode: Full Block Redaction/i,
    });
    fireEvent.click(option);

    expect(useNullmarkStore.getState().mode).toBe('FULL_MASK');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders live Luhn Mod-10 digit proof in InspectorRail for valid and rejected cards', () => {
    const validPrefix = '453275627962453';
    const validCard = `${validPrefix}${computeLuhnCheckDigit(validPrefix)}`;
    const invalidCard = `${validPrefix}${(computeLuhnCheckDigit(validPrefix) + 1) % 10}`;
    const text = `Card ${validCard} and Order ${invalidCard}`;

    useNullmarkStore.setState({
      documentFormat: 'text',
      inputText: text,
      detection: {
        entities: [
          {
            id: 'ent_card_1',
            type: 'CREDIT_CARD',
            value: validCard,
            canonical: validCard,
            start: 5,
            end: 5 + validCard.length,
            status: 'CHECKSUM_VALID',
            confidence: 'High',
            metadata: { network: 'Visa' },
          },
        ],
        rejected: [
          {
            id: 'rej_card_1',
            type: 'CREDIT_CARD',
            value: invalidCard,
            start: text.indexOf(invalidCard),
            end: text.indexOf(invalidCard) + invalidCard.length,
            reason: 'LUHN_FAILED',
            detail: 'Luhn mod-10 failed',
          },
        ],
        stats: { candidatesExamined: 2, durationMs: 0.5 },
      },
      selectedEntityId: 'ent_card_1',
      selectedRejectedId: null,
    });

    render(<InspectorRail />);
    expect(screen.getByText('LUHN MOD-10 PROOF')).toBeInTheDocument();
    expect(screen.getByText(/mod 10 = 0/)).toBeInTheDocument();

    // Click rejected candidate in list to inspect Luhn failure proof
    fireEvent.click(screen.getByRole('button', { name: /CRD · LUHN_FAILED/i }));
    expect(screen.getByText(/≠ 0/)).toBeInTheDocument();
  });

  it('selectActiveScanData extracts text or CSV entities uniformly and loadPresetText updates state', () => {
    const textResult = selectActiveScanData(
      'text',
      { entities: [], rejected: [] },
      null,
    );
    expect(textResult.entities).toEqual([]);

    const store = useNullmarkStore.getState();
    store.loadPresetText('clinical');
    expect(useNullmarkStore.getState().showLanding).toBe(false);
    expect(useNullmarkStore.getState().inputText).toContain('CLINICAL INTAKE NOTE');

    store.loadPresetText('resume');
    expect(useNullmarkStore.getState().inputText).toContain('CANDIDATE DOSSIER');
  });
});
