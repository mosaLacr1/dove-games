import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  /** 出错时「回大厅」 */
  onExit(): void;
  /** 出错的游戏名，用于文案 */
  gameTitle: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
  info: ErrorInfo | null;
}

/**
 * 单个游戏的错误兜底：一个模块崩了，外壳（大厅 / 其他游戏）不受影响。
 */
export class GameErrorBoundary extends Component<Props, State> {
  state: State = { error: null, info: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ info });
    console.error(`[games] 「${this.props.gameTitle}」渲染失败`, error, info);
  }

  private reset = () => {
    this.setState({ error: null, info: null });
  };

  render() {
    const { error, info } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="panel error-panel">
        <h2>「{this.props.gameTitle}」出错了</h2>
        <p>游戏模块抛了一个异常，外壳还在，可以重试或回大厅换一款。</p>
        <pre>
          {error.message}
          {info?.componentStack ? `\n${info.componentStack.trim()}` : ''}
        </pre>
        <div className="actions">
          <button type="button" className="btn btn-primary btn-small" onClick={this.reset}>
            重试
          </button>
          <button type="button" className="btn btn-small" onClick={this.props.onExit}>
            回大厅
          </button>
        </div>
      </div>
    );
  }
}
