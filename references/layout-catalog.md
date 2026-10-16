# スライドレイアウト設計カタログ

このドキュメントは、スライドHTMLを作成する際にAIが参照する推奨レイアウト集です。
すべてのスライドは `1920 × 1080` の解像度を基準とし、画面外への要素はみ出し（スクロールバーの発生）を厳禁とします。

---

## 1. 基本骨格（HTMLテンプレート）

すべてのスライドは以下の基本構造を持ちます。

```html
<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>スライドタイトル</title>
  <link rel="stylesheet" href="../css/style.css">
  <script src="../js/slide.js"></script>
</head>
<body>
  <div class="slide-container">
    <header class="slide-header">
      <h1>スライドタイトル</h1>
      <div class="slide-logo"></div>
    </header>

    <main class="slide-content">
      <!-- 各レイアウトに応じたコンテンツ -->
    </main>
  </div>
</body>
</html>
```

---

## 2. 推奨レイアウトパターン

### パターンA: カードグリッド（2カラムまたは3カラム）
複数の特徴、観点、比較項目を並列に提示する際に最も推奨されるレイアウトです。

```html
<main class="slide-content">
  <div class="card-grid col-3">
    <div class="card">
      <div class="card-header">
        <span class="card-badge">観点 01</span>
        <h2 class="card-title">見出し項目</h2>
      </div>
      <div class="card-body">
        <p>ここに要点や詳細説明を記述します。改行は自然な位置で行います。</p>
      </div>
    </div>
    <!-- カードを並列配置 -->
  </div>
</main>
```

```css
.card-grid {
  display: grid;
  gap: 2rem;
  width: 100%;
  height: 100%;
  align-items: stretch;
}
.card-grid.col-3 {
  grid-template-columns: repeat(3, 1fr);
}
.card-grid.col-2 {
  grid-template-columns: repeat(2, 1fr);
}
.card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 1rem;
  padding: 2.5rem;
  display: flex;
  flex-direction: column;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
}
```

---

### パターンB: 2カラム対比（従来と課題、BeforeとAfter）
左右に対比構造を持たせ、変化や問題の所在を明確にするレイアウトです。

```html
<main class="slide-content">
  <div class="split-layout">
    <div class="split-pane pane-left">
      <h2 class="pane-title">従来の状況（課題）</h2>
      <ul class="bullet-list">
        <li>手順書が手作業前提で属人化している</li>
        <li>確認漏れや判断のブレが発生しやすい</li>
      </ul>
    </div>
    <div class="split-pane pane-right">
      <h2 class="pane-title">目指す姿（解決策）</h2>
      <ul class="bullet-list">
        <li>コードと自動化による再現性の確保</li>
        <li>視覚的フィードバックによる素早い合意</li>
      </ul>
    </div>
  </div>
</main>
```

```css
.split-layout {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3rem;
  width: 100%;
  height: 100%;
}
.split-pane {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 1rem;
  padding: 3rem;
}
```

---

### パターンC: 中央メッセージ強調（テイクアウェイ）
スライドの中盤や結びで、最も伝えたい一言メッセージを力強く提示するレイアウトです。

```html
<main class="slide-content">
  <div class="message-container">
    <div class="lead-badge">本セクションの結論</div>
    <h2 class="main-statement">
      手作業の自動化にとどまらず、<br>
      構造化されたモデルから検証ロジックを自律展開する
    </h2>
    <p class="sub-statement">
      設定値の正しさを保証するだけでなく、変化に強いテスト資産として継続運用します。
    </p>
  </div>
</main>
```

```css
.message-container {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  height: 100%;
  text-align: center;
  padding: 0 4rem;
}
.main-statement {
  font-size: 3rem;
  font-weight: 800;
  color: #0f172a;
  line-height: 1.4;
  margin-bottom: 2rem;
}
.sub-statement {
  font-size: 1.6rem;
  color: #475569;
  max-width: 1200px;
}
```

---

### パターンD: Canvas図解・インタラクティブアニメーション
JavaScript を用いて動的なフロー図や関係図を精密に描画するレイアウトです。

```html
<main class="slide-content">
  <canvas id="architecture-canvas" width="1760" height="760"></canvas>
</main>
<script>
  const canvas = document.getElementById('architecture-canvas');
  const ctx = canvas.getContext('2d');
  // 1760 × 760 のメイン描画領域に描画ロジックを実装
</script>
```

---

## 3. スタイリングとデザインの原則

1. **画面外はみ出しの厳禁**:
   - スクロールバーは表示されません。テキスト量が多い場合はフォントサイズを縮小するか、カード分割で分散させてください。
2. **絵文字装飾の禁止**:
   - 見出しやリスト項目に装飾目的の絵文字（ロケットや警告マーク等）を使用しないでください。アイコンが必要な場合は SVG またはシンプルな幾何学図形を用いてください。
3. **左ボーダー強調の禁止**:
   - カードや引用枠の左端のみに色付きボーダーを付与するスタイルは使用せず、全体を囲む繊細なボーダー（`border: 1px solid #e2e8f0`）を用いてください。
4. **ライトテーマ固定**:
   - 清潔感のある白背景（`#ffffff`）および淡いグレー（`#f8fafc`）を基調とし、黒背景のダークモードにはしないでください。
