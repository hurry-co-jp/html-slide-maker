/**
 * レイヤー管理マネージャー (LayerManager)
 * - レイヤードロワーの一覧描画と D&D 並び替え
 * - 重なり順（最前面/前面/背面/最背面）の制御
 * - レイヤープロパティ編集モーダル（ID、透過度、座標、幅/高さ、比率ロック）
 */

class LayerManager {
  constructor(app) {
    this.app = app;
    this.editingElementId = null;
    this.editingPropsRatio = 1.0;
    this.draggedLayerElementId = null;

    this.initEvents();
  }

  initEvents() {
    // 新規手書きレイヤー追加ボタン
    const btnAddDrawing = document.getElementById('btn-add-drawing-layer');
    if (btnAddDrawing) {
      btnAddDrawing.addEventListener('click', () => {
        this.app.addDrawingLayer();
      });
    }

    // 重なり順操作ツールバーボタン
    const btnBringFront = document.getElementById('btn-layer-bring-front');
    const btnBringForward = document.getElementById('btn-layer-bring-forward');
    const btnSendBackward = document.getElementById('btn-layer-send-backward');
    const btnSendBack = document.getElementById('btn-layer-send-back');

    if (btnBringFront) btnBringFront.addEventListener('click', () => {
      if (this.app.selectedElementId) this.reorderElement(this.app.selectedElementId, 'front');
    });
    if (btnBringForward) btnBringForward.addEventListener('click', () => {
      if (this.app.selectedElementId) this.reorderElement(this.app.selectedElementId, 'forward');
    });
    if (btnSendBackward) btnSendBackward.addEventListener('click', () => {
      if (this.app.selectedElementId) this.reorderElement(this.app.selectedElementId, 'backward');
    });
    if (btnSendBack) btnSendBack.addEventListener('click', () => {
      if (this.app.selectedElementId) this.reorderElement(this.app.selectedElementId, 'back');
    });

    // プロパティモーダル内イベント
    const modalProps = document.getElementById('modal-layer-props');
    const btnCloseProps = document.getElementById('btn-close-props-modal');
    const btnCancelProps = document.getElementById('btn-cancel-props-modal');
    const btnApplyProps = document.getElementById('btn-apply-props-modal');

    const closePropsModal = () => {
      if (modalProps) modalProps.style.display = 'none';
      this.editingElementId = null;
    };

    if (btnCloseProps) btnCloseProps.addEventListener('click', closePropsModal);
    if (btnCancelProps) btnCancelProps.addEventListener('click', closePropsModal);
    if (btnApplyProps) btnApplyProps.addEventListener('click', () => this.applyLayerProps());

    // 不透明度スライダー ＆ 数値入力の同期
    const rangeOpacity = document.getElementById('props-range-opacity');
    const numOpacity = document.getElementById('props-num-opacity');
    const badgeOpacity = document.getElementById('props-val-opacity');

    if (rangeOpacity && numOpacity && badgeOpacity) {
      rangeOpacity.addEventListener('input', () => {
        numOpacity.value = rangeOpacity.value;
        badgeOpacity.textContent = `${rangeOpacity.value}%`;
      });
      numOpacity.addEventListener('input', () => {
        let val = Number(numOpacity.value) || 0;
        val = Math.max(0, Math.min(100, val));
        rangeOpacity.value = val;
        badgeOpacity.textContent = `${val}%`;
      });
    }

    // 縦横比連動
    const inputW = document.getElementById('props-input-width');
    const inputH = document.getElementById('props-input-height');
    const checkLock = document.getElementById('props-check-lock-ratio');

    if (inputW && inputH && checkLock) {
      inputW.addEventListener('input', () => {
        if (checkLock.checked && this.editingPropsRatio > 0) {
          const w = Number(inputW.value) || 0;
          inputH.value = Math.max(10, Math.round(w / this.editingPropsRatio));
        }
      });
      inputH.addEventListener('input', () => {
        if (checkLock.checked && this.editingPropsRatio > 0) {
          const h = Number(inputH.value) || 0;
          inputW.value = Math.max(10, Math.round(h * this.editingPropsRatio));
        }
      });
    }

    // テキスト設定：文字サイズスライダー＆数値
    const rangeFs = document.getElementById('props-range-fontsize');
    const inputFs = document.getElementById('props-input-fontsize');
    const badgeFs = document.getElementById('props-val-fontsize');
    if (rangeFs && inputFs && badgeFs) {
      rangeFs.addEventListener('input', () => {
        inputFs.value = rangeFs.value;
        badgeFs.textContent = `${rangeFs.value}px`;
      });
      inputFs.addEventListener('input', () => {
        let val = Number(inputFs.value) || 12;
        val = Math.max(8, Math.min(300, val));
        rangeFs.value = Math.min(160, Math.max(12, val));
        badgeFs.textContent = `${val}px`;
      });
    }

    // テキスト設定：カラーピッカー＆HEX入力
    const colorPicker = document.getElementById('props-color-text');
    const colorHex = document.getElementById('props-color-text-hex');
    if (colorPicker && colorHex) {
      colorPicker.addEventListener('input', () => {
        colorHex.value = colorPicker.value;
      });
      colorHex.addEventListener('input', () => {
        if (/^#[0-9a-fA-F]{6}$/.test(colorHex.value)) {
          colorPicker.value = colorHex.value;
        }
      });
    }

    // テキスト設定：文字揃えボタン
    const alignBtns = document.querySelectorAll('.props-align-btn');
    alignBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        alignBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  // レイヤーリストの描画
  render() {
    const listEl = document.getElementById('layers-list');
    const countEl = document.getElementById('layers-count');
    if (!listEl) return;

    if (countEl) countEl.textContent = this.app.elements.length;
    listEl.innerHTML = '';

    if (this.app.elements.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'layers-empty';
      emptyDiv.textContent = '配置された素材やテキストはありません';
      listEl.appendChild(emptyDiv);
      return;
    }

    // zIndex 降順でソート（上にある要素が最前面）
    const sorted = [...this.app.elements].sort((a, b) => b.zIndex - a.zIndex);

    sorted.forEach(elem => {
      const isSelected = elem.id === this.app.selectedElementId;
      const isActiveDrawing = elem.type === 'drawing' && elem.id === this.app.activeDrawingLayerId;
      const itemDiv = document.createElement('div');
      itemDiv.className = `layer-item ${isSelected ? 'selected' : ''} ${isActiveDrawing ? 'active-draw-target' : ''}`;
      itemDiv.dataset.elementId = elem.id;
      itemDiv.draggable = true;

      // ドラッグハンドル
      const dragHandle = document.createElement('div');
      dragHandle.className = 'layer-drag-handle';
      dragHandle.title = 'ドラッグして並び替え';
      dragHandle.innerHTML = '<svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor"><circle cx="2" cy="2" r="1.5"/><circle cx="8" cy="2" r="1.5"/><circle cx="2" cy="7" r="1.5"/><circle cx="8" cy="7" r="1.5"/><circle cx="2" cy="12" r="1.5"/><circle cx="8" cy="12" r="1.5"/></svg>';

      // プレビューサムネイル
      const previewDiv = document.createElement('div');
      previewDiv.className = 'layer-preview';
      if (elem.type === 'image') {
        const img = document.createElement('img');
        img.src = elem.src;
        previewDiv.appendChild(img);
      } else if (elem.type === 'drawing') {
        const icon = document.createElement('span');
        icon.className = 'layer-preview-text-icon';
        icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';
        previewDiv.appendChild(icon);
      } else if (elem.type === 'shape') {
        const icon = document.createElement('span');
        icon.className = 'layer-preview-text-icon';
        if (elem.shapeType === 'circle') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>';
        } else if (elem.shapeType === 'line') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="19" x2="19" y2="5"/></svg>';
        } else if (elem.shapeType === 'arrow') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';
        } else {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/></svg>';
        }
        previewDiv.appendChild(icon);
      } else {
        const icon = document.createElement('span');
        icon.className = 'layer-preview-text-icon';
        icon.textContent = 'T';
        previewDiv.appendChild(icon);
      }

      // 情報（タイトル・メタ）
      const infoDiv = document.createElement('div');
      infoDiv.className = 'layer-info';

      const titleDiv = document.createElement('div');
      titleDiv.className = 'layer-title';
      if (elem.type === 'image') {
        titleDiv.textContent = elem.name || 'イラスト素材';
      } else if (elem.type === 'drawing') {
        titleDiv.textContent = elem.name || '手書きレイヤー';
        if (isActiveDrawing) {
          const badge = document.createElement('span');
          badge.className = 'layer-tag-active-draw';
          badge.textContent = '描画先';
          titleDiv.appendChild(badge);
        }
      } else if (elem.type === 'shape') {
        if (elem.shapeType === 'circle') {
          titleDiv.textContent = elem.name || '円';
        } else if (elem.shapeType === 'line') {
          titleDiv.textContent = elem.name || '直線';
        } else if (elem.shapeType === 'arrow') {
          titleDiv.textContent = elem.name || '矢印';
        } else {
          titleDiv.textContent = elem.name || '四角形';
        }
      } else {
        titleDiv.textContent = (elem.text && elem.text.slice(0, 16)) || 'テキスト';
      }

      const opacityPct = Math.round((typeof elem.opacity === 'number' ? elem.opacity : 1.0) * 100);
      const metaDiv = document.createElement('div');
      metaDiv.className = 'layer-meta';
      if (elem.type === 'drawing') {
        metaDiv.textContent = `z: ${elem.zIndex} | 不透明度: ${opacityPct}% | 全面`;
      } else {
        metaDiv.textContent = `z: ${elem.zIndex} | 不透明度: ${opacityPct}% | ${elem.width}×${elem.height}px`;
      }

      infoDiv.appendChild(titleDiv);
      infoDiv.appendChild(metaDiv);

      // アクションボタン（プロパティ編集 / 前面へ / 背面へ / 削除）
      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'layer-actions';

      const propBtn = document.createElement('button');
      propBtn.type = 'button';
      propBtn.className = 'layer-action-btn';
      propBtn.title = 'プロパティ編集（ダブルクリックでも可）';
      propBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
      propBtn.onclick = (e) => {
        e.stopPropagation();
        this.app.selectElement(elem.id);
        this.openLayerPropsModal(elem.id);
      };

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'layer-action-btn';
      upBtn.title = '前面へ移動';
      upBtn.innerHTML = '&uarr;';
      upBtn.onclick = (e) => {
        e.stopPropagation();
        this.app.selectElement(elem.id);
        this.reorderElement(elem.id, 'forward');
      };

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'layer-action-btn';
      downBtn.title = '背面へ移動';
      downBtn.innerHTML = '&darr;';
      downBtn.onclick = (e) => {
        e.stopPropagation();
        this.app.selectElement(elem.id);
        this.reorderElement(elem.id, 'backward');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'layer-action-btn del';
      delBtn.title = '削除';
      delBtn.innerHTML = '&times;';
      delBtn.onclick = (e) => {
        e.stopPropagation();
        this.app.deleteElementById(elem.id);
      };

      actionsDiv.appendChild(propBtn);
      actionsDiv.appendChild(upBtn);
      actionsDiv.appendChild(downBtn);
      actionsDiv.appendChild(delBtn);

      itemDiv.appendChild(dragHandle);
      itemDiv.appendChild(previewDiv);
      itemDiv.appendChild(infoDiv);
      itemDiv.appendChild(actionsDiv);

      // クリックで選択
      itemDiv.onclick = () => {
        if (elem.type === 'drawing') {
          this.app.activeDrawingLayerId = elem.id;
        }
        this.app.selectElement(elem.id);
        this.render();
      };

      // ダブルクリックでプロパティ編集モーダルを開く
      itemDiv.ondblclick = (e) => {
        e.stopPropagation();
        if (elem.type === 'drawing') {
          this.app.activeDrawingLayerId = elem.id;
        }
        this.app.selectElement(elem.id);
        this.openLayerPropsModal(elem.id);
      };

      // D&D並び替えイベントリスナー
      itemDiv.addEventListener('dragstart', (e) => {
        this.draggedLayerElementId = elem.id;
        itemDiv.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', elem.id);
      });

      itemDiv.addEventListener('dragend', () => {
        this.draggedLayerElementId = null;
        itemDiv.classList.remove('dragging');
        listEl.querySelectorAll('.layer-item').forEach(it => {
          it.classList.remove('drop-target-top', 'drop-target-bottom');
        });
      });

      itemDiv.addEventListener('dragover', (e) => {
        if (!this.draggedLayerElementId || this.draggedLayerElementId === elem.id) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';

        const rect = itemDiv.getBoundingClientRect();
        const relY = e.clientY - rect.top;
        if (relY < rect.height / 2) {
          itemDiv.classList.add('drop-target-top');
          itemDiv.classList.remove('drop-target-bottom');
        } else {
          itemDiv.classList.add('drop-target-bottom');
          itemDiv.classList.remove('drop-target-top');
        }
      });

      itemDiv.addEventListener('dragleave', (e) => {
        if (!itemDiv.contains(e.relatedTarget)) {
          itemDiv.classList.remove('drop-target-top', 'drop-target-bottom');
        }
      });

      itemDiv.addEventListener('drop', (e) => {
        e.preventDefault();
        const draggedId = this.draggedLayerElementId || e.dataTransfer.getData('text/plain');
        itemDiv.classList.remove('drop-target-top', 'drop-target-bottom');
        if (!draggedId || draggedId === elem.id) return;

        const rect = itemDiv.getBoundingClientRect();
        const relY = e.clientY - rect.top;
        const insertBefore = relY < rect.height / 2;

        this.reorderElementTo(draggedId, elem.id, insertBefore);
      });

      listEl.appendChild(itemDiv);
    });
  }

  // D&Dによる指定位置への要素並び替え
  reorderElementTo(draggedId, targetId, insertBefore) {
    const list = [...this.app.elements].sort((a, b) => b.zIndex - a.zIndex);
    const draggedIdx = list.findIndex(el => el.id === draggedId);
    if (draggedIdx === -1) return;

    const [draggedItem] = list.splice(draggedIdx, 1);
    const targetIdx = list.findIndex(el => el.id === targetId);
    if (targetIdx === -1) {
      list.push(draggedItem);
    } else {
      const insertIdx = insertBefore ? targetIdx : targetIdx + 1;
      list.splice(insertIdx, 0, draggedItem);
    }

    // zIndex 再採番
    const total = list.length;
    list.forEach((item, idx) => {
      item.zIndex = total - idx;
      const elNode = (item.type === 'drawing')
        ? item.canvas
        : this.app.layerObjects.querySelector(`[data-element-id="${item.id}"]`);
      if (elNode) elNode.style.zIndex = item.zIndex;
    });
    this.app.elementZCounter = total;

    this.render();
  }

  // 要素の重なり順変更
  reorderElement(id, direction) {
    const list = [...this.app.elements].sort((a, b) => b.zIndex - a.zIndex);
    const curIdx = list.findIndex(el => el.id === id);
    if (curIdx === -1) return;

    if (direction === 'front') {
      if (curIdx === 0) return;
      const [item] = list.splice(curIdx, 1);
      list.unshift(item);
    } else if (direction === 'back') {
      if (curIdx === list.length - 1) return;
      const [item] = list.splice(curIdx, 1);
      list.push(item);
    } else if (direction === 'forward' && curIdx > 0) {
      const temp = list[curIdx];
      list[curIdx] = list[curIdx - 1];
      list[curIdx - 1] = temp;
    } else if (direction === 'backward' && curIdx < list.length - 1) {
      const temp = list[curIdx];
      list[curIdx] = list[curIdx + 1];
      list[curIdx + 1] = temp;
    }

    const total = list.length;
    list.forEach((item, idx) => {
      item.zIndex = total - idx;
      const elNode = (item.type === 'drawing')
        ? item.canvas
        : this.app.layerObjects.querySelector(`[data-element-id="${item.id}"]`);
      if (elNode) elNode.style.zIndex = item.zIndex;
    });
    this.app.elementZCounter = total;

    this.render();
  }

  // レイヤープロパティ編集モーダルを開く
  openLayerPropsModal(elemId) {
    const elem = this.app.elements.find(el => el.id === elemId);
    if (!elem) return;

    this.editingElementId = elem.id;
    const modal = document.getElementById('modal-layer-props');
    if (!modal) return;

    // プレビュー表示
    const previewEl = document.getElementById('props-preview');
    if (previewEl) {
      previewEl.innerHTML = '';
      if (elem.type === 'image') {
        const img = document.createElement('img');
        img.src = elem.src;
        previewEl.appendChild(img);
      } else if (elem.type === 'drawing') {
        const icon = document.createElement('span');
        icon.className = 'layer-preview-text-icon';
        icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';
        previewEl.appendChild(icon);
      } else if (elem.type === 'shape') {
        const icon = document.createElement('span');
        icon.className = 'layer-preview-text-icon';
        if (elem.shapeType === 'circle') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>';
        } else if (elem.shapeType === 'line') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="19" x2="19" y2="5"/></svg>';
        } else if (elem.shapeType === 'arrow') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';
        } else {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/></svg>';
        }
        previewEl.appendChild(icon);
      } else {
        const icon = document.createElement('span');
        icon.className = 'layer-preview-text-icon';
        icon.textContent = 'T';
        previewEl.appendChild(icon);
      }
    }

    // 要素ID
    const inputId = document.getElementById('props-input-id');
    if (inputId) inputId.value = elem.id;

    // 透過度
    const opacityVal = typeof elem.opacity === 'number' ? Math.round(elem.opacity * 100) : 100;
    const rangeOpacity = document.getElementById('props-range-opacity');
    const numOpacity = document.getElementById('props-num-opacity');
    const badgeOpacity = document.getElementById('props-val-opacity');
    if (rangeOpacity) rangeOpacity.value = opacityVal;
    if (numOpacity) numOpacity.value = opacityVal;
    if (badgeOpacity) badgeOpacity.textContent = `${opacityVal}%`;

    // 手書きレイヤーと通常要素の切り替え表示
    const noticeDrawing = document.getElementById('props-notice-drawing');
    const groupGeometry = document.getElementById('props-group-geometry');
    const isDrawing = elem.type === 'drawing';

    if (noticeDrawing) noticeDrawing.style.display = isDrawing ? 'block' : 'none';
    if (groupGeometry) groupGeometry.style.display = isDrawing ? 'none' : 'block';

    if (!isDrawing) {
      const inputX = document.getElementById('props-input-x');
      const inputY = document.getElementById('props-input-y');
      if (inputX) inputX.value = Math.round(elem.x);
      if (inputY) inputY.value = Math.round(elem.y);

      const inputW = document.getElementById('props-input-width');
      const inputH = document.getElementById('props-input-height');
      if (inputW) inputW.value = Math.round(elem.width);
      if (inputH) inputH.value = Math.round(elem.height);

      const ratio = (elem.height > 0) ? (elem.width / elem.height) : 1.0;
      this.editingPropsRatio = ratio;
      const textRatio = document.getElementById('props-text-ratio');
      if (textRatio) textRatio.textContent = `比率: ${ratio.toFixed(2)}`;

      const checkLock = document.getElementById('props-check-lock-ratio');
      if (checkLock) checkLock.checked = true;

      // 回転・反転
      const inputRot = document.getElementById('props-input-rotation');
      const checkFlipH = document.getElementById('props-check-flip-h');
      const checkFlipV = document.getElementById('props-check-flip-v');
      if (inputRot) inputRot.value = Math.round(elem.rotation || 0);
      if (checkFlipH) checkFlipH.checked = !!elem.flipH;
      if (checkFlipV) checkFlipV.checked = !!elem.flipV;
    }

    // テキスト専用設定エリアの表示・初期値反映
    const groupText = document.getElementById('props-group-text');
    const isText = elem.type === 'text';
    if (groupText) {
      groupText.style.display = isText ? 'flex' : 'none';
      if (isText) {
        const fs = elem.fontSize || 32;
        const rangeFs = document.getElementById('props-range-fontsize');
        const inputFs = document.getElementById('props-input-fontsize');
        const badgeFs = document.getElementById('props-val-fontsize');
        if (rangeFs) rangeFs.value = Math.min(160, Math.max(12, fs));
        if (inputFs) inputFs.value = fs;
        if (badgeFs) badgeFs.textContent = `${fs}px`;

        const color = elem.color || '#1e293b';
        const colorPicker = document.getElementById('props-color-text');
        const colorHex = document.getElementById('props-color-text-hex');
        if (colorPicker) colorPicker.value = (color.startsWith('#') && color.length === 7) ? color : '#1e293b';
        if (colorHex) colorHex.value = color;

        const checkBold = document.getElementById('props-check-bold');
        if (checkBold) checkBold.checked = elem.fontWeight === 'bold';

        const curAlign = elem.textAlign || 'center';
        document.querySelectorAll('.props-align-btn').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.align === curAlign);
        });
      }
    }

    modal.style.display = 'flex';
  }

  // プロパティモーダル内容適用
  applyLayerProps() {
    if (!this.editingElementId) return;
    const elem = this.app.elements.find(el => el.id === this.editingElementId);
    if (!elem) return;

    const inputId = document.getElementById('props-input-id');
    const newId = inputId ? inputId.value.trim() : '';
    if (!newId) {
      Toast.show('要素IDを入力してください', 'error');
      return;
    }
    const isDuplicate = this.app.elements.some(el => el.id === newId && el.id !== elem.id);
    if (isDuplicate) {
      Toast.show('この要素IDは既に使用されています', 'error');
      return;
    }

    const oldId = elem.id;
    elem.id = newId;
    if (this.app.selectedElementId === oldId) this.app.selectedElementId = newId;
    if (this.app.activeDrawingLayerId === oldId) this.app.activeDrawingLayerId = newId;

    const rangeOpacity = document.getElementById('props-range-opacity');
    if (rangeOpacity) {
      const op = Math.max(0, Math.min(100, Number(rangeOpacity.value) || 100));
      elem.opacity = op / 100;
    }

    if (elem.type === 'drawing') {
      if (elem.canvas) {
        elem.canvas.dataset.elementId = newId;
        elem.canvas.style.opacity = elem.opacity;
      }
    } else {
      const inputX = document.getElementById('props-input-x');
      const inputY = document.getElementById('props-input-y');
      const inputW = document.getElementById('props-input-width');
      const inputH = document.getElementById('props-input-height');

      if (inputX) elem.x = Math.round(Number(inputX.value) || 0);
      if (inputY) elem.y = Math.round(Number(inputY.value) || 0);
      if (inputW) elem.width = Math.max(10, Math.round(Number(inputW.value) || 10));
      if (inputH) elem.height = Math.max(10, Math.round(Number(inputH.value) || 10));

      if (elem.width > 0 && elem.height > 0) {
        elem.aspectRatio = elem.width / elem.height;
      }

      const inputRot = document.getElementById('props-input-rotation');
      const checkFlipH = document.getElementById('props-check-flip-h');
      const checkFlipV = document.getElementById('props-check-flip-v');

      if (inputRot) {
        elem.rotation = ((Math.round(Number(inputRot.value) || 0) % 360) + 360) % 360;
      }
      if (checkFlipH) elem.flipH = checkFlipH.checked;
      if (checkFlipV) elem.flipV = checkFlipV.checked;

      // テキスト専用設定の反映
      if (elem.type === 'text') {
        const inputFs = document.getElementById('props-input-fontsize');
        if (inputFs) {
          elem.fontSize = Math.max(8, Math.min(300, Number(inputFs.value) || 32));
        }

        const colorHex = document.getElementById('props-color-text-hex');
        if (colorHex && colorHex.value) {
          elem.color = colorHex.value.trim();
        }

        const checkBold = document.getElementById('props-check-bold');
        if (checkBold) {
          elem.fontWeight = checkBold.checked ? 'bold' : 'normal';
        }

        const activeAlignBtn = document.querySelector('.props-align-btn.active');
        if (activeAlignBtn && activeAlignBtn.dataset.align) {
          elem.textAlign = activeAlignBtn.dataset.align;
        }
      }

      const elDiv = this.app.layerObjects.querySelector(`[data-element-id="${oldId}"]`);
      if (elDiv) {
        elDiv.dataset.elementId = newId;
        elDiv.style.left = `${elem.x}px`;
        elDiv.style.top = `${elem.y}px`;
        elDiv.style.width = `${elem.width}px`;
        elDiv.style.height = `${elem.height}px`;
        elDiv.style.opacity = elem.opacity;
        if (typeof this.app.applyElementTransform === 'function') {
          this.app.applyElementTransform(elDiv, elem);
        }

        // テキスト要素DOMのスタイル更新
        if (elem.type === 'text') {
          const textDiv = elDiv.querySelector('.slide-text-content');
          if (textDiv) {
            textDiv.style.fontSize = `${elem.fontSize}px`;
            textDiv.style.color = elem.color;
            textDiv.style.fontWeight = elem.fontWeight;
            textDiv.style.textAlign = elem.textAlign;
          }
        }
      }
    }

    this.render();
    this.app.updateElementSelectionVisuals();

    const modal = document.getElementById('modal-layer-props');
    if (modal) modal.style.display = 'none';
    this.editingElementId = null;
  }
}

window.LayerManager = LayerManager;
