"use client";

export default function PageError() {
  return (
    <main id="main-content" className="tx-recovery" role="alert">
      <h1>暂时无法打开页面</h1>
      <p>请检查网络后重试。如刚才已提交，请先核对记录。</p>
      <button type="button" onClick={() => window.location.reload()}>重新读取</button>
    </main>
  );
}
