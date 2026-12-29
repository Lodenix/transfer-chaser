import { describe, expect, it } from 'vitest';
import { type MatchableCase, matchReply } from './match.js';

const cases: MatchableCase[] = [
  { id: 'case-7', code: 'CH-0007', reference: 'NIP-000012345678', status: 'awaiting_ack' },
  { id: 'case-8', code: 'CH-0008', reference: '100004261229081500', status: 'first_review' },
  { id: 'case-9', code: 'CH-0009', reference: 'TRF99887766', status: 'closed' },
  { id: 'case-10', code: 'CH-0010', reference: 'ABC12', status: 'awaiting_ack' },
];

describe('matchReply', () => {
  it('matches by the case code in the subject first', () => {
    expect(
      matchReply(
        { subject: 'RE: Failed transfer [CH-0007]', text: 'Ref 100004261229081500' },
        cases,
      ),
    ).toEqual({ case_id: 'case-7', by: 'code' });
  });

  it('ignores case and surrounding text in the code', () => {
    expect(matchReply({ subject: 'Re: ch-0008 complaint', text: '' }, cases)).toEqual({
      case_id: 'case-8',
      by: 'code',
    });
  });

  it('skips an unknown code and falls back to the reference', () => {
    expect(
      matchReply(
        { subject: 'CH-9999', text: 'Your complaint on NIP 0000 1234 5678 is logged' },
        cases,
      ),
    ).toEqual({ case_id: 'case-7', by: 'reference' });
  });

  it('finds the reference in the body when the bank drops the code', () => {
    expect(
      matchReply(
        { subject: 'Complaint received', text: 'Session ID: 100004261229081500. Ticket 5521.' },
        cases,
      ),
    ).toEqual({ case_id: 'case-8', by: 'reference' });
  });

  it('files a reply that quotes a closed case code under that case', () => {
    expect(matchReply({ subject: 'Re: CH-0009', text: '' }, cases)).toEqual({
      case_id: 'case-9',
      by: 'code',
    });
  });

  it('never matches a closed case by reference', () => {
    expect(matchReply({ subject: 'Update', text: 'TRF99887766' }, cases).case_id).toBeNull();
  });

  it('ignores references too short to trust', () => {
    expect(matchReply({ subject: 'Update', text: 'ABC12' }, cases).case_id).toBeNull();
  });

  it('leaves the email unmatched when two cases fit', () => {
    const match = matchReply(
      { subject: 'Two complaints', text: 'NIP000012345678 and 100004261229081500' },
      cases,
    );
    expect(match).toEqual({
      case_id: null,
      by: 'none',
      reason: 'The email mentions references from several cases.',
    });
  });

  it('leaves the email unmatched when nothing fits', () => {
    expect(matchReply({ subject: 'Hello', text: 'How can we help?' }, cases).by).toBe('none');
  });
});
