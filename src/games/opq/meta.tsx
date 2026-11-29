import type { GameMeta } from '../types';
import { DiceGlyph } from '../../kit';

export const meta: GameMeta = {
  title: '一页任务',
  tagline: '五颗骰子、一张表：凑骰型、算战力，打穿三幕。',
  description:
    '单人骰子 roguelike：掷 5 颗骰，用重掷凑出骰型，力量 × 精准 = 战力，超过敌人阈值就能赚钱逛商店，把骰面和骰型永久强化，最后挑战三只大斑鸠。',
  players: '单人',
  minutes: 45,
  tags: ['骰子', 'roguelike'],
  status: 'ready',
  order: 6,
  art: DiceGlyph,
  tone: 'gold',
};

export function Rules() {
  return (
    <>
      <p>
        你是一只斑鸠冒险者，带着 <strong>5 颗六面骰</strong>闯三幕：每幕 3 只捣蛋鸟 + 1 只大斑鸠，共 12 场。
        每场比一次「战力」——<strong>战力 = 总力量 × 总精准</strong>，达到敌人的<strong>阈值</strong>就赢，
        达到阈值的两倍就是<strong>大胜</strong>。赢来的金币拿去逛商店，把骰面和骰型永久强化。
      </p>

      <h3>一、开局</h3>
      <ol>
        <li>掷 5 颗骰。</li>
        <li>
          按点数分配强化：<strong>3 颗骰各 +1 力量</strong>、<strong>1 颗骰 +1 精准</strong>、
          <strong>1 颗骰 +1 金币</strong>。
        </li>
        <li>对每颗骰，在「骰面数值」表里「点数 × 所分配强化」的格子画线（本作会自动记账）。</li>
      </ol>
      <p className="small muted">
        例：掷出 1、2、3、4、5，你可以让 1/2/3 各 +1 力量、4 加 1 精准、5 加 1 金币。
      </p>

      <h3>二、每回合的三步</h3>

      <h4>第 1 步 · 战斗</h4>
      <ol>
        <li>掷 5 颗骰。</li>
        <li>
          用<strong>重掷</strong>凑出想要的组合：每场战斗开始有 <strong>3 次</strong>（装备 / 卷轴可以加），
          每次重掷可以换掉<strong>任意颗没被保留的骰子</strong>——一颗、几颗、全部都可以。
        </li>
        <li>重掷用完（或你满意了）之后，<strong>选一种骰型</strong>。只有参与该骰型的骰子计入，其余忽略。</li>
      </ol>
      <table>
        <thead>
          <tr>
            <th>骰型</th>
            <th>需要</th>
            <th>含义</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>对子</td>
            <td>2 颗</td>
            <td>两颗点数相同</td>
          </tr>
          <tr>
            <td>两对</td>
            <td>4 颗</td>
            <td>两组点数不同的对子</td>
          </tr>
          <tr>
            <td>三条</td>
            <td>3 颗</td>
            <td>三颗点数相同</td>
          </tr>
          <tr>
            <td>同奇偶</td>
            <td>5 颗</td>
            <td>五颗全是奇数且 1/3/5 都出现，或全是偶数且 2/4/6 都出现</td>
          </tr>
          <tr>
            <td>葫芦</td>
            <td>5 颗</td>
            <td>一个三条 + 一个点数不同的对子</td>
          </tr>
          <tr>
            <td>四条</td>
            <td>4 颗</td>
            <td>四颗点数相同</td>
          </tr>
          <tr>
            <td>五条</td>
            <td>5 颗</td>
            <td>五颗点数相同</td>
          </tr>
        </tbody>
      </table>
      <p className="small muted">
        五颗骰子通常能凑出好几种骰型，选哪种由你决定——界面上会把每种骰型的战力都算给你看。
      </p>

      <h4>第 2 步 · 算战力</h4>
      <ol>
        <li><strong>总力量</strong> = 所用骰面的力量之和 + 骰型自身的力量（+ 装备修正）。</li>
        <li><strong>总精准</strong> = 所用骰面的精准之和 + 骰型自身的精准（+ 装备修正）。</li>
        <li><strong>战力 = 总力量 × 总精准</strong>。</li>
      </ol>
      <p>
        <strong>两条硬规则：</strong>
      </p>
      <ul>
        <li>
          <strong>力量满 20 要「降档」</strong>：总力量 ≥ 20 时，先向下取整到 10 的倍数，再乘精准
          （26 → 20，39 → 30，41 → 40）。
        </li>
        <li>
          <strong>单项上限 20</strong>：任何一个骰面 / 骰型的力量、精准、金币，都不能超过 20。
          表上灰色的部分就是还没解锁的上限，强化到头就不能再加了。
        </li>
      </ul>
      <h4>示例（原作规则书同款）</h4>
      <p>
        多次重掷后掷出 <code>2 / 2 / 2 / 3 / 6</code>，选「三条 2」，3 和 6 忽略。
        骰面 2 每颗给 <strong>+2 力量、+2 精准</strong>，「三条」给 <strong>+3 精准</strong>。
        于是总力量 = 3×2 = <strong>6</strong>，总精准 = 3×2+3 = <strong>9</strong>，战力 = 6×9 = <strong>54</strong>。
      </p>

      <h4>第 3 步 · 结算</h4>
      <table>
        <thead>
          <tr>
            <th>结果</th>
            <th>条件</th>
            <th>收益</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>失败</td>
            <td>战力 ＜ 阈值</td>
            <td>只拿骰面与骰型的金币 → 商店掷 3 颗</td>
          </tr>
          <tr>
            <td>胜利</td>
            <td>战力 ≥ 阈值</td>
            <td>金币 + 每个<strong>没用掉的重掷</strong> ×3 → 商店掷 4 颗</td>
          </tr>
          <tr>
            <td>大胜</td>
            <td>战力 ≥ 阈值 ×2</td>
            <td>胜利的全部收益 + <strong>宝箱</strong> → 商店掷 5 颗</td>
          </tr>
        </tbody>
      </table>
      <p className="muted">
        打完一场（不管输赢）都会进入商店；<strong>对 Boss 失败，本局立即结束</strong>。
      </p>

      <h3>三、商店：把金币变成永久强化</h3>
      <p>先看这次掷了几颗商店骰子（失败 3 / 胜利 4 / 大胜 5），它们是「购买力」，用掉就没了。</p>
      <table>
        <thead>
          <tr>
            <th>商人</th>
            <th>怎么买</th>
            <th>卖什么</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>无面书记</td>
            <td>放 <strong>1 颗</strong>点数 = 商品左上角数字的骰子</td>
            <td>永久强化<strong>骰面</strong>（力量 / 精准 / 金币）</td>
          </tr>
          <tr>
            <td>药剂师</td>
            <td>同样放 1 颗对点数的骰子</td>
            <td>永久强化<strong>骰型</strong>（主要是精准）</td>
          </tr>
          <tr>
            <td>流浪斑鸠玛丽</td>
            <td>放 <strong>2 颗</strong>骰子，点数<strong>之和</strong> = 装备左上角数字</td>
            <td>装备，带一条一直生效的能力</td>
          </tr>
        </tbody>
      </table>
      <ul>
        <li>付款：扣掉商品右上角的金币，然后<strong>把那颗 / 那两颗骰子用掉</strong>。</li>
        <li>同一件书记 / 药剂商品<strong>可以重复买</strong>：放几颗骰子就能买几次。</li>
        <li><strong>每件装备每局只能拿一次</strong>（拿到后显示「已拥有」）。</li>
        <li>
          战斗中<strong>没花完的重掷</strong>可以在这里用：选一颗或几颗商店骰子，点「重掷选中的骰子」，
          每次消耗 1 次重掷。
        </li>
      </ul>

      <h3>四、钱袋与数值表</h3>
      <ul>
        <li>获得金币 = 往钱袋里画圈；花掉 = 划掉。被划掉的东西本局不再回来。</li>
        <li>右侧「骰面数值 / 骰型数值」实时显示你当前的数值，买完强化可以立刻对照。</li>
        <li>所有强化都是永久的，直到本局结束。</li>
      </ul>

      <h3>五、难度与无尽模式</h3>
      <ul>
        <li>
          <strong>原作阈值</strong>（默认）：完全照原游戏表——25/50/75/150、200/300/400/600、800/1100/1400/2000。
        </li>
        <li><strong>轻松模式</strong>：第三幕整体 ×0.75。</li>
        <li>击败第三名 Boss 后可以进<strong>无尽模式</strong>：跳过第一幕，从第二幕重新开始，所有阈值 ×10。</li>
      </ul>

      <h3>六、常见问题</h3>
      <ul>
        <li>
          <strong>点数明明不小，战力怎么这么低？</strong>
          战力是乘法。骰面 4 和 6 的精准是 0，只堆这类骰子，精准就会很小，战力上不去。
          想拉战力，力量和精准都要养。
        </li>
        <li>
          <strong>战力怎么被「砍」了？</strong>
          总力量 ≥ 20 会先向下取整到 10 的倍数（26 → 20），这是原作的规则，不是 bug。
        </li>
        <li>
          <strong>五颗骰子凑不出任何骰型？</strong>
          先重掷；重掷也花完了就只能「认输」，本场算失败。
        </li>
        <li>
          <strong>商店点不动？</strong>
          检查三件事：骰子点数对不对（装备要两颗之和）、金币够不够、装备是不是已经拥有了。
        </li>
        <li>
          <strong>重掷什么时候恢复？</strong>
          每场战斗开始时回满；没用完的可以带到该场之后的商店里用。
        </li>
      </ul>

      <h3>敌人阈值一览</h3>
      <table>
        <thead>
          <tr>
            <th>幕</th>
            <th>小怪</th>
            <th>Boss</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>蘑菇农场大逃亡</td>
            <td>25 / 50 / 75</td>
            <td>150</td>
          </tr>
          <tr>
            <td>塞壬的魅惑之歌</td>
            <td>200 / 300 / 400</td>
            <td>600</td>
          </tr>
          <tr>
            <td>贪心巨龙的觊觎</td>
            <td>800 / 1100 / 1400</td>
            <td>2000（轻松模式 1500）</td>
          </tr>
        </tbody>
      </table>
      <p className="small muted">
        进游戏后点顶部的「怎么玩」还有一份跟着界面走的新手引导，第一次进游戏会自动弹出来。
      </p>
    </>
  );
}
