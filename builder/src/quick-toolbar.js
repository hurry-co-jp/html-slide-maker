/**
 * QuickToolbarManager
 * フローティングクイック操作バーの生成・DOM構築・位置追従・書式コピペを管理するクラス
 */
class QuickToolbarManager {
  constructor(app) {
    this.app = app;
    this.toolbar = document.getElementById('floating-quick-toolbar');
  }

  // フローティングツールバーの位置追従計算
  updatePosition() {
    const tb = this.toolbar || document.getElementById('floating-quick-toolbar');
    if (!tb || tb.style.display === 'none' || !this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type === 'drawing') {
      tb.style.display = 'none';
      return;
    }

    const cx = elem.x + elem.width / 2;
    const cy = elem.y + elem.height / 2;
    const rad = ((elem.rotation || 0) * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);

    // 回転後の4頂点から最上点（minY）と最下点（maxY）を算出
    const halfW = elem.width / 2;
    const halfH = elem.height / 2;
    const corners = [
      { x: -halfW, y: -halfH },
      { x: halfW, y: -halfH },
      { x: halfW, y: halfH },
      { x: -halfW, y: halfH }
    ];

    let minY = Infinity;
    let maxY = -Infinity;
    corners.forEach(c => {
      const rotY = cy + c.x * sinR + c.y * cosR;
      if (rotY < minY) minY = rotY;
      if (rotY > maxY) maxY = rotY;
    });

    let tbX = cx;
    let tbY = minY - 36;
    let isFlipped = false;

    // スライド上部枠外にはみ出る場合は要素の下側に反転表示
    if (tbY < 50) {
      tbY = maxY + 16;
      isFlipped = true;
    }

    tb.classList.toggle('flipped-bottom', isFlipped);
    tb.style.left = `${Math.round(tbX)}px`;
    tb.style.top = `${Math.round(tbY)}px`;
  }

  // 区切り要素の作成
  createQuickDivider() {
    const d = document.createElement('div');
    d.className = 'quick-toolbar-divider';
    return d;
  }

  // 書式コピー＆ペーストボタンの追加ヘルパー
  appendCopyPasteStyleButtons(targetRow, elem) {
    const btnCopy = document.createElement('button');
    btnCopy.className = 'quick-toolbar-btn';
    btnCopy.title = '書式をコピー (Ctrl+Alt+C)';
    btnCopy.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18.375 2.625 3 3-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/><path d="M9 14 5 18a2.5 2.5 0 0 0 3.5 3.5l4-4"/></svg>`;
    btnCopy.onclick = (e) => {
      e.stopPropagation();
      this.app.copyElementStyle();
    };
    targetRow.appendChild(btnCopy);

    const btnPaste = document.createElement('button');
    const canPaste = !!this.app.copiedStyle;
    btnPaste.className = `quick-toolbar-btn ${!canPaste ? 'disabled' : ''}`;
    btnPaste.style.opacity = canPaste ? '1.0' : '0.4';
    btnPaste.title = canPaste ? '書式を貼り付け (Ctrl+Alt+V)' : '書式がまだコピーされていません';
    btnPaste.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="m9 14 2 2 4-4"/></svg>`;
    btnPaste.onclick = (e) => {
      e.stopPropagation();
      if (canPaste) this.app.pasteElementStyle();
    };
    targetRow.appendChild(btnPaste);
  }

  // 共通アクションボタンの追加ヘルパー（複製・削除・詳細プロパティ）
  appendCommonActionButtons(targetRow, elem) {
    const btnDup = document.createElement('button');
    btnDup.className = 'quick-toolbar-btn';
    btnDup.title = '複製 (Ctrlドラッグでも複製可)';
    btnDup.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
    btnDup.onclick = (e) => {
      e.stopPropagation();
      this.app.duplicateElement(elem.id);
    };
    targetRow.appendChild(btnDup);

    const btnDel = document.createElement('button');
    btnDel.className = 'quick-toolbar-btn btn-danger';
    btnDel.title = '削除 (Delete)';
    btnDel.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`;
    btnDel.onclick = (e) => {
      e.stopPropagation();
      this.app.deleteSelectedElement();
    };
    targetRow.appendChild(btnDel);

    const btnGear = document.createElement('button');
    btnGear.className = 'quick-toolbar-btn';
    btnGear.title = '詳細プロパティ';
    btnGear.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
    btnGear.onclick = (e) => {
      e.stopPropagation();
      if (this.app.layerManager) this.app.layerManager.openLayerPropsModal(elem.id);
    };
    targetRow.appendChild(btnGear);
  }

  // 回転・反転ボタングループの追加
  appendRotateFlipButtons(targetRow, elem) {
    const btnRotCcw = document.createElement('button');
    btnRotCcw.className = 'quick-toolbar-btn';
    btnRotCcw.title = '左へ90°回転（反時計回り）';
    btnRotCcw.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`;
    btnRotCcw.onclick = (e) => {
      e.stopPropagation();
      this.app.rotateSelectedElement(-90);
      this.updatePosition();
    };
    targetRow.appendChild(btnRotCcw);

    const btnRotCw = document.createElement('button');
    btnRotCw.className = 'quick-toolbar-btn';
    btnRotCw.title = '右へ90°回転（時計回り）';
    btnRotCw.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>`;
    btnRotCw.onclick = (e) => {
      e.stopPropagation();
      this.app.rotateSelectedElement(90);
      this.updatePosition();
    };
    targetRow.appendChild(btnRotCw);

    const btnFlipH = document.createElement('button');
    btnFlipH.className = `quick-toolbar-btn ${elem.flipH ? 'active' : ''}`;
    btnFlipH.title = '左右反転（水平反転）';
    btnFlipH.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 7 5 5-5 5V7"/><path d="m21 7-5 5 5 5V7"/><path d="M12 20v2"/><path d="M12 14v2"/><path d="M12 8v2"/><path d="M12 2v2"/></svg>`;
    btnFlipH.onclick = (e) => {
      e.stopPropagation();
      this.app.flipSelectedElementH();
      btnFlipH.classList.toggle('active', !!elem.flipH);
      this.updatePosition();
    };
    targetRow.appendChild(btnFlipH);

    const btnFlipV = document.createElement('button');
    btnFlipV.className = `quick-toolbar-btn ${elem.flipV ? 'active' : ''}`;
    btnFlipV.title = '上下反転（垂直反転）';
    btnFlipV.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 3 5 5 5-5H7"/><path d="m7 21 5-5 5 5H7"/><path d="M20 12h2"/><path d="M14 12h2"/><path d="M8 12h2"/><path d="M2 12h2"/></svg>`;
    btnFlipV.onclick = (e) => {
      e.stopPropagation();
      this.app.flipSelectedElementV();
      btnFlipV.classList.toggle('active', !!elem.flipV);
      this.updatePosition();
    };
    targetRow.appendChild(btnFlipV);
  }

  // フローティングクイック操作バーの更新描画（2段構成）
  update() {
    const tb = this.toolbar || document.getElementById('floating-quick-toolbar');
    if (!tb) return;

    if (!this.app.selectedElementId) {
      tb.style.display = 'none';
      return;
    }

    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type === 'drawing') {
      tb.style.display = 'none';
      return;
    }

    tb.innerHTML = '';
    tb.style.display = 'flex';

    // 2段構造（上段: 主要スタイル・書式・コピペ / 下段: 枠線・装飾・変形・共通操作）
    const rowTop = document.createElement('div');
    rowTop.className = 'quick-toolbar-row';

    const rowBottom = document.createElement('div');
    rowBottom.className = 'quick-toolbar-row';

    if (elem.type === 'text') {
      // --- 上段: 文字書式・文字揃え・書式コピペ ---
      // 1. サイズ減少（−）
      const btnMinus = document.createElement('button');
      btnMinus.className = 'quick-toolbar-btn';
      btnMinus.id = 'quick-btn-font-minus';
      btnMinus.title = '文字サイズを小さく (-4px)';
      btnMinus.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      btnMinus.onclick = (e) => {
        e.stopPropagation();
        this.app.stepTextFontSize(-4);
      };
      rowTop.appendChild(btnMinus);

      // 2. 文字サイズ選択（セレクトボックス）
      const selSize = document.createElement('select');
      selSize.className = 'quick-toolbar-select';
      selSize.id = 'quick-text-size-select';
      selSize.title = '文字サイズを選択';
      const fontSizes = [12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 120];
      const curSize = elem.fontSize || 32;
      if (!fontSizes.includes(curSize)) {
        fontSizes.push(curSize);
        fontSizes.sort((a, b) => a - b);
      }
      fontSizes.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = `${s}px`;
        if (s === curSize) opt.selected = true;
        selSize.appendChild(opt);
      });
      selSize.onchange = (e) => {
        e.stopPropagation();
        const next = parseInt(selSize.value, 10) || 32;
        this.app.setTextFontSize(next);
      };
      rowTop.appendChild(selSize);

      // 3. サイズ増加（＋）
      const btnPlus = document.createElement('button');
      btnPlus.className = 'quick-toolbar-btn';
      btnPlus.id = 'quick-btn-font-plus';
      btnPlus.title = '文字サイズを大きく (+4px)';
      btnPlus.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      btnPlus.onclick = (e) => {
        e.stopPropagation();
        this.app.stepTextFontSize(4);
      };
      rowTop.appendChild(btnPlus);

      rowTop.appendChild(this.createQuickDivider());

      // 4. 太字切り替え
      const btnBold = document.createElement('button');
      btnBold.className = `quick-toolbar-btn ${elem.fontWeight === 'bold' ? 'active' : ''}`;
      btnBold.id = 'quick-btn-font-bold';
      btnBold.title = '太字切り替え';
      btnBold.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/></svg>`;
      btnBold.onclick = (e) => {
        e.stopPropagation();
        elem.fontWeight = elem.fontWeight === 'bold' ? 'normal' : 'bold';
        btnBold.classList.toggle('active', elem.fontWeight === 'bold');
        const textDiv = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"] .slide-text-content`);
        if (textDiv) textDiv.style.fontWeight = elem.fontWeight;
      };
      rowTop.appendChild(btnBold);

      // 5. 文字色ピッカー
      const colorWrap = document.createElement('div');
      colorWrap.className = 'quick-toolbar-color-wrap';
      colorWrap.title = '文字色';
      const colorPrev = document.createElement('div');
      colorPrev.className = 'quick-toolbar-color-preview';
      colorPrev.style.backgroundColor = elem.color || '#1e293b';
      const colorInp = document.createElement('input');
      colorInp.type = 'color';
      colorInp.className = 'quick-toolbar-color-input';
      colorInp.value = (elem.color && elem.color.startsWith('#') && elem.color.length === 7) ? elem.color : '#1e293b';
      colorInp.oninput = (e) => {
        e.stopPropagation();
        elem.color = colorInp.value;
        colorPrev.style.backgroundColor = elem.color;
        const textDiv = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"] .slide-text-content`);
        if (textDiv) textDiv.style.color = elem.color;
      };
      colorWrap.appendChild(colorPrev);
      colorWrap.appendChild(colorInp);
      rowTop.appendChild(colorWrap);

      rowTop.appendChild(this.createQuickDivider());

      // 6. 文字揃え（左揃え・中央揃え・右揃え）
      const aligns = [
        { id: 'left', title: '左揃え', svg: '<line x1="21" y1="6" x2="3" y2="6"/><line x1="15" y1="12" x2="3" y2="12"/><line x1="17" y1="18" x2="3" y2="18"/>' },
        { id: 'center', title: '中央揃え', svg: '<line x1="18" y1="6" x2="6" y2="6"/><line x1="21" y1="12" x2="3" y2="12"/><line x1="18" y1="18" x2="6" y2="18"/>' },
        { id: 'right', title: '右揃え', svg: '<line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="12" x2="9" y2="12"/><line x1="21" y1="18" x2="7" y2="18"/>' }
      ];
      const curAlign = elem.textAlign || 'left';
      aligns.forEach(a => {
        const btnAlign = document.createElement('button');
        btnAlign.className = `quick-toolbar-btn ${curAlign === a.id ? 'active' : ''}`;
        btnAlign.title = a.title;
        btnAlign.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${a.svg}</svg>`;
        btnAlign.onclick = (e) => {
          e.stopPropagation();
          this.app.updateTextElement(elem.id, { textAlign: a.id });
          this.update();
        };
        rowTop.appendChild(btnAlign);
      });

      // 7. 枠の幅を文字に合わせる
      const btnFit = document.createElement('button');
      btnFit.className = 'quick-toolbar-btn';
      btnFit.id = 'quick-btn-font-fit';
      btnFit.title = '枠の幅を文字に合わせる';
      btnFit.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h5m0 0l-2-2m2 2l-2 2"/><path d="M20 12h-5m0 0l2-2m-2 2l2 2"/><line x1="9" y1="5" x2="9" y2="19"/><line x1="15" y1="5" x2="15" y2="19"/></svg>`;
      btnFit.onclick = (e) => {
        e.stopPropagation();
        this.app.fitTextElementToContent(elem.id);
      };
      rowTop.appendChild(btnFit);

      // 書式コピー＆ペースト
      rowTop.appendChild(this.createQuickDivider());
      this.appendCopyPasteStyleButtons(rowTop, elem);

      // --- 下段: 枠線・背景・変形・共通アクション ---
      // 8. 枠線の太さ（− / セレクト / ＋）
      const btnMinusBorder = document.createElement('button');
      btnMinusBorder.className = 'quick-toolbar-btn';
      btnMinusBorder.title = '枠線を細く (-1px)';
      btnMinusBorder.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      btnMinusBorder.onclick = (e) => {
        e.stopPropagation();
        this.app.stepTextBorderWidth(-1);
      };
      rowBottom.appendChild(btnMinusBorder);

      const selBorder = document.createElement('select');
      selBorder.className = 'quick-toolbar-select';
      selBorder.id = 'quick-text-border-select';
      selBorder.title = '枠線の太さを選択';
      const borderWidths = [0, 1, 2, 3, 4, 6, 8];
      const curBorderW = elem.borderWidth !== undefined ? elem.borderWidth : 0;
      borderWidths.forEach(bw => {
        const opt = document.createElement('option');
        opt.value = String(bw);
        opt.textContent = bw === 0 ? '枠なし' : `${bw}px`;
        selBorder.appendChild(opt);
      });
      this.app.syncSelectValue(selBorder, curBorderW, 'px');
      selBorder.onchange = (e) => {
        e.stopPropagation();
        const next = parseInt(selBorder.value, 10) || 0;
        this.app.updateTextElement(elem.id, { borderWidth: next });
      };
      rowBottom.appendChild(selBorder);

      const btnPlusBorder = document.createElement('button');
      btnPlusBorder.className = 'quick-toolbar-btn';
      btnPlusBorder.title = '枠線を太く (+1px)';
      btnPlusBorder.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      btnPlusBorder.onclick = (e) => {
        e.stopPropagation();
        this.app.stepTextBorderWidth(1);
      };
      rowBottom.appendChild(btnPlusBorder);

      // 9. 枠線の色ピッカー
      const strokeWrap = document.createElement('div');
      strokeWrap.className = 'quick-toolbar-color-wrap';
      strokeWrap.title = '枠線の色';
      const strokePrev = document.createElement('div');
      strokePrev.className = 'quick-toolbar-color-preview';
      strokePrev.style.backgroundColor = elem.borderColor || '#1e293b';
      const strokeInp = document.createElement('input');
      strokeInp.type = 'color';
      strokeInp.className = 'quick-toolbar-color-input';
      strokeInp.value = (elem.borderColor && elem.borderColor.startsWith('#') && elem.borderColor.length === 7) ? elem.borderColor : '#1e293b';
      strokeInp.oninput = (e) => {
        e.stopPropagation();
        this.app.updateTextElement(elem.id, { borderColor: strokeInp.value });
        strokePrev.style.backgroundColor = strokeInp.value;
      };
      strokeWrap.appendChild(strokePrev);
      strokeWrap.appendChild(strokeInp);
      rowBottom.appendChild(strokeWrap);

      rowBottom.appendChild(this.createQuickDivider());

      // 10. 背景塗りつぶし色ピッカー
      const bgWrap = document.createElement('div');
      bgWrap.className = 'quick-toolbar-color-wrap';
      bgWrap.title = '背景色';
      const bgPrev = document.createElement('div');
      bgPrev.className = 'quick-toolbar-color-preview';
      bgPrev.style.backgroundColor = (elem.backgroundColor && elem.backgroundColor !== 'transparent') ? elem.backgroundColor : '#ffffff';
      if (!elem.backgroundColor || elem.backgroundColor === 'transparent') {
        bgPrev.style.backgroundImage = 'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)';
        bgPrev.style.backgroundSize = '8px 8px';
      }
      const bgInp = document.createElement('input');
      bgInp.type = 'color';
      bgInp.className = 'quick-toolbar-color-input';
      bgInp.value = (elem.backgroundColor && elem.backgroundColor.startsWith('#') && elem.backgroundColor.length === 7) ? elem.backgroundColor : '#ffffff';
      bgInp.oninput = (e) => {
        e.stopPropagation();
        this.app.updateTextElement(elem.id, { backgroundColor: bgInp.value });
        bgPrev.style.backgroundImage = 'none';
        bgPrev.style.backgroundColor = bgInp.value;
      };
      bgWrap.appendChild(bgPrev);
      bgWrap.appendChild(bgInp);
      rowBottom.appendChild(bgWrap);

      // 背景透明化ボタン
      const btnClearBg = document.createElement('button');
      btnClearBg.className = 'quick-toolbar-btn';
      btnClearBg.title = '背景を透明にする';
      btnClearBg.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`;
      btnClearBg.onclick = (e) => {
        e.stopPropagation();
        this.app.updateTextElement(elem.id, { backgroundColor: 'transparent' });
      };
      rowBottom.appendChild(btnClearBg);

      // 11. 角丸セレクト
      const selRadius = document.createElement('select');
      selRadius.className = 'quick-toolbar-select';
      selRadius.id = 'quick-text-radius-select';
      selRadius.title = '角丸の大きさを選択';
      const radiuses = [0, 4, 8, 12, 16, 24];
      const curR = elem.borderRadius !== undefined ? elem.borderRadius : 8;
      radiuses.forEach(r => {
        const opt = document.createElement('option');
        opt.value = String(r);
        opt.textContent = r === 0 ? '直角' : `丸み ${r}px`;
        selRadius.appendChild(opt);
      });
      this.app.syncSelectValue(selRadius, curR, 'px');
      selRadius.onchange = (e) => {
        e.stopPropagation();
        const next = parseInt(selRadius.value, 10) || 0;
        this.app.updateTextElement(elem.id, { borderRadius: next });
      };
      rowBottom.appendChild(selRadius);

      // テキスト用の回転・反転
      rowBottom.appendChild(this.createQuickDivider());
      this.appendRotateFlipButtons(rowBottom, elem);

      // 共通アクション
      rowBottom.appendChild(this.createQuickDivider());
      this.appendCommonActionButtons(rowBottom, elem);
    } else if (elem.type === 'image') {
      // --- 画像 / SVGアイコン ---
      if (elem.isSvgIcon) {
        // 上段: SVGアイコン専用（太さ調整 ＋ アイコン色ピッカー ＋ 書式コピペ）
        const btnMinus = document.createElement('button');
        btnMinus.className = 'quick-toolbar-btn';
        btnMinus.title = '線の太さを細く (-0.5px)';
        btnMinus.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        btnMinus.onclick = (e) => {
          e.stopPropagation();
          this.app.stepSvgStrokeWidth(-0.5);
        };
        rowTop.appendChild(btnMinus);

        const selWidth = document.createElement('select');
        selWidth.className = 'quick-toolbar-select';
        selWidth.title = '線の太さを選択';
        const widths = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
        const curW = elem.strokeWidth || 2;
        if (!widths.includes(curW)) {
          widths.push(curW);
          widths.sort((a, b) => a - b);
        }
        widths.forEach(w => {
          const opt = document.createElement('option');
          opt.value = w;
          opt.textContent = `${w}px`;
          if (w === curW) opt.selected = true;
          selWidth.appendChild(opt);
        });
        selWidth.onchange = (e) => {
          e.stopPropagation();
          const next = parseFloat(selWidth.value) || 2;
          this.app.updateSvgIcon(elem.id, { strokeWidth: next });
        };
        rowTop.appendChild(selWidth);

        const btnPlus = document.createElement('button');
        btnPlus.className = 'quick-toolbar-btn';
        btnPlus.title = '線の太さを太く (+0.5px)';
        btnPlus.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        btnPlus.onclick = (e) => {
          e.stopPropagation();
          this.app.stepSvgStrokeWidth(0.5);
        };
        rowTop.appendChild(btnPlus);

        rowTop.appendChild(this.createQuickDivider());

        // SVGアイコン専用：色ピッカー
        const colorWrap = document.createElement('div');
        colorWrap.className = 'quick-toolbar-color-wrap';
        colorWrap.title = 'アイコン色';
        const colorPrev = document.createElement('div');
        colorPrev.className = 'quick-toolbar-color-preview';
        colorPrev.style.backgroundColor = elem.strokeColor || '#1e293b';
        const colorInp = document.createElement('input');
        colorInp.type = 'color';
        colorInp.className = 'quick-toolbar-color-input';
        colorInp.value = (elem.strokeColor && elem.strokeColor.startsWith('#') && elem.strokeColor.length === 7) ? elem.strokeColor : '#1e293b';
        colorInp.oninput = (e) => {
          e.stopPropagation();
          this.app.updateSvgIcon(elem.id, { strokeColor: colorInp.value });
          colorPrev.style.backgroundColor = colorInp.value;
        };
        colorWrap.appendChild(colorPrev);
        colorWrap.appendChild(colorInp);
        rowTop.appendChild(colorWrap);

        rowTop.appendChild(this.createQuickDivider());
        this.appendCopyPasteStyleButtons(rowTop, elem);
      }

      // 画像・素材用の回転・反転
      const targetTransformRow = elem.isSvgIcon ? rowBottom : rowTop;
      this.appendRotateFlipButtons(targetTransformRow, elem);

      // 下段: 共通アクション
      if (elem.isSvgIcon) {
        rowBottom.appendChild(this.createQuickDivider());
      }
      this.appendCommonActionButtons(rowBottom, elem);
    } else if (elem.type === 'shape') {
      const isLineLike = elem.shapeType === 'line' || elem.shapeType === 'arrow';
      const isRect = elem.shapeType === 'rect';
      const isCircle = elem.shapeType === 'circle';

      // --- 上段: 線の太さ/枠線太さ・枠線色・四角形角丸・書式コピペ ---
      // 1. 線の太さ / 枠線の太さ（− / 太さセレクト / ＋）
      const btnMinusW = document.createElement('button');
      btnMinusW.className = 'quick-toolbar-btn';
      btnMinusW.title = isLineLike ? '線を細く (-0.5px)' : '枠線を細く (-0.5px)';
      btnMinusW.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      btnMinusW.onclick = (e) => {
        e.stopPropagation();
        this.app.stepShapeStrokeWidth(-0.5);
      };
      rowTop.appendChild(btnMinusW);

      const selWidth = document.createElement('select');
      selWidth.className = 'quick-toolbar-select';
      selWidth.id = 'quick-shape-width-select';
      selWidth.title = isLineLike ? '線の太さを選択' : '枠線の太さを選択';
      const widths = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16];
      const curW = elem.strokeWidth !== undefined ? elem.strokeWidth : 2;
      widths.forEach(w => {
        const opt = document.createElement('option');
        opt.value = String(w);
        opt.textContent = `${w}px`;
        selWidth.appendChild(opt);
      });
      this.app.syncSelectValue(selWidth, curW, 'px');
      selWidth.onchange = (e) => {
        e.stopPropagation();
        const next = parseFloat(selWidth.value) || 2;
        this.app.updateShapeElement(elem.id, { strokeWidth: next });
      };
      rowTop.appendChild(selWidth);

      const btnPlusW = document.createElement('button');
      btnPlusW.className = 'quick-toolbar-btn';
      btnPlusW.title = isLineLike ? '線を太く (+0.5px)' : '枠線を太く (+0.5px)';
      btnPlusW.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      btnPlusW.onclick = (e) => {
        e.stopPropagation();
        this.app.stepShapeStrokeWidth(0.5);
      };
      rowTop.appendChild(btnPlusW);

      // 枠線色 / 線の色ピッカー
      const strokeWrap = document.createElement('div');
      strokeWrap.className = 'quick-toolbar-color-wrap';
      strokeWrap.title = isLineLike ? '線の色' : '枠線の色';
      const strokePrev = document.createElement('div');
      strokePrev.className = 'quick-toolbar-color-preview';
      strokePrev.style.backgroundColor = elem.strokeColor || '#1e293b';
      const strokeInp = document.createElement('input');
      strokeInp.type = 'color';
      strokeInp.className = 'quick-toolbar-color-input';
      strokeInp.value = (elem.strokeColor && elem.strokeColor.startsWith('#') && elem.strokeColor.length === 7) ? elem.strokeColor : '#1e293b';
      strokeInp.oninput = (e) => {
        e.stopPropagation();
        this.app.updateShapeElement(elem.id, { strokeColor: strokeInp.value });
        strokePrev.style.backgroundColor = strokeInp.value;
      };
      strokeWrap.appendChild(strokePrev);
      strokeWrap.appendChild(strokeInp);
      rowTop.appendChild(strokeWrap);

      // 四角形のみ：角丸（− / 角丸セレクト / ＋）
      if (isRect) {
        rowTop.appendChild(this.createQuickDivider());

        const btnMinusR = document.createElement('button');
        btnMinusR.className = 'quick-toolbar-btn';
        btnMinusR.title = '角丸を小さく (-4px)';
        btnMinusR.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        btnMinusR.onclick = (e) => {
          e.stopPropagation();
          this.app.stepShapeBorderRadius(-4);
        };
        rowTop.appendChild(btnMinusR);

        const selRadius = document.createElement('select');
        selRadius.className = 'quick-toolbar-select';
        selRadius.id = 'quick-shape-radius-select';
        selRadius.title = '角丸の大きさを選択';
        const radii = [0, 4, 8, 12, 16, 20, 24, 32, 48, 999];
        const curR = elem.borderRadius !== undefined ? elem.borderRadius : 12;
        radii.forEach(r => {
          const opt = document.createElement('option');
          opt.value = String(r);
          opt.textContent = r === 0 ? '0px（直角）' : (r === 999 ? 'カプセル' : `${r}px`);
          selRadius.appendChild(opt);
        });
        this.app.syncSelectValue(selRadius, curR, 'px');
        selRadius.onchange = (e) => {
          e.stopPropagation();
          const next = parseInt(selRadius.value, 10) || 0;
          this.app.updateShapeElement(elem.id, { borderRadius: next });
        };
        rowTop.appendChild(selRadius);

        const btnPlusR = document.createElement('button');
        btnPlusR.className = 'quick-toolbar-btn';
        btnPlusR.title = '角丸を大きく (+4px)';
        btnPlusR.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        btnPlusR.onclick = (e) => {
          e.stopPropagation();
          this.app.stepShapeBorderRadius(4);
        };
        rowTop.appendChild(btnPlusR);
      }

      // 上段末尾: 書式コピー＆ペースト
      rowTop.appendChild(this.createQuickDivider());
      this.appendCopyPasteStyleButtons(rowTop, elem);

      // --- 下段: 背景色・変形・共通アクション ---
      // 背景塗りつぶし色ピッカー（四角形・円のみ）
      if (isRect || isCircle) {
        const fillWrap = document.createElement('div');
        fillWrap.className = 'quick-toolbar-color-wrap';
        fillWrap.title = '背景の塗りつぶし色';
        const fillPrev = document.createElement('div');
        fillPrev.className = 'quick-toolbar-color-preview';
        fillPrev.style.backgroundColor = (elem.fillColor && elem.fillColor !== 'transparent') ? elem.fillColor : '#ffffff';
        if (!elem.fillColor || elem.fillColor === 'transparent') {
          fillPrev.style.backgroundImage = 'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)';
          fillPrev.style.backgroundSize = '8px 8px';
        }
        const fillInp = document.createElement('input');
        fillInp.type = 'color';
        fillInp.className = 'quick-toolbar-color-input';
        fillInp.value = (elem.fillColor && elem.fillColor.startsWith('#') && elem.fillColor.length === 7) ? elem.fillColor : '#ffffff';
        fillInp.oninput = (e) => {
          e.stopPropagation();
          this.app.updateShapeElement(elem.id, { fillColor: fillInp.value });
          fillPrev.style.backgroundImage = 'none';
          fillPrev.style.backgroundColor = fillInp.value;
        };
        fillWrap.appendChild(fillPrev);
        fillWrap.appendChild(fillInp);
        rowBottom.appendChild(fillWrap);

        // 背景透明化ボタン
        const btnClearFill = document.createElement('button');
        btnClearFill.className = 'quick-toolbar-btn';
        btnClearFill.title = '背景を透明にする';
        btnClearFill.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`;
        btnClearFill.onclick = (e) => {
          e.stopPropagation();
          this.app.updateShapeElement(elem.id, { fillColor: 'transparent' });
        };
        rowBottom.appendChild(btnClearFill);

        rowBottom.appendChild(this.createQuickDivider());
      }

      // 回転・反転
      this.appendRotateFlipButtons(rowBottom, elem);

      // 共通アクション
      rowBottom.appendChild(this.createQuickDivider());
      this.appendCommonActionButtons(rowBottom, elem);
    }

    if (rowTop.children.length > 0) tb.appendChild(rowTop);
    if (rowBottom.children.length > 0) tb.appendChild(rowBottom);

    this.updatePosition();
  }
}
