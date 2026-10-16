/**
 * InteractionManager
 * ワークスペースのパン・ズーム、キャンバス上の要素ドラッグ・8方向リサイズ・回転・ラバーバンド矩形選択、
 * スマート整列スナップ計算、キーボードショートカットなど操作全般を管理するクラス
 */
class InteractionManager {
  constructor(app) {
    this.app = app;
  }

  // キャンバス座標変換ヘルパー
  getCanvasCoords(e) {
    const target = this.app.drawEventCatcher || this.app.artboard;
    if (!target) return { x: 0, y: 0 };
    const rect = target.getBoundingClientRect();
    const scaleX = this.app.canvasWidth / rect.width;
    const scaleY = this.app.canvasHeight / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  // アートボード上のマウスダウン（ラバーバンド矩形選択開始）
  handleArtboardMouseDown(e) {
    if (this.app.currentTool === 'select' && (e.target === this.app.artboard || e.target === this.app.layerObjects)) {
      if (!e.shiftKey) {
        this.app.selectElement(null);
      }
      this.app.isMarqueeSelecting = true;
      const coords = this.getCanvasCoords(e);
      this.app.marqueeStartCoords = { x: coords.x, y: coords.y };

      if (!this.app.marqueeElement) {
        this.app.marqueeElement = document.createElement('div');
        this.app.marqueeElement.className = 'selection-marquee';
        this.app.artboard.appendChild(this.app.marqueeElement);
      }
      this.app.marqueeElement.style.left = `${coords.x}px`;
      this.app.marqueeElement.style.top = `${coords.y}px`;
      this.app.marqueeElement.style.width = '0px';
      this.app.marqueeElement.style.height = '0px';
      this.app.marqueeElement.style.display = 'block';
    }
  }

  // ワークスペースのマウス・ドラッグ・キー操作リスナー登録
  initWorkspaceEvents() {
    if (!this.app.canvasWorkspace) return;

    // ホイールズーム（Ctrl+ホイール）
    this.app.canvasWorkspace.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        this.app.setZoom(this.app.zoomScale + delta);
      }
    }, { passive: false });

    // 中クリックまたはスペースキードラッグによるパン操作開始
    this.app.canvasWorkspace.addEventListener('mousedown', (e) => {
      if (e.button === 1 || (e.button === 0 && this.app.isSpacePressed)) {
        e.preventDefault();
        this.app.isPanning = true;
        this.app.lastPanX = e.clientX;
        this.app.lastPanY = e.clientY;
        this.app.canvasWorkspace.style.cursor = 'grabbing';
      }
    });

    window.addEventListener('mousemove', (e) => {
      // 1. ワークスペースパン中
      if (this.app.isPanning) {
        e.preventDefault();
        const dx = e.clientX - this.app.lastPanX;
        const dy = e.clientY - this.app.lastPanY;
        this.app.panX += dx;
        this.app.panY += dy;
        this.app.lastPanX = e.clientX;
        this.app.lastPanY = e.clientY;
        this.app.applyTransform();
        return;
      }

      // 2. 要素移動ドラッグ中（複数選択対応 ＆ 一括Ctrl複製対応）
      if (this.app.isDraggingElement && (this.app.selectedElementId || this.app.selectedElementIds.size > 0)) {
        e.preventDefault();
        const primaryId = this.app.selectedElementId || Array.from(this.app.selectedElementIds)[0];
        let primaryElem = this.app.elements.find(item => item.id === primaryId);
        if (primaryElem) {
          // Ctrlキーを押しながらドラッグした場合、選択中の全要素を一括複製
          if ((e.ctrlKey || e.metaKey || this.app.isCloneDrag) && !this.app.hasClonedForDrag) {
            const targetIds = this.app.selectedElementIds.size > 0 
              ? Array.from(this.app.selectedElementIds) 
              : [primaryId];

            const newSelectedIds = [];
            const newInitialRects = new Map();

            targetIds.forEach(id => {
              const srcElem = this.app.elements.find(el => el.id === id);
              if (!srcElem) return;
              const clone = JSON.parse(JSON.stringify(srcElem));
              clone.id = `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
              clone.name = `${srcElem.name || srcElem.type}のコピー`;
              clone.zIndex = ++this.app.elementZCounter;
              this.app.elements.push(clone);
              newSelectedIds.push(clone.id);
              newInitialRects.set(clone.id, {
                x: srcElem.x,
                y: srcElem.y,
                width: srcElem.width,
                height: srcElem.height
              });
              if (srcElem.id === primaryId) {
                primaryElem = clone;
              }
            });

            this.app.renderElements();
            this.app.selectedElementIds = new Set(newSelectedIds);
            this.app.selectedElementId = primaryElem.id;
            this.app.elementInitialRects = newInitialRects;
            this.app.elementInitialRect = {
              x: primaryElem.x,
              y: primaryElem.y,
              width: primaryElem.width,
              height: primaryElem.height
            };
            this.app.hasClonedForDrag = true;
          }

          const dx = (e.clientX - this.app.dragStartCoords.x) / this.app.zoomScale;
          const dy = (e.clientY - this.app.dragStartCoords.y) / this.app.zoomScale;
          const rawX = this.app.elementInitialRect.x + dx;
          const rawY = this.app.elementInitialRect.y + dy;

          // スマート整列スナップ計算（Altキーでスナップ一時解除、Shiftキーで直交移動）
          const isMulti = this.app.selectedElementIds.size > 1;
          const snap = this.calculateSnap(primaryElem, rawX, rawY, e.altKey || isMulti, e.shiftKey);
          const effectiveDx = snap.x - this.app.elementInitialRect.x;
          const effectiveDy = snap.y - this.app.elementInitialRect.y;

          if (!isMulti) {
            this.showSnapGuides(snap);
          } else {
            this.clearSnapGuides();
          }

          // 選択中の全要素を同期移動
          this.app.selectedElementIds.forEach(id => {
            const el = this.app.elements.find(item => item.id === id);
            const initRect = this.app.elementInitialRects.get(id);
            if (el && initRect) {
              el.x = initRect.x + effectiveDx;
              el.y = initRect.y + effectiveDy;

              const activeEl = this.app.layerObjects.querySelector(`[data-element-id="${el.id}"]`);
              if (activeEl) {
                activeEl.style.left = `${el.x}px`;
                activeEl.style.top = `${el.y}px`;
              }
            }
          });

          if (!isMulti) {
            this.app.updateFloatingToolbarPosition();
          }
        }
        return;
      }

      // 3. 要素四隅ハンドルリサイズ中（回転・反転を幾何学的に考慮した対角アンカー固定方式）
      if (this.app.isResizingElement && this.app.selectedElementId && this.app.resizeAnchorCoords) {
        e.preventDefault();
        const elem = this.app.elements.find(item => item.id === this.app.selectedElementId);
        if (elem) {
          const mouseCanvas = this.getCanvasCoords(e);
          const anchor = this.app.resizeAnchorCoords;
          const rad = ((elem.rotation || 0) * Math.PI) / 180;
          const sx = elem.flipH ? -1 : 1;
          const sy = elem.flipV ? -1 : 1;

          // 固定対角アンカーからマウスへのベクトル（ワールド座標）
          const dxWorld = mouseCanvas.x - anchor.x;
          const dyWorld = mouseCanvas.y - anchor.y;

          // 回転を相殺（-rad 逆回転）
          const cosR = Math.cos(rad);
          const sinR = Math.sin(rad);
          const dxRot = dxWorld * cosR + dyWorld * sinR;
          const dyRot = -dxWorld * sinR + dyWorld * cosR;

          // スケール・反転を相殺
          const dxLocal = dxRot * sx;
          const dyLocal = dyRot * sy;

          // ハンドルごとのローカル寸法変位
          let rawW = 0;
          let rawH = 0;
          if (this.app.activeResizeHandle === 'se') {
            rawW = dxLocal;
            rawH = dyLocal;
          } else if (this.app.activeResizeHandle === 'sw') {
            rawW = -dxLocal;
            rawH = dyLocal;
          } else if (this.app.activeResizeHandle === 'ne') {
            rawW = dxLocal;
            rawH = -dxLocal;
          } else if (this.app.activeResizeHandle === 'nw') {
            rawW = -dxLocal;
            rawH = -dyLocal;
          }

          // 最小サイズ制約
          const minSize = 20;
          let newW = rawW;
          let newH = rawH;

          if (elem.aspectRatio) {
            const targetAspect = elem.aspectRatio;
            // 縦横のドラッグ変位のうち追従が大きい方を採用してアスペクト比を維持
            const scaleW = rawW;
            const scaleH = rawH / targetAspect;
            const chosenW = Math.max(scaleW, scaleH);
            newW = Math.max(minSize, chosenW);
            newH = Math.max(minSize, Math.round(newW * targetAspect));
          } else {
            newW = Math.max(minSize, rawW);
            newH = Math.max(minSize, rawH);
          }

          // 新サイズにおける、新中心から対角アンカーへのローカルベクトル
          let localAnchorNewX = 0;
          let localAnchorNewY = 0;
          if (this.app.activeResizeHandle === 'se') {
            localAnchorNewX = -newW / 2;
            localAnchorNewY = -newH / 2;
          } else if (this.app.activeResizeHandle === 'sw') {
            localAnchorNewX = newW / 2;
            localAnchorNewY = -newH / 2;
          } else if (this.app.activeResizeHandle === 'ne') {
            localAnchorNewX = -newW / 2;
            localAnchorNewY = newH / 2;
          } else if (this.app.activeResizeHandle === 'nw') {
            localAnchorNewX = newW / 2;
            localAnchorNewY = newH / 2;
          }

          // 新中心から対角アンカーへのワールドオフセット
          const uNewPrime = localAnchorNewX * sx;
          const vNewPrime = localAnchorNewY * sy;
          const offsetAx = uNewPrime * cosR - vNewPrime * sinR;
          const offsetAy = uNewPrime * sinR + vNewPrime * cosR;

          // 固定アンカーから新中心を算出: Center = Anchor - Offset
          const newCenterX = anchor.x - offsetAx;
          const newCenterY = anchor.y - offsetAy;

          elem.width = Math.round(newW);
          elem.height = Math.round(newH);
          elem.x = Math.round(newCenterX - newW / 2);
          elem.y = Math.round(newCenterY - newH / 2);

          const activeEl = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
          if (activeEl) {
            activeEl.style.left = `${elem.x}px`;
            activeEl.style.top = `${elem.y}px`;
            activeEl.style.width = `${elem.width}px`;
            activeEl.style.height = `${elem.height}px`;
            if (elem.type === 'shape' && (elem.shapeType === 'line' || elem.shapeType === 'arrow')) {
              const svgEl = activeEl.querySelector('.slide-line-svg');
              if (svgEl) this.app.refreshLineSvg(svgEl, elem);
            }
            this.app.applyElementTransform(activeEl, elem);
            this.app.updateFloatingToolbarPosition();
          }
        }
        return;
      }

      // 4. 要素回転中
      if (this.app.isRotatingElement && this.app.selectedElementId) {
        e.preventDefault();
        const elem = this.app.elements.find(item => item.id === this.app.selectedElementId);
        if (elem && this.app.rotateCenterCoords) {
          const dx = e.clientX - this.app.rotateCenterCoords.x;
          const dy = e.clientY - this.app.rotateCenterCoords.y;
          const currentAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
          let delta = currentAngle - (this.app.rotateStartAngle ?? currentAngle);

          // -180度〜+180度の境界またぎを正規化
          while (delta > 180) delta -= 360;
          while (delta < -180) delta += 360;

          let newRot = (this.app.elementInitialRotation || 0) + delta;
          if (e.shiftKey) {
            newRot = Math.round(newRot / 15) * 15;
          }
          elem.rotation = ((Math.round(newRot) % 360) + 360) % 360;

          const activeEl = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
          if (activeEl) {
            this.app.applyElementTransform(activeEl, elem);
            this.app.updateFloatingToolbarPosition();
          }
        }
        return;
      }

      // 5. ラバーバンド（範囲矩形選択）中
      if (this.app.isMarqueeSelecting && this.app.marqueeElement) {
        e.preventDefault();
        const currentCoords = this.getCanvasCoords(e);
        const x1 = Math.min(this.app.marqueeStartCoords.x, currentCoords.x);
        const y1 = Math.min(this.app.marqueeStartCoords.y, currentCoords.y);
        const w = Math.abs(currentCoords.x - this.app.marqueeStartCoords.x);
        const h = Math.abs(currentCoords.y - this.app.marqueeStartCoords.y);

        this.app.marqueeElement.style.left = `${x1}px`;
        this.app.marqueeElement.style.top = `${y1}px`;
        this.app.marqueeElement.style.width = `${w}px`;
        this.app.marqueeElement.style.height = `${h}px`;

        const x2 = x1 + w;
        const y2 = y1 + h;
        const matchedIds = [];

        this.app.elements.forEach(el => {
          if (el.type === 'drawing') return;
          const elX1 = el.x;
          const elY1 = el.y;
          const elX2 = el.x + (el.width || 0);
          const elY2 = el.y + (el.height || 0);

          // 矩形交差判定（少しでも重なっているか）
          const intersects = !(elX2 < x1 || elX1 > x2 || elY2 < y1 || elY1 > y2);
          if (intersects) {
            matchedIds.push(el.id);
          }
        });

        this.app.selectElements(matchedIds);
        return;
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.app.isMarqueeSelecting) {
        this.app.isMarqueeSelecting = false;
        if (this.app.marqueeElement) {
          this.app.marqueeElement.style.display = 'none';
        }
      }
      if (this.app.isPanning) {
        this.app.isPanning = false;
        if (this.app.canvasWorkspace) this.app.canvasWorkspace.style.cursor = '';
      }
      if (this.app.isDraggingElement) {
        this.app.isDraggingElement = false;
        this.app.isCloneDrag = false;
        this.app.hasClonedForDrag = false;
        this.clearSnapGuides();
        this.app.clearHint();
        this.app.recordHistory();
      }
      if (this.app.isResizingElement) {
        this.app.isResizingElement = false;
        this.app.activeResizeHandle = null;
        this.app.resizeAnchorCoords = null;
      }
      if (this.app.isRotatingElement) {
        this.app.isRotatingElement = false;
        this.app.rotateCenterCoords = null;
        this.app.rotateStartAngle = null;
        this.app.elementInitialRotation = null;
      }
    });

    // キーボードショートカット
    window.addEventListener('keydown', (e) => {
      const isInput = ['input', 'textarea'].includes((document.activeElement?.tagName || '').toLowerCase()) ||
                      document.activeElement?.isContentEditable;
      if (e.code === 'Space' && !isInput) {
        e.preventDefault();
        this.app.isSpacePressed = true;
        if (this.app.canvasWorkspace) this.app.canvasWorkspace.style.cursor = 'grab';
      }

      // Escapeキーでヘルプモーダル・ポップオーバー閉じる
      if (e.key === 'Escape') {
        this.app.closeHelpModal();
        if (typeof this.app.closeAllPopovers === 'function') this.app.closeAllPopovers();
      }

      // Deleteキーで選択要素削除（複数選択対応）
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isInput && (this.app.selectedElementId || this.app.selectedElementIds.size > 0)) {
        e.preventDefault();
        this.app.deleteSelectedElement();
      }

      // 矢印キーでの微移動（複数選択対応、Shiftで10px）
      if (!isInput && (this.app.selectedElementIds.size > 0 || this.app.selectedElementId) && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        let dx = 0;
        let dy = 0;
        if (e.key === 'ArrowUp') dy = -step;
        if (e.key === 'ArrowDown') dy = step;
        if (e.key === 'ArrowLeft') dx = -step;
        if (e.key === 'ArrowRight') dx = step;

        const targetIds = this.app.selectedElementIds.size > 0 ? Array.from(this.app.selectedElementIds) : [this.app.selectedElementId];
        targetIds.forEach(id => {
          const el = this.app.elements.find(item => item.id === id);
          if (el) {
            el.x += dx;
            el.y += dy;
            const activeEl = this.app.layerObjects.querySelector(`[data-element-id="${el.id}"]`);
            if (activeEl) {
              activeEl.style.left = `${el.x}px`;
              activeEl.style.top = `${el.y}px`;
            }
          }
        });
        this.app.updateFloatingToolbarPosition();
        this.app.recordHistory();
      }

      // Ctrl+Z / Ctrl+Y / 書式コピペ
      if ((e.ctrlKey || e.metaKey) && !isInput) {
        if ((e.altKey || e.shiftKey) && e.key.toLowerCase() === 'c') {
          e.preventDefault();
          this.app.copyElementStyle();
          return;
        } else if ((e.altKey || e.shiftKey) && e.key.toLowerCase() === 'v') {
          e.preventDefault();
          this.app.pasteElementStyle();
          return;
        } else if (e.key === 'z') {
          e.preventDefault();
          if (e.shiftKey) this.app.redoAnnotation();
          else this.app.undoAnnotation();
        } else if (e.key === 'y') {
          e.preventDefault();
          this.app.redoAnnotation();
        } else if (e.key === 'c') {
          e.preventDefault();
          this.app.copyPngToClipboard();
        } else if (e.key === 's') {
          e.preventDefault();
          this.app.saveProjectZip();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.app.isSpacePressed = false;
        if (this.app.canvasWorkspace && !this.app.isPanning) this.app.canvasWorkspace.style.cursor = '';
      }
    });
  }

  // スナップ計算（Altキーでスナップ無効化、Shiftキーで直交移動）
  calculateSnap(elem, rawX, rawY, isAltPressed, isShiftPressed) {
    if (isShiftPressed) {
      const initX = this.app.elementInitialRect.x;
      const initY = this.app.elementInitialRect.y;
      const dx = Math.abs(rawX - initX);
      const dy = Math.abs(rawY - initY);
      if (dx > dy) {
        rawY = initY;
      } else {
        rawX = initX;
      }
    }

    if (isAltPressed) {
      return { x: Math.round(rawX), y: Math.round(rawY), xGuide: null, yGuide: null };
    }

    const threshold = this.app.snapThreshold || 8;
    const w = elem.width || 0;
    const h = elem.height || 0;

    // スナップ対象候補（キャンバス中心・境界、他要素の端・中心）
    const xTargets = [
      0,
      Math.round(this.app.canvasWidth / 2),
      this.app.canvasWidth
    ];
    const yTargets = [
      0,
      Math.round(this.app.canvasHeight / 2),
      this.app.canvasHeight
    ];

    this.app.elements.forEach(other => {
      if (other.id === elem.id || other.type === 'drawing') return;
      if (typeof other.x === 'number' && typeof other.width === 'number') {
        xTargets.push(other.x);
        xTargets.push(Math.round(other.x + other.width / 2));
        xTargets.push(other.x + other.width);
      }
      if (typeof other.y === 'number' && typeof other.height === 'number') {
        yTargets.push(other.y);
        yTargets.push(Math.round(other.y + other.height / 2));
        yTargets.push(other.y + other.height);
      }
    });

    // X軸吸着判定（左端、中央、右端）
    let minDiffX = threshold + 1;
    let snappedX = rawX;
    let guideX = null;

    const xCandidates = [
      { val: rawX, getSnapX: (t) => t },
      { val: rawX + w / 2, getSnapX: (t) => t - w / 2 },
      { val: rawX + w, getSnapX: (t) => t - w }
    ];

    for (const target of xTargets) {
      for (const cand of xCandidates) {
        const diff = Math.abs(cand.val - target);
        if (diff <= threshold && diff < minDiffX) {
          minDiffX = diff;
          snappedX = cand.getSnapX(target);
          guideX = target;
        }
      }
    }

    // Y軸吸着判定（上端、中央、下端）
    let minDiffY = threshold + 1;
    let snappedY = rawY;
    let guideY = null;

    const yCandidates = [
      { val: rawY, getSnapY: (t) => t },
      { val: rawY + h / 2, getSnapY: (t) => t - h / 2 },
      { val: rawY + h, getSnapY: (t) => t - h }
    ];

    for (const target of yTargets) {
      for (const cand of yCandidates) {
        const diff = Math.abs(cand.val - target);
        if (diff <= threshold && diff < minDiffY) {
          minDiffY = diff;
          snappedY = cand.getSnapY(target);
          guideY = target;
        }
      }
    }

    return {
      x: Math.round(snappedX),
      y: Math.round(snappedY),
      xGuide: guideX,
      yGuide: guideY
    };
  }

  // ガイド線描画
  showSnapGuides(snap) {
    if (!this.app.snapGuidesLayer) return;
    let html = '';
    if (snap.xGuide !== null) {
      html += `<div class="snap-guide-line vertical" style="left: ${snap.xGuide}px;"></div>`;
    }
    if (snap.yGuide !== null) {
      html += `<div class="snap-guide-line horizontal" style="top: ${snap.yGuide}px;"></div>`;
    }
    this.app.snapGuidesLayer.innerHTML = html;
  }

  // ガイド線消去
  clearSnapGuides() {
    if (this.app.snapGuidesLayer) {
      this.app.snapGuidesLayer.innerHTML = '';
    }
  }
}
