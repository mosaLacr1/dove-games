import { describe, expect, it } from 'vitest';
import { parseHash } from './router';

describe('hash 路由', () => {
  it('空 hash 回大厅', () => {
    expect(parseHash('')).toEqual({ name: 'lobby' });
    expect(parseHash('#/')).toEqual({ name: 'lobby' });
    expect(parseHash('#')).toEqual({ name: 'lobby' });
  });

  it('#/g/<id> 打开游戏', () => {
    expect(parseHash('#/g/dove-war')).toEqual({ name: 'game', id: 'dove-war' });
    expect(parseHash('#/g/_template')).toEqual({ name: 'game', id: '_template' });
  });

  it('编码过的 id 会被解出来', () => {
    expect(parseHash(`#/g/${encodeURIComponent('斑鸠')}`)).toEqual({ name: 'game', id: '斑鸠' });
  });

  it('乱七八糟的 hash 都回大厅', () => {
    expect(parseHash('#/foo')).toEqual({ name: 'lobby' });
    expect(parseHash('#/g/')).toEqual({ name: 'lobby' });
    expect(parseHash('#/g/a/b')).toEqual({ name: 'lobby' });
  });
});
