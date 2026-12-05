import { describe, expect, it } from 'vitest';
import { scopesFor, scopeVisible, sendScopeLabels, sendScopeOf } from './workScope';

describe('M-R352 work scope', () => {
  it('owner all; dachi planet + dachi; anyone else planet; blocked nothing', () => {
    expect(scopesFor('owner')).toEqual(['planet', 'dachi', 'mine']);
    expect(scopesFor('dachi')).toEqual(['planet', 'dachi']);
    expect(scopesFor('other')).toEqual(['planet']);
    expect(scopesFor('blocked')).toEqual([]);
    // an unknown / missing scope reads as planet (the default of the works of before)
    expect(scopeVisible(null, 'other')).toBe(true);
  });
  it('the three buttons of each planet', () => {
    expect(sendScopeLabels('saturn')).toEqual({ planet: '土星に飛ばす', dachi: 'ダチに飛ばす', mine: 'マイレコードに飛ばす' });
    expect(sendScopeLabels('neptune').mine).toBe('マイゲームセンターに飛ばす');
  });
  it('the story flags, with the retired ones read through', () => {
    expect(sendScopeOf('saturn', { f_send_scope_d04: 'dachi' })).toBe('dachi');
    expect(sendScopeOf('saturn', {}, { 'd3.f_d04_fly': 'fly' })).toBe('planet');
    expect(sendScopeOf('jupiter', {}, { 'd4.f_d05_sent_jacket': 'keep' })).toBe('mine');
    expect(sendScopeOf('pluto', { f_send_scope_pluto: 'nobook' })).toBeNull();
    expect(sendScopeOf('uranus', {}, { 'd10.f_m_uranus_goods': 'displayed' })).toBe('planet');
    expect(sendScopeOf('mars', {})).toBeNull();
  });
});
