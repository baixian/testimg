export function GlobalLoadingScreen() {
  return (
    <div className="boot-loading" role="status" aria-live="polite">
      <div className="boot-loading__ambient" aria-hidden="true" />
      <div className="boot-loading__panel">
        <div className="boot-loading__mark" aria-hidden="true">
          <span className="boot-loading__mark-text">AI</span>
          <span className="boot-loading__mark-dot" />
        </div>
        <div className="boot-loading__copy">
          <p className="boot-loading__eyebrow">Image Studio</p>
          <h1 className="boot-loading__title">正在载入工作台</h1>
          <p className="boot-loading__hint">准备场景配置、主题状态与本地数据…</p>
        </div>
        <div className="boot-loading__meter" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
