/**
 * スライドビルダー (SlideBuilder) メインアプリケーション
 * ズーム・パン、キャンバスサイズ制御、オブジェクト配置、ZIP保存・読み込み、出力統括
 */

class SlideBuilder {
  constructor() {
    this.canvasWorkspace = document.getElementById('canvas-workspace');
    this.containerWrapper = document.getElementById('slide-container-wrapper');
    this.artboard = document.getElementById('slide-artboard');
    this.layerObjects = document.getElementById('layer-objects');
    this.drawEventCatcher = document.getElementById('draw-event-catcher');
    this.drawEventCtx = this.drawEventCatcher ? this.drawEventCatcher.getContext('2d') : null;

    // スライドサイズ（デフォルト 1920×1080）
    this.canvasWidth = 1920;
    this.canvasHeight = 1080;

    // ズーム・パン
    this.zoomScale = 1.0;
    this.zoomMode = 'fit';
    this.panX = 0;
    this.panY = 0;
    this.isPanning = false;
    this.lastPanX = 0;
    this.lastPanY = 0;
    this.isSpacePressed = false;

    // ツール状態
    this.currentTool = 'select'; // 'select' | 'pen' | 'highlighter' | 'line' | 'arrow' | 'rect' | 'circle' | 'mosaic' | 'eraser' | 'eyedropper'
    this.previousTool = 'select';
    this.penColor = '#000000';
    this.penSize = 4;

    // スライド要素データ [{ id, type: 'image'|'text'|'drawing', ... }]
    this.elements = [];
    this.selectedElementId = null;
    this.selectedElementIds = new Set(); // 複数選択要素ID群
    this.activeDrawingLayerId = null;
    this.elementZCounter = 1;

    // 要素ドラッグ・リサイズ・回転用
    this.isDraggingElement = false;
    this.isResizingElement = false;
    this.isRotatingElement = false;
    this.activeResizeHandle = null;
    this.dragStartCoords = { x: 0, y: 0 };
    this.rotateCenterCoords = { x: 0, y: 0 };
    this.resizeAnchorCoords = null;
    this.elementInitialRect = { x: 0, y: 0, width: 0, height: 0 };
    this.elementInitialRects = new Map(); // 複数ドラッグ用初期位置マップ (id -> { x, y, width, height })
    this.elementInitialRotation = 0;
    this.isCloneDrag = false;
    this.hasClonedForDrag = false;
    this.copiedStyle = null;

    // 範囲選択（ラバーバンド）用
    this.isMarqueeSelecting = false;
    this.marqueeStartCoords = { x: 0, y: 0 };
    this.marqueeElement = null;

    // スナップ整列・ガイド線・操作ヒント・ヘルプ
    this.snapThreshold = 8;
    this.snapGuidesLayer = document.getElementById('snap-guides-layer');
    this.statusHintBar = document.getElementById('status-hint-bar');
    this.statusHintText = document.getElementById('status-hint-text');
    this.modalHelp = document.getElementById('modal-help');

    // サブマネージャーの初期化
    this.stockManager = new StockManager(this);
    this.drawingEngine = new DrawingEngine(this);
    this.layerManager = new LayerManager(this);
    this.quickToolbar = new QuickToolbarManager(this);
    this.projectIO = new ProjectIOManager(this);
    this.elementManager = new ElementManager(this);
    this.interactionManager = new InteractionManager(this);

    this.init();
  }

  async init() {
    // 初回の手書きレイヤー（手書きレイヤー 1）を作成
    if (!this.elements.some(el => el.type === 'drawing')) {
      this.addDrawingLayer('手書きレイヤー 1');
    }

    this.setCanvasDimensions(this.canvasWidth, this.canvasHeight);
    this.initEvents();
    this.updateStylePreview();

    // 標準素材の読み込み
    await this.stockManager.loadPresets();
    this.layerManager.render();

    window.addEventListener('resize', () => {
      if (this.zoomMode === 'fit') this.setZoomFit();
    });
  }

  // 新規手書きレイヤーの追加
  addDrawingLayer(name = null, initialImage = null) {
    const drawingCount = this.elements.filter(el => el.type === 'drawing').length + 1;
    const id = `draw-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    const layerName = name || `手書きレイヤー ${drawingCount}`;

    // スライド表示用Canvas
    const cv = document.createElement('canvas');
    cv.className = 'slide-drawing-canvas';
    cv.width = this.canvasWidth;
    cv.height = this.canvasHeight;
    cv.dataset.elementId = id;
    const ctx = cv.getContext('2d');

    // 画面外保護用内部バッファCanvas (1920×1080)
    const bufCv = document.createElement('canvas');
    bufCv.width = 1920;
    bufCv.height = 1080;
    const bufCtx = bufCv.getContext('2d');

    if (initialImage) {
      ctx.drawImage(initialImage, 0, 0);
      bufCtx.drawImage(initialImage, 0, 0);
    }

    const layer = {
      id,
      type: 'drawing',
      name: layerName,
      zIndex: ++this.elementZCounter,
      opacity: 1.0,
      canvas: cv,
      ctx: ctx,
      bufferCanvas: bufCv,
      bufferCtx: bufCtx,
      history: [ctx.getImageData(0, 0, this.canvasWidth, this.canvasHeight)],
      redoStack: []
    };

    cv.style.zIndex = layer.zIndex;
    this.elements.push(layer);
    this.activeDrawingLayerId = id;
    this.selectedElementId = id;

    if (this.layerObjects) {
      this.layerObjects.appendChild(cv);
    }

    if (this.layerManager) this.layerManager.render();
    return layer;
  }

  // アクティブな手書きレイヤーを取得
  getActiveDrawingLayer() {
    let layer = this.elements.find(el => el.type === 'drawing' && el.id === this.activeDrawingLayerId);
    if (!layer) {
      layer = this.elements.find(el => el.type === 'drawing');
      if (layer) this.activeDrawingLayerId = layer.id;
    }
    return layer;
  }

  // スライドサイズ変更（画面外データ保護・復元）
  setCanvasDimensions(w, h) {
    const newW = Math.max(100, Math.min(1920, parseInt(w, 10) || 1920));
    const newH = Math.max(100, Math.min(1080, parseInt(h, 10) || 1080));

    // 1. サイズ変更前に全手書きレイヤーの描画を内部保護バッファに同期
    this.syncAllDrawingsToBuffer();

    this.canvasWidth = newW;
    this.canvasHeight = newH;

    // UI連動
    const inputW = document.getElementById('input-canvas-width');
    const inputH = document.getElementById('input-canvas-height');
    const rangeW = document.getElementById('range-canvas-width');
    const rangeH = document.getElementById('range-canvas-height');
    if (inputW && document.activeElement !== inputW) inputW.value = this.canvasWidth;
    if (inputH && document.activeElement !== inputH) inputH.value = this.canvasHeight;
    if (rangeW) rangeW.value = this.canvasWidth;
    if (rangeH) rangeH.value = this.canvasHeight;

    const labelRes = document.getElementById('label-current-resolution');
    if (labelRes) {
      labelRes.textContent = `${this.canvasWidth} × ${this.canvasHeight}`;
    }

    if (this.artboard) {
      this.artboard.style.width = `${this.canvasWidth}px`;
      this.artboard.style.height = `${this.canvasHeight}px`;
    }

    // 2. 最前面イベントキャプチャCanvasのサイズ更新
    if (this.drawEventCatcher) {
      this.drawEventCatcher.width = this.canvasWidth;
      this.drawEventCatcher.height = this.canvasHeight;
    }

    // 3. 各手書きレイヤーのCanvasサイズ更新し保護バッファから復元
    this.elements.filter(el => el.type === 'drawing').forEach(layer => {
      layer.canvas.width = this.canvasWidth;
      layer.canvas.height = this.canvasHeight;
      layer.ctx.drawImage(layer.bufferCanvas, 0, 0);
    });

    this.setZoomFit();
  }

  // 全手書きレイヤーの現在の描画を1920×1080保護バッファに同期
  syncAllDrawingsToBuffer() {
    this.elements.filter(el => el.type === 'drawing').forEach(layer => {
      layer.bufferCtx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
      layer.bufferCtx.drawImage(layer.canvas, 0, 0);
    });
  }

  // ズーム制御
  setZoomFit() {
    if (!this.canvasWorkspace) return;
    const workRect = this.canvasWorkspace.getBoundingClientRect();
    const pad = 40;
    const availW = Math.max(100, workRect.width - pad * 2);
    const availH = Math.max(100, workRect.height - pad * 2);

    const fitScale = Math.min(availW / this.canvasWidth, availH / this.canvasHeight, 1.0);
    this.zoomScale = fitScale;
    this.zoomMode = 'fit';
    this.panX = 0;
    this.panY = 0;

    this.applyTransform();

    const zoomDisplay = document.getElementById('zoom-display');
    if (zoomDisplay) zoomDisplay.textContent = 'Fit';
  }

  setZoom(scale) {
    const clamped = Math.max(0.1, Math.min(4.0, scale));
    this.zoomScale = clamped;
    this.zoomMode = 'custom';
    this.applyTransform();

    const zoomDisplay = document.getElementById('zoom-display');
    if (zoomDisplay) zoomDisplay.textContent = `${Math.round(clamped * 100)}%`;
  }

  applyTransform() {
    if (!this.containerWrapper) return;
    this.containerWrapper.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoomScale})`;
  }

  // イベント初期化
  initEvents() {
    // ツール切り替えボタン（ドロップダウン付きツールは個別設定）
    document.querySelectorAll('[data-tool]').forEach(btn => {
      if (btn.id === 'btn-tool-rect' || btn.id === 'btn-tool-circle') return;
      btn.addEventListener('click', () => {
        this.setTool(btn.dataset.tool);
      });
    });

    // テキスト追加ボタン
    const btnTitle = document.getElementById('btn-add-title');
    const btnBody = document.getElementById('btn-add-body');
    if (btnTitle) btnTitle.addEventListener('click', () => this.addTextElement('title'));
    if (btnBody) btnBody.addEventListener('click', () => this.addTextElement('body'));

    // ポップオーバー排他クローズ用ヘルパー
    const closeAllPopovers = (exceptEl = null) => {
      const popovers = [
        document.getElementById('style-popover-panel'),
        document.getElementById('menu-tool-rect'),
        document.getElementById('menu-tool-circle'),
        document.getElementById('save-dropdown-menu'),
        document.getElementById('size-dropdown-panel')
      ];
      popovers.forEach(p => {
        if (p && p !== exceptEl) {
          p.classList.remove('show');
          p.style.display = '';
        }
      });
    };
    this.closeAllPopovers = closeAllPopovers;

    // スタイルポップオーバー開閉
    const btnStyleTrigger = document.getElementById('btn-style-trigger');
    const stylePopoverPanel = document.getElementById('style-popover-panel');
    if (btnStyleTrigger && stylePopoverPanel) {
      btnStyleTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = stylePopoverPanel.classList.contains('show');
        closeAllPopovers();
        if (!isOpen) {
          stylePopoverPanel.classList.add('show');
        }
      });
      stylePopoverPanel.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }

    // スタイルスライダー
    const inputPenSize = document.getElementById('input-pen-size');
    if (inputPenSize) {
      inputPenSize.addEventListener('input', (e) => {
        this.setPenSize(e.target.value);
      });
    }

    // カラーパレット（スウォッチ & カスタムカラー）
    document.querySelectorAll('.style-swatch, [data-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setColor(btn.dataset.color);
      });
    });

    const inputColor = document.getElementById('input-color');
    if (inputColor) {
      inputColor.addEventListener('input', (e) => {
        this.setColor(e.target.value);
      });
    }

    // 太さ選択（互換性）
    const selectSize = document.getElementById('select-size');
    if (selectSize) {
      selectSize.addEventListener('change', (e) => {
        this.setPenSize(e.target.value);
      });
    }

    // 四角・円のスプリットボタンドロップダウン設定
    const setupToolSplit = (mainBtnId, caretBtnId, menuId, defaultTool, svgs) => {
      const mainBtn = document.getElementById(mainBtnId);
      const caretBtn = document.getElementById(caretBtnId);
      const menu = document.getElementById(menuId);
      if (!mainBtn || !caretBtn || !menu) return;

      // メインボタンクリック：現在のモードで即座にツール選択
      mainBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllPopovers();
        this.setTool(mainBtn.dataset.tool || defaultTool);
      });

      // ▾ボタンクリック：ワンクリックで即座にメニュー開閉（排他制御）
      caretBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = menu.classList.contains('show');
        closeAllPopovers();
        if (!isOpen) {
          menu.classList.add('show');
        }
      });

      // メニュー内アイテムクリック：モード選択
      menu.querySelectorAll('.tool-dropdown-item').forEach(item => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          const subtool = item.dataset.subtool;
          mainBtn.dataset.tool = subtool;
          const iconSpan = mainBtn.querySelector(`#icon-${mainBtnId.replace('btn-', '')}`);
          if (iconSpan && svgs[subtool]) {
            iconSpan.innerHTML = svgs[subtool];
          }
          menu.querySelectorAll('.tool-dropdown-item').forEach(it => {
            it.classList.toggle('active', it === item);
          });
          menu.classList.remove('show');
          this.setTool(subtool);
        });
      });
    };

    const rectSvgs = {
      'rect': '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>',
      'rect-fill': '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>',
      'rect-erase': '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"><rect width="18" height="18" x="3" y="3" rx="2"/><path stroke-dasharray="none" d="m8 8 8 8M16 8l-8 8"/></svg>'
    };
    setupToolSplit('btn-tool-rect', 'btn-caret-rect', 'menu-tool-rect', 'rect', rectSvgs);

    const circleSvgs = {
      'circle': '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/></svg>',
      'circle-fill': '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="12" r="10"/></svg>',
      'circle-erase': '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"><circle cx="12" cy="12" r="10"/><path stroke-dasharray="none" d="m8 8 8 8M16 8l-8 8"/></svg>'
    };
    setupToolSplit('btn-tool-circle', 'btn-caret-circle', 'menu-tool-circle', 'circle', circleSvgs);

    // ポップオーバー等の外側クリックで閉じる
    window.addEventListener('click', () => {
      closeAllPopovers();
    });

    // スライドサイズ変更イベント
    const rangeW = document.getElementById('range-canvas-width');
    const rangeH = document.getElementById('range-canvas-height');
    const inputW = document.getElementById('input-canvas-width');
    const inputH = document.getElementById('input-canvas-height');

    if (rangeW) rangeW.addEventListener('input', () => this.setCanvasDimensions(rangeW.value, this.canvasHeight));
    if (rangeH) rangeH.addEventListener('input', () => this.setCanvasDimensions(this.canvasWidth, rangeH.value));
    if (inputW) {
      inputW.addEventListener('change', () => this.setCanvasDimensions(inputW.value, this.canvasHeight));
      inputW.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.setCanvasDimensions(inputW.value, this.canvasHeight);
      });
    }
    if (inputH) {
      inputH.addEventListener('change', () => this.setCanvasDimensions(this.canvasWidth, inputH.value));
      inputH.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.setCanvasDimensions(this.canvasWidth, inputH.value);
      });
    }

    // プリセットボタン
    const presetMax = document.getElementById('btn-preset-max');
    const preset169 = document.getElementById('btn-preset-16-9');
    const preset43 = document.getElementById('btn-preset-4-3');
    if (presetMax) presetMax.addEventListener('click', () => this.setCanvasDimensions(1920, 1080));
    if (preset169) preset169.addEventListener('click', () => this.setCanvasDimensions(1920, 1080));
    if (preset43) preset43.addEventListener('click', () => this.setCanvasDimensions(1440, 1080));

    // ズームボタン
    const btnZoomIn = document.getElementById('btn-zoom-in');
    const btnZoomOut = document.getElementById('btn-zoom-out');
    const btnZoomFit = document.getElementById('btn-zoom-fit');
    if (btnZoomIn) btnZoomIn.addEventListener('click', () => this.setZoom(this.zoomScale + 0.15));
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => this.setZoom(this.zoomScale - 0.15));
    if (btnZoomFit) btnZoomFit.addEventListener('click', () => this.setZoomFit());

    // レイヤードロワートグル
    const btnToggleLayers = document.getElementById('btn-toggle-layers');
    const btnCloseLayers = document.getElementById('btn-close-layers');
    if (btnToggleLayers) btnToggleLayers.addEventListener('click', () => this.toggleLayersSidebar());
    if (btnCloseLayers) btnCloseLayers.addEventListener('click', () => this.toggleLayersSidebar(false));

    // 履歴・保存・読み込み・出力ボタン
    const btnUndo = document.getElementById('btn-undo');
    const btnRedo = document.getElementById('btn-redo');
    const btnCopyPng = document.getElementById('btn-copy-png');
    const btnExportPng = document.getElementById('btn-export-png');
    const btnSaveProject = document.getElementById('btn-save-project');
    const btnOpenProject = document.getElementById('btn-open-project');

    // 解像度開閉パネル制御
    const btnToggleSize = document.getElementById('btn-toggle-size-panel');
    const panelSize = document.getElementById('size-dropdown-panel');
    if (btnToggleSize && panelSize) {
      btnToggleSize.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = panelSize.classList.contains('show');
        closeAllPopovers();
        if (!isOpen) {
          panelSize.classList.add('show');
        }
      });
      panelSize.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }

    // 保存ドロップダウンメニュー制御
    const btnSaveMenuToggle = document.getElementById('btn-save-menu-toggle');
    const menuSave = document.getElementById('save-dropdown-menu');
    if (btnSaveMenuToggle && menuSave) {
      btnSaveMenuToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = menuSave.classList.contains('show');
        closeAllPopovers();
        if (!isOpen) {
          menuSave.classList.add('show');
        }
      });
      menuSave.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }

    if (btnUndo) btnUndo.addEventListener('click', () => this.undoAnnotation());
    if (btnRedo) btnRedo.addEventListener('click', () => this.redoAnnotation());
    if (btnCopyPng) {
      btnCopyPng.addEventListener('click', () => {
        if (menuSave) menuSave.style.display = 'none';
        this.copyPngToClipboard();
      });
    }
    if (btnExportPng) {
      btnExportPng.addEventListener('click', () => {
        if (menuSave) menuSave.style.display = 'none';
        this.exportPng();
      });
    }
    if (btnSaveProject) {
      btnSaveProject.addEventListener('click', () => {
        if (menuSave) menuSave.style.display = 'none';
        this.saveProjectZip();
      });
    }
    if (btnOpenProject) btnOpenProject.addEventListener('click', () => this.openLoadModal());

    // 読み込みモーダル内イベント
    this.initLoadModalEvents();

    // ヘルプモーダル内イベント
    this.initHelpModalEvents();

    // ワークスペースのマウス・ドラッグイベント（パン、オブジェクト移動・リサイズ）
    this.initWorkspaceEvents();

    // 最前面描画キャンバスのポインターイベント（マウス、ペンタブ、スタイラス、タッチ完全対応）
    if (this.drawEventCatcher) {
      const catcher = this.drawEventCatcher;

      catcher.addEventListener('pointerdown', (e) => {
        if (catcher.setPointerCapture) {
          try {
            catcher.setPointerCapture(e.pointerId);
          } catch (_) {}
        }
        this.drawingEngine.handlePointerDown(e);
      });

      catcher.addEventListener('pointermove', (e) => {
        this.drawingEngine.handlePointerMove(e);
      });

      const onPointerEnd = (e) => {
        if (catcher.releasePointerCapture) {
          try {
            catcher.releasePointerCapture(e.pointerId);
          } catch (_) {}
        }
        this.drawingEngine.handlePointerUp(e);
      };

      catcher.addEventListener('pointerup', onPointerEnd);
      catcher.addEventListener('pointercancel', onPointerEnd);
      catcher.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // キャンバスへの素材D&D受け入れ
    if (this.artboard) {
      this.artboard.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      });
      this.artboard.addEventListener('drop', (e) => {
        e.preventDefault();
        const coords = this.getCanvasCoords(e);
        const svgIconData = e.dataTransfer.getData('application/x-svg-icon');
        if (svgIconData) {
          try {
            const item = JSON.parse(svgIconData);
            this.addSvgIconElement(item, 80, coords.x, coords.y);
            return;
          } catch (_) {}
        }
        const src = e.dataTransfer.getData('text/plain');
        if (src) {
          this.addImageElement(src, 300, coords.x, coords.y);
        }
      });
      this.artboard.addEventListener('mousedown', (e) => {
        if (this.interactionManager) {
          this.interactionManager.handleArtboardMouseDown(e);
        }
      });
    }
  }

  // ワークスペースのマウス・ドラッグ・キー操作
  initWorkspaceEvents() {
    if (this.interactionManager) {
      this.interactionManager.initWorkspaceEvents();
    }
  }

  // 読み込みモーダル内イベント
  initLoadModalEvents() {
    if (this.projectIO) this.projectIO.initLoadModalEvents();
  }

  // ヘルプモーダル内イベント
  initHelpModalEvents() {
    const btnHelp = document.getElementById('btn-help');
    const btnCloseHelp = document.getElementById('btn-close-help');
    const btnDismissHelp = document.getElementById('btn-dismiss-help');
    const modalHelp = document.getElementById('modal-help');

    if (btnHelp) {
      btnHelp.addEventListener('click', () => this.openHelpModal());
    }
    if (btnCloseHelp) {
      btnCloseHelp.addEventListener('click', () => this.closeHelpModal());
    }
    if (btnDismissHelp) {
      btnDismissHelp.addEventListener('click', () => this.closeHelpModal());
    }
    if (modalHelp) {
      modalHelp.addEventListener('click', (e) => {
        if (e.target === modalHelp) {
          this.closeHelpModal();
        }
      });
    }
  }

  openHelpModal() {
    const modal = document.getElementById('modal-help');
    if (modal) modal.style.display = 'flex';
  }

  closeHelpModal() {
    const modal = document.getElementById('modal-help');
    if (modal) modal.style.display = 'none';
  }

  // スナップ計算（Altキーでスナップ無効化、Shiftキーで直交移動）
  calculateSnap(elem, rawX, rawY, isAltPressed, isShiftPressed) {
    if (this.interactionManager) {
      return this.interactionManager.calculateSnap(elem, rawX, rawY, isAltPressed, isShiftPressed);
    }
    return { x: Math.round(rawX), y: Math.round(rawY), xGuide: null, yGuide: null };
  }

  // ガイド線描画
  showSnapGuides(snap) {
    if (this.interactionManager) {
      this.interactionManager.showSnapGuides(snap);
    }
  }

  // ガイド線消去
  clearSnapGuides() {
    if (this.interactionManager) {
      this.interactionManager.clearSnapGuides();
    }
  }

  // 操作ヒントバー設定
  setHint(html) {
    if (this.statusHintBar && this.statusHintText) {
      this.statusHintText.innerHTML = html;
      this.statusHintBar.style.display = 'flex';
    }
  }

  // 操作ヒントバー非表示
  clearHint() {
    if (this.statusHintBar) {
      this.statusHintBar.style.display = 'none';
    }
  }

  // ツール変更
  setTool(toolName) {
    if (this.currentTool !== 'eyedropper') {
      this.previousTool = this.currentTool;
    }
    this.currentTool = toolName;

    if (toolName.startsWith('rect')) {
      const btn = document.getElementById('btn-tool-rect');
      if (btn) btn.dataset.tool = toolName;
    } else if (toolName.startsWith('circle')) {
      const btn = document.getElementById('btn-tool-circle');
      if (btn) btn.dataset.tool = toolName;
    }

    document.querySelectorAll('[data-tool]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });

    const isDrawingTool = toolName !== 'select';
    if (this.drawEventCatcher) {
      this.drawEventCatcher.classList.toggle('interactive', isDrawingTool);
    }

    if (isDrawingTool) {
      this.selectElement(null);
      this.getActiveDrawingLayer();
    } else {
      this.updateElementSelectionVisuals();
    }
  }

  setColor(color) {
    this.penColor = color;
    document.querySelectorAll('[data-color]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.color.toLowerCase() === color.toLowerCase());
    });
    const inputColor = document.getElementById('input-color');
    if (inputColor) inputColor.value = color;

    // テキスト要素またはSVGアイコン選択中なら色もリアルタイム変更
    if (this.selectedElementId) {
      const elem = this.elements.find(el => el.id === this.selectedElementId);
      if (elem) {
        if (elem.type === 'text') {
          elem.color = color;
          const textDiv = this.layerObjects.querySelector(`[data-element-id="${elem.id}"] .slide-text-content`);
          if (textDiv) textDiv.style.color = color;
        } else if (elem.isSvgIcon) {
          this.updateSvgIcon(elem.id, { strokeColor: color });
        }
      }
    }
    this.updateStylePreview();
  }

  setPenSize(size) {
    this.penSize = Math.max(1, Math.min(64, parseInt(size, 10) || 4));
    const inputPenSize = document.getElementById('input-pen-size');
    if (inputPenSize) inputPenSize.value = this.penSize;
    const selectSize = document.getElementById('select-size');
    if (selectSize) selectSize.value = this.penSize;

    // SVGアイコン選択中なら太さも追従
    if (this.selectedElementId) {
      const elem = this.elements.find(el => el.id === this.selectedElementId);
      if (elem && elem.isSvgIcon) {
        const mappedWidth = Math.max(0.5, Math.min(8, Math.round(this.penSize / 2 * 2) / 2 || 2));
        this.updateSvgIcon(elem.id, { strokeWidth: mappedWidth });
      }
    }

    this.updateStylePreview();
  }

  updateStylePreview() {
    const dot = document.getElementById('style-color-dot');
    if (dot) dot.style.backgroundColor = this.penColor;

    const ind = document.getElementById('style-size-indicator');
    if (ind) ind.style.height = `${Math.min(12, Math.max(2, this.penSize))}px`;

    const badge = document.getElementById('style-size-value-badge');
    if (badge) badge.textContent = this.penSize;

    const wavePath = document.getElementById('style-wave-path');
    if (wavePath) {
      wavePath.setAttribute('stroke', this.penColor);
      wavePath.setAttribute('stroke-width', this.penSize);
    }

    document.querySelectorAll('.style-swatch').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.color.toLowerCase() === this.penColor.toLowerCase());
    });
  }

  // スライド上に画像要素を追加
  addImageElement(src, defaultWidth = 300, customX = null, customY = null) {
    if (this.elementManager) return this.elementManager.addImageElement(src, defaultWidth, customX, customY);
  }

  // SVGテキストから指定色・太さのDataURLを生成
  buildSvgDataUrl(svgText, strokeColor = '#1e293b', strokeWidth = 2) {
    return this.elementManager ? this.elementManager.buildSvgDataUrl(svgText, strokeColor, strokeWidth) : '';
  }

  // スライド上にSVGアイコン要素を追加（色・太さ変更可能）
  addSvgIconElement(item, defaultSize = 80, customX = null, customY = null) {
    if (this.elementManager) return this.elementManager.addSvgIconElement(item, defaultSize, customX, customY);
  }

  // SVGアイコンの色・太さを更新
  updateSvgIcon(elemId, { strokeColor, strokeWidth }) {
    if (this.elementManager) this.elementManager.updateSvgIcon(elemId, { strokeColor, strokeWidth });
  }

  // SVGアイコンの線の太さをステップ増減
  stepSvgStrokeWidth(delta) {
    if (this.elementManager) this.elementManager.stepSvgStrokeWidth(delta);
  }

  // テキストの描画サイズを計測
  measureTextContentSize(text, fontSize, fontWeight, sourceEl = null) {
    return this.elementManager ? this.elementManager.measureTextContentSize(text, fontSize, fontWeight, sourceEl) : { width: 100, height: 40 };
  }

  // テキスト要素を中身の文字列サイズにフィット
  fitTextElementToContent(elemId) {
    if (this.elementManager) this.elementManager.fitTextElementToContent(elemId);
  }

  // スライド上にテキスト要素を追加
  addTextElement(variant = 'title') {
    if (this.elementManager) return this.elementManager.addTextElement(variant);
  }

  // スライド上に角丸四角形（シェイプ）要素を追加
  addRectShapeElement(customX = null, customY = null, customW = 320, customH = 200, strokeColor = null, fillColor = 'transparent', strokeWidth = 2, borderRadius = 12) {
    if (this.elementManager) return this.elementManager.addRectShapeElement(customX, customY, customW, customH, strokeColor, fillColor, strokeWidth, borderRadius);
  }

  // スライド上に円（シェイプ）要素を追加
  addCircleShapeElement(customX = null, customY = null, customW = 200, customH = 200, strokeColor = null, fillColor = 'transparent', strokeWidth = 2) {
    if (this.elementManager) return this.elementManager.addCircleShapeElement(customX, customY, customW, customH, strokeColor, fillColor, strokeWidth);
  }

  // スライド上に直線または矢印要素を追加
  addLineShapeElement(x1, y1, x2, y2, strokeColor = null, strokeWidth = 2, isArrow = false) {
    if (this.elementManager) return this.elementManager.addLineShapeElement(x1, y1, x2, y2, strokeColor, strokeWidth, isArrow);
  }

  // 直線・矢印のSVG内容を再描画
  refreshLineSvg(svgEl, elem) {
    if (this.elementManager) this.elementManager.refreshLineSvg(svgEl, elem);
  }

  // クイックツールバーのセレクトボックスの値を同期する共通ヘルパー
  syncSelectValue(selectEl, value, unit = 'px') {
    if (!selectEl) return;
    const numVal = Number(value);
    let opt = Array.from(selectEl.options).find(o => Number(o.value) === numVal);
    if (!opt) {
      opt = document.createElement('option');
      opt.value = String(value);
      opt.textContent = `${value}${unit}`;
      const options = Array.from(selectEl.options);
      const nextOpt = options.find(o => Number(o.value) > numVal);
      if (nextOpt) {
        selectEl.insertBefore(opt, nextOpt);
      } else {
        selectEl.appendChild(opt);
      }
    }
    selectEl.value = opt.value;
  }

  // テキストプロパティの更新
  updateTextElement(id, updates = {}) {
    if (this.elementManager) this.elementManager.updateTextElement(id, updates);
  }

  // テキストの枠線太さステップ変更
  stepTextBorderWidth(delta) {
    if (this.elementManager) this.elementManager.stepTextBorderWidth(delta);
  }

  // テキストの角丸ステップ変更
  stepTextBorderRadius(delta) {
    if (this.elementManager) this.elementManager.stepTextBorderRadius(delta);
  }

  // 図形プロパティの更新
  updateShapeElement(id, updates = {}) {
    if (this.elementManager) this.elementManager.updateShapeElement(id, updates);
  }

  // 四角形の角丸ステップ変更
  stepShapeBorderRadius(delta) {
    if (this.elementManager) this.elementManager.stepShapeBorderRadius(delta);
  }

  // 図形の枠線太さステップ変更
  stepShapeStrokeWidth(delta) {
    if (this.elementManager) this.elementManager.stepShapeStrokeWidth(delta);
  }

  // 要素の変形スタイル適用（回転・反転）
  applyElementTransform(elDiv, elem) {
    if (this.elementManager) this.elementManager.applyElementTransform(elDiv, elem);
  }

  // 要素一覧のDOMレンダリング
  renderElements() {
    if (this.elementManager) this.elementManager.renderElements();
  }

  // 要素の選択枠・リサイズハンドル・ツールバー等のビジュアル更新
  updateElementSelectionVisuals() {
    if (this.elementManager) this.elementManager.updateElementSelectionVisuals();
  }

  // 選択中要素のスタイルをコピー
  copyElementStyle() {
    if (this.elementManager) this.elementManager.copyElementStyle();
  }

  // 選択中要素にコピー済みスタイルを適用
  pasteElementStyle() {
    if (this.elementManager) this.elementManager.pasteElementStyle();
  }

  // フローティングクイック操作バーの更新
  updateFloatingToolbar() {
    if (this.quickToolbar) {
      this.quickToolbar.update();
    }
  }

  // フォントサイズの直接設定
  setTextFontSize(size) {
    if (this.elementManager) this.elementManager.setTextFontSize(size);
  }

  // フォントサイズの増減ステップ
  stepTextFontSize(delta) {
    if (this.elementManager) this.elementManager.stepTextFontSize(delta);
  }

  // 要素の複製
  duplicateElement(id) {
    if (this.elementManager) this.elementManager.duplicateElement(id);
  }

  // フローティングツールバーの位置追従計算
  updateFloatingToolbarPosition() {
    if (this.quickToolbar) {
      this.quickToolbar.updatePosition();
    }
  }

  // 選択中要素の90度単位回転
  rotateSelectedElement(delta = 90) {
    if (this.elementManager) this.elementManager.rotateSelectedElement(delta);
  }

  // 選択中要素の左右反転
  flipSelectedElementH() {
    if (this.elementManager) this.elementManager.flipSelectedElementH();
  }

  // 選択中要素の上下反転
  flipSelectedElementV() {
    if (this.elementManager) this.elementManager.flipSelectedElementV();
  }

  selectElement(id, isMulti = false) {
    if (this.elementManager) this.elementManager.selectElement(id, isMulti);
  }

  selectElements(ids = []) {
    if (this.elementManager) this.elementManager.selectElements(ids);
  }

  deleteSelectedElement() {
    if (this.elementManager) this.elementManager.deleteSelectedElement();
  }

  deleteElementById(id) {
    if (this.elementManager) this.elementManager.deleteElementById(id);
  }

  // 要素状態の履歴スナップショット記録
  recordHistory() {
    if (!this.elementHistory) {
      this.elementHistory = [];
      this.elementRedoStack = [];
    }
    try {
      const snapshot = this.elements
        .filter(el => el.type !== 'drawing')
        .map(el => JSON.parse(JSON.stringify(el)));
      this.elementHistory.push(snapshot);
      if (this.elementHistory.length > 50) this.elementHistory.shift();
      this.elementRedoStack = [];
    } catch (_) {}
  }

  toggleLayersSidebar(forceState = null) {
    const sidebar = document.getElementById('layers-sidebar');
    const toggleBtn = document.getElementById('btn-toggle-layers');
    if (!sidebar) return;

    const shouldOpen = forceState !== null ? forceState : sidebar.classList.contains('collapsed');
    sidebar.classList.toggle('collapsed', !shouldOpen);
    if (toggleBtn) toggleBtn.classList.toggle('active', shouldOpen);

    setTimeout(() => {
      if (this.zoomMode === 'fit') this.setZoomFit();
    }, 200);
  }

  getCanvasCoords(e) {
    if (this.interactionManager) {
      return this.interactionManager.getCanvasCoords(e);
    }
    const target = this.drawEventCatcher || this.artboard;
    if (!target) return { x: 0, y: 0 };
    const rect = target.getBoundingClientRect();
    const scaleX = this.canvasWidth / rect.width;
    const scaleY = this.canvasHeight / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  pickColorAt(x, y) {
    const clampX = Math.max(0, Math.min(this.canvasWidth - 1, Math.floor(x)));
    const clampY = Math.max(0, Math.min(this.canvasHeight - 1, Math.floor(y)));
    const exportCv = this.buildFlattenedCanvas();
    const expCtx = exportCv.getContext('2d');
    const p = expCtx.getImageData(clampX, clampY, 1, 1).data;
    const hex = `#${((1 << 24) + (p[0] << 16) + (p[1] << 8) + p[2]).toString(16).slice(1)}`;
    this.setColor(hex);
  }

  saveLayerHistory(layer) {
    if (!layer || !layer.ctx) return;
    const snap = layer.ctx.getImageData(0, 0, this.canvasWidth, this.canvasHeight);
    layer.history.push(snap);
    if (layer.history.length > 30) layer.history.shift();
    layer.redoStack = [];

    // 内部保護バッファにも同期
    layer.bufferCtx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
    layer.bufferCtx.drawImage(layer.canvas, 0, 0);
  }

  undoAnnotation() {
    const layer = this.getActiveDrawingLayer();
    if (!layer || layer.history.length <= 1) return;
    const current = layer.history.pop();
    layer.redoStack.push(current);
    const prev = layer.history[layer.history.length - 1];
    layer.ctx.putImageData(prev, 0, 0);

    layer.bufferCtx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
    layer.bufferCtx.drawImage(layer.canvas, 0, 0);
  }

  redoAnnotation() {
    const layer = this.getActiveDrawingLayer();
    if (!layer || layer.redoStack.length === 0) return;
    const next = layer.redoStack.pop();
    layer.history.push(next);
    layer.ctx.putImageData(next, 0, 0);

    layer.bufferCtx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
    layer.bufferCtx.drawImage(layer.canvas, 0, 0);
  }

  // 全レイヤー統合Canvasの生成
  buildFlattenedCanvas() {
    return this.projectIO ? this.projectIO.buildFlattenedCanvas() : null;
  }

  // クリップボードへコピー
  copyPngToClipboard() {
    if (this.projectIO) return this.projectIO.copyPngToClipboard();
  }

  // PNG画像保存
  exportPng() {
    if (this.projectIO) return this.projectIO.exportPng();
  }

  // プロジェクトを ZIP アーカイブとして保存（ワンクリック出力）
  saveProjectZip() {
    if (this.projectIO) return this.projectIO.saveProjectZip();
  }

  // AI向け超軽量Markdown要約の生成
  generateAiSpecMarkdown(elements) {
    return this.projectIO ? this.projectIO.generateAiSpecMarkdown(elements) : '';
  }

  // 読み込みモーダルを開く
  openLoadModal() {
    if (this.projectIO) this.projectIO.openLoadModal();
  }

  // プロジェクト ZIP ファイルの読み込み・復元
  loadProjectZipFile(file) {
    if (this.projectIO) return this.projectIO.loadProjectZipFile(file);
  }
  // 自動検証用セルフテスト
  runSelfTest() {
    return SelfTestRunner.run(this);
  }
}

// アプリケーション起動
window.addEventListener('DOMContentLoaded', () => {
  window.slideBuilder = new SlideBuilder();
});
