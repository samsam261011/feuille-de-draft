import { describe, it, expect } from 'vitest';
import { parseSpeech } from '../src/engine/voice';

const brawlers = ['MORTIS', 'EL PRIMO', 'PIPER', 'MR. P', '8-BIT', 'R-T', 'COLT', 'COLETTE', 'JAE-YONG', 'LARRY & LAWRIE', 'THUNDER FROGS', 'GENE', 'GUS', 'KIT', 'ANGELO', 'BO'];
const maps = ['Hard Rock Mine', 'Gem Fort', 'Pinball Dreams', 'Out in the Open'];

describe('parseSpeech', () => {
  it('finds brawlers in order, even several in one sentence', () => {
    expect(parseSpeech('mortis et piper', brawlers, maps)).toEqual([{ kind: 'brawler', value: 'MORTIS' }, { kind: 'brawler', value: 'PIPER' }]);
  });
  it('matches multi-word and punctuated names', () => {
    expect(parseSpeech('el primo', brawlers, maps)[0].value).toBe('EL PRIMO');
    expect(parseSpeech('larry', brawlers, maps)[0].value).toBe('LARRY & LAWRIE');
    expect(parseSpeech('thunder frogs', brawlers, maps)[0].value).toBe('THUNDER FROGS');
  });
  it('understands French ways of saying names', () => {
    expect(parseSpeech('monsieur p', brawlers, maps)[0].value).toBe('MR. P');
    expect(parseSpeech('huit bit', brawlers, maps)[0].value).toBe('8-BIT');
    expect(parseSpeech('8 bits', brawlers, maps)[0].value).toBe('8-BIT');
    expect(parseSpeech('pipeur', brawlers, maps)[0].value).toBe('PIPER');
    expect(parseSpeech('jean', brawlers, maps)[0].value).toBe('GENE');
  });
  it('tolerates small recognition errors but not unrelated words', () => {
    expect(parseSpeech('mortisse', brawlers, maps)[0].value).toBe('MORTIS');
    expect(parseSpeech('bonjour', brawlers, maps)).toEqual([]);
  });
  it('does not confuse close names', () => {
    expect(parseSpeech('colette', brawlers, maps)[0].value).toBe('COLETTE');
    expect(parseSpeech('colt', brawlers, maps)[0].value).toBe('COLT');
  });
  it('recognises maps and commands', () => {
    expect(parseSpeech('hard rock mine', brawlers, maps)).toEqual([{ kind: 'map', value: 'Hard Rock Mine' }]);
    expect(parseSpeech('annule', brawlers, maps)).toEqual([{ kind: 'command', value: 'undo' }]);
    expect(parseSpeech('bans finis', brawlers, maps)).toEqual([{ kind: 'command', value: 'bans-done' }]);
    expect(parseSpeech('nouveau draft', brawlers, maps)).toEqual([{ kind: 'command', value: 'reset' }]);
  });
});
