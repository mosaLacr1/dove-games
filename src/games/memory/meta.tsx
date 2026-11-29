import type { GameMeta } from '../types';
import { CardsGlyph } from '../../kit';

export const meta: GameMeta = {
  title: '斑鸠翻牌',
  tagline: '翻开两张凑成一对，记性越好，用时越短。',
  description: '经典翻牌配对，图案全部来自这套线条画素材：地块、工具、斑鸠。',
  players: '单人',
  minutes: 3,
  tags: ['记忆', '休闲'],
  status: 'ready',
  order: 10,
  art: CardsGlyph,
  tone: 'diamond',
};

export function Rules() {
  return (
    <>
      <p>桌上摆着一副扣着的牌，每种图案各两张。把相同图案的两张依次翻开，就配对成功。</p>
      <h3>怎么玩</h3>
      <ol>
        <li>点一张牌翻开，再点第二张。</li>
        <li>两张图案相同：留下，算一对。</li>
        <li>不相同：看一眼，两张自动翻回去。</li>
        <li>所有牌配成对，这一局结束。</li>
      </ol>
      <h3>成绩</h3>
      <ul>
        <li>用时从第一次翻牌开始算，到最后一对配完结束。</li>
        <li>步数 = 翻开的「两张」次数，配错也算一步。</li>
        <li>每个难度单独记最佳用时，存在这台设备上。</li>
      </ul>
      <h3>难度</h3>
      <table>
        <thead>
          <tr>
            <th>难度</th>
            <th>对数</th>
            <th>牌数</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>4 对</td>
            <td>4</td>
            <td>8</td>
          </tr>
          <tr>
            <td>6 对</td>
            <td>6</td>
            <td>12</td>
          </tr>
          <tr>
            <td>8 对</td>
            <td>8</td>
            <td>16</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}
