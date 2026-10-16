/**
 * ElementManager
 * スライド上の各要素（テキスト、図形、画像）の生成・属性更新・DOMレンダリング・変形・選択ビジュアルを管理するクラス
 */
class ElementManager {
  constructor(app) {
    this.app = app;
  }

  // スライド上に画像要素を追加
  addImageElement(src, defaultWidth = 300, customX = null, customY = null) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const aspect = img.naturalHeight / img.naturalWidth;
      const w = Math.min(defaultWidth, this.app.canvasWidth * 0.4);
      const h = Math.round(w * aspect);

      let x = customX !== null ? Math.round(customX - w / 2) : Math.round((this.app.canvasWidth - w) / 2);
      let y = customY !== null ? Math.round(customY - h / 2) : Math.round((this.app.canvasHeight - h) / 2);

      x = Math.max(0, Math.min(this.app.canvasWidth - w, x));
      y = Math.max(0, Math.min(this.app.canvasHeight - h, y));

      const elem = {
        id: `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        type: 'image',
        name: 'イラスト素材',
        src,
        x,
        y,
        width: w,
        height: h,
        aspectRatio: aspect,
        rotation: 0,
        flipH: false,
        flipV: false,
        opacity: 1.0,
        zIndex: ++this.app.elementZCounter
      };

      this.app.elements.push(elem);
      this.app.setTool('select');
      this.renderElements();
      this.selectElement(elem.id);
    };
    img.src = src;
  }

  // SVGテキストから指定色・太さのDataURLを生成
  buildSvgDataUrl(svgText, strokeColor = '#1e293b', strokeWidth = 2) {
    if (!svgText) return '';
    let modified = svgText
      .replace(/stroke="(?!none)[^"]*"/g, `stroke="${strokeColor}"`)
      .replace(/stroke-width="[^"]*"/g, `stroke-width="${strokeWidth}"`);

    if (!/<svg[^>]*\bstroke=/i.test(modified)) {
      modified = modified.replace('<svg ', `<svg stroke="${strokeColor}" `);
    }
    if (!/<svg[^>]*\bstroke-width=/i.test(modified)) {
      modified = modified.replace('<svg ', `<svg stroke-width="${strokeWidth}" `);
    }

    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(modified);
  }

  // スライド上にSVGアイコン要素を追加（色・太さ変更可能）
  async addSvgIconElement(item, defaultSize = 80, customX = null, customY = null) {
    let rawSvg = item.rawSvg;
    if (!rawSvg) {
      try {
        const res = await fetch(item.src);
        if (res.ok) {
          rawSvg = await res.text();
          item.rawSvg = rawSvg;
        }
      } catch (e) {
        console.warn('SVGアイコン取得失敗:', e);
      }
    }

    if (!rawSvg) {
      this.addImageElement(item.src, defaultSize, customX, customY);
      return;
    }

    const strokeColor = this.app.penColor || '#1e293b';
    const strokeWidth = Math.max(1, Math.min(6, Math.round(this.app.penSize / 2) || 2));
    const dataUrl = this.buildSvgDataUrl(rawSvg, strokeColor, strokeWidth);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = defaultSize;
      const h = defaultSize;

      let x = customX !== null ? Math.round(customX - w / 2) : Math.round((this.app.canvasWidth - w) / 2);
      let y = customY !== null ? Math.round(customY - h / 2) : Math.round((this.app.canvasHeight - h) / 2);

      x = Math.max(0, Math.min(this.app.canvasWidth - w, x));
      y = Math.max(0, Math.min(this.app.canvasHeight - h, y));

      const elem = {
        id: `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        type: 'image',
        name: item.label || item.name || 'アイコン',
        isSvgIcon: true,
        iconName: item.name,
        rawSvg: rawSvg,
        strokeColor: strokeColor,
        strokeWidth: strokeWidth,
        src: dataUrl,
        x,
        y,
        width: w,
        height: h,
        aspectRatio: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        opacity: 1.0,
        zIndex: ++this.app.elementZCounter
      };

      this.app.elements.push(elem);
      this.app.setTool('select');
      this.renderElements();
      this.selectElement(elem.id);
    };
    img.src = dataUrl;
  }

  // SVGアイコンの色・太さを更新
  updateSvgIcon(elemId, { strokeColor, strokeWidth }) {
    const elem = this.app.elements.find(el => el.id === elemId);
    if (!elem || !elem.isSvgIcon || !elem.rawSvg) return;

    if (strokeColor !== undefined) elem.strokeColor = strokeColor;
    if (strokeWidth !== undefined) elem.strokeWidth = strokeWidth;

    elem.src = this.buildSvgDataUrl(elem.rawSvg, elem.strokeColor, elem.strokeWidth);

    const imgEl = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"] img`);
    if (imgEl) {
      imgEl.src = elem.src;
    }

    this.app.updateFloatingToolbar();
  }

  // SVGアイコンの線の太さをステップ増減
  stepSvgStrokeWidth(delta) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || !elem.isSvgIcon) return;

    const cur = elem.strokeWidth || 2;
    const next = Math.max(0.5, Math.min(8, Math.round((cur + delta) * 2) / 2));
    this.updateSvgIcon(elem.id, { strokeWidth: next });
  }

  // テキストの描画サイズを計測
  measureTextContentSize(text, fontSize, fontWeight, sourceEl = null) {
    const measurer = document.createElement('div');
    measurer.style.position = 'absolute';
    measurer.style.left = '-9999px';
    measurer.style.top = '-9999px';
    measurer.style.visibility = 'hidden';
    measurer.style.pointerEvents = 'none';
    measurer.style.whiteSpace = 'pre';
    measurer.style.fontSize = `${fontSize}px`;
    measurer.style.fontWeight = fontWeight || 'normal';
    measurer.style.lineHeight = '1.25';
    measurer.style.wordBreak = 'break-word';

    if (sourceEl) {
      const computed = window.getComputedStyle(sourceEl);
      measurer.style.fontFamily = computed.fontFamily;
      measurer.style.letterSpacing = computed.letterSpacing;
    } else {
      measurer.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    }

    const host = this.app.layerObjects || document.body;
    host.appendChild(measurer);

    const lines = (text || '').split('\n');
    let maxLineW = 0;
    for (const line of lines) {
      measurer.textContent = line.length > 0 ? line : ' ';
      const w = measurer.offsetWidth || measurer.scrollWidth;
      if (w > maxLineW) maxLineW = w;
    }

    const fitW = Math.max(40, Math.ceil(maxLineW) + 6);
    const lineCount = Math.max(1, lines.length);
    const fitH = Math.max(30, Math.ceil(lineCount * fontSize * 1.3));

    measurer.remove();
    return { width: fitW, height: fitH };
  }

  // テキスト要素を中身の文字列サイズにフィット
  fitTextElementToContent(elemId) {
    const elem = this.app.elements.find(el => el.id === elemId);
    if (!elem || elem.type !== 'text') return;

    const elDiv = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
    const textDiv = elDiv ? elDiv.querySelector('.slide-text-content') : null;
    if (textDiv) {
      elem.text = textDiv.innerText;
    }

    const size = this.measureTextContentSize(elem.text, elem.fontSize, elem.fontWeight, textDiv);
    const hasFrame = (elem.borderWidth && elem.borderWidth > 0) || (elem.backgroundColor && elem.backgroundColor !== 'transparent');
    const padX = hasFrame ? 24 + (elem.borderWidth || 0) * 2 : 0;
    const padY = hasFrame ? 12 + (elem.borderWidth || 0) * 2 : 0;

    const targetW = size.width + padX;
    const targetH = size.height + padY;

    if (elem.textAlign === 'center') {
      const diffW = targetW - elem.width;
      elem.x = Math.round(elem.x - diffW / 2);
    } else if (elem.textAlign === 'right') {
      const diffW = targetW - elem.width;
      elem.x = Math.round(elem.x - diffW);
    }

    elem.width = targetW;
    elem.height = targetH;
    elem.x = Math.max(0, elem.x);
    elem.y = Math.max(0, elem.y);

    if (elDiv) {
      elDiv.style.left = `${elem.x}px`;
      elDiv.style.top = `${elem.y}px`;
      elDiv.style.width = `${elem.width}px`;
      elDiv.style.height = `${elem.height}px`;
      this.applyElementTransform(elDiv, elem);
    }

    this.updateElementSelectionVisuals();
    this.app.updateFloatingToolbarPosition();
    this.app.recordHistory();
    if (this.app.layerManager) this.app.layerManager.render();
  }

  // スライド上にテキスト要素を追加
  addTextElement(variant = 'title') {
    const isTitle = variant === 'title';
    const text = isTitle ? 'タイトルを入力' : '本文テキストを入力してください';
    const fontSize = isTitle ? 64 : 32;
    const fontWeight = isTitle ? 'bold' : 'normal';

    const measured = this.measureTextContentSize(text, fontSize, fontWeight);
    const w = measured.width;
    const h = measured.height;
    const x = Math.round((this.app.canvasWidth - w) / 2);
    const y = isTitle ? 200 : 400;

    const elem = {
      id: `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      type: 'text',
      name: isTitle ? '見出し' : '本文',
      text,
      x,
      y,
      width: w,
      height: h,
      fontSize,
      color: this.app.penColor === '#ffffff' ? '#1e293b' : this.app.penColor,
      fontWeight,
      textAlign: 'center',
      borderWidth: 0,
      borderColor: '#1e293b',
      backgroundColor: 'transparent',
      borderRadius: 8,
      rotation: 0,
      flipH: false,
      flipV: false,
      opacity: 1.0,
      zIndex: ++this.app.elementZCounter
    };

    this.app.elements.push(elem);
    this.app.setTool('select');
    this.renderElements();
    this.selectElement(elem.id);
  }

  // スライド上に角丸四角形（シェイプ）要素を追加
  addRectShapeElement(customX = null, customY = null, customW = 320, customH = 200, strokeColor = null, fillColor = 'transparent', strokeWidth = 2, borderRadius = 12) {
    const w = customW;
    const h = customH;
    let x = customX !== null ? customX : Math.round((this.app.canvasWidth - w) / 2);
    let y = customY !== null ? customY : Math.round((this.app.canvasHeight - h) / 2);

    x = Math.max(0, Math.min(this.app.canvasWidth - w, x));
    y = Math.max(0, Math.min(this.app.canvasHeight - h, y));

    const sColor = strokeColor || (this.app.penColor === '#ffffff' ? '#1e293b' : (this.app.penColor || '#1e293b'));

    const elem = {
      id: `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      type: 'shape',
      shapeType: 'rect',
      name: `四角形 ${this.app.elements.filter(e => e.type === 'shape').length + 1}`,
      x,
      y,
      width: w,
      height: h,
      aspectRatio: null,
      strokeColor: sColor,
      strokeWidth,
      fillColor,
      borderRadius,
      opacity: 1.0,
      rotation: 0,
      flipH: false,
      flipV: false,
      zIndex: ++this.app.elementZCounter
    };

    this.app.elements.push(elem);
    this.app.setTool('select');
    this.renderElements();
    this.selectElement(elem.id);
    if (this.app.layerManager) this.app.layerManager.render();
    return elem;
  }

  // スライド上に円（シェイプ）要素を追加
  addCircleShapeElement(customX = null, customY = null, customW = 200, customH = 200, strokeColor = null, fillColor = 'transparent', strokeWidth = 2) {
    const w = customW;
    const h = customH;
    let x = customX !== null ? customX : Math.round((this.app.canvasWidth - w) / 2);
    let y = customY !== null ? customY : Math.round((this.app.canvasHeight - h) / 2);

    x = Math.max(0, Math.min(this.app.canvasWidth - w, x));
    y = Math.max(0, Math.min(this.app.canvasHeight - h, y));

    const sColor = strokeColor || (this.app.penColor === '#ffffff' ? '#1e293b' : (this.app.penColor || '#1e293b'));

    const elem = {
      id: `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      type: 'shape',
      shapeType: 'circle',
      name: `円 ${this.app.elements.filter(e => e.type === 'shape' && e.shapeType === 'circle').length + 1}`,
      x,
      y,
      width: w,
      height: h,
      aspectRatio: null,
      strokeColor: sColor,
      strokeWidth,
      fillColor,
      borderRadius: 9999,
      opacity: 1.0,
      rotation: 0,
      flipH: false,
      flipV: false,
      zIndex: ++this.app.elementZCounter
    };

    this.app.elements.push(elem);
    this.app.setTool('select');
    this.renderElements();
    this.selectElement(elem.id);
    if (this.app.layerManager) this.app.layerManager.render();
    return elem;
  }

  // スライド上に直線または矢印要素を追加
  addLineShapeElement(x1, y1, x2, y2, strokeColor = null, strokeWidth = 2, isArrow = false) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(20, Math.round(Math.hypot(dx, dy)));
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const h = Math.max(24, (strokeWidth || 2) * 4);
    const x = Math.round(cx - len / 2);
    const y = Math.round(cy - h / 2);

    const sColor = strokeColor || (this.app.penColor === '#ffffff' ? '#1e293b' : (this.app.penColor || '#1e293b'));
    const shapeType = isArrow ? 'arrow' : 'line';
    const count = this.app.elements.filter(e => e.type === 'shape' && e.shapeType === shapeType).length + 1;

    const elem = {
      id: `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      type: 'shape',
      shapeType,
      name: isArrow ? `矢印 ${count}` : `直線 ${count}`,
      x,
      y,
      width: len,
      height: h,
      aspectRatio: null,
      strokeColor: sColor,
      strokeWidth: strokeWidth || 2,
      fillColor: sColor,
      borderRadius: 0,
      opacity: 1.0,
      rotation: Math.round(angle),
      flipH: false,
      flipV: false,
      zIndex: ++this.app.elementZCounter
    };

    this.app.elements.push(elem);
    this.app.setTool('select');
    this.renderElements();
    this.selectElement(elem.id);
    if (this.app.layerManager) this.app.layerManager.render();
    return elem;
  }

  // 直線・矢印のSVG内容を再描画
  refreshLineSvg(svgEl, elem) {
    if (!svgEl || !elem) return;
    svgEl.innerHTML = '';
    const strokeWidth = elem.strokeWidth || 2;
    const strokeColor = elem.strokeColor || '#1e293b';
    const h = elem.height;
    const w = elem.width;
    const midY = h / 2;

    if (elem.shapeType === 'arrow') {
      const arrowSize = Math.max(10, strokeWidth * 3.5);
      const lineEndX = Math.max(0, w - arrowSize * 0.7);

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', '0');
      line.setAttribute('y1', String(midY));
      line.setAttribute('x2', String(lineEndX));
      line.setAttribute('y2', String(midY));
      line.setAttribute('stroke', strokeColor);
      line.setAttribute('stroke-width', String(strokeWidth));
      line.setAttribute('stroke-linecap', 'round');
      svgEl.appendChild(line);

      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      const pts = `${w},${midY} ${w - arrowSize},${midY - arrowSize * 0.55} ${w - arrowSize * 0.75},${midY} ${w - arrowSize},${midY + arrowSize * 0.55}`;
      poly.setAttribute('points', pts);
      poly.setAttribute('fill', strokeColor);
      svgEl.appendChild(poly);
    } else {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', '0');
      line.setAttribute('y1', String(midY));
      line.setAttribute('x2', String(w));
      line.setAttribute('y2', String(midY));
      line.setAttribute('stroke', strokeColor);
      line.setAttribute('stroke-width', String(strokeWidth));
      line.setAttribute('stroke-linecap', 'round');
      svgEl.appendChild(line);
    }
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
    const elem = this.app.elements.find(el => el.id === id);
    if (!elem || elem.type !== 'text') return;
    Object.assign(elem, updates);

    const elDiv = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
    if (elDiv) {
      const textDiv = elDiv.querySelector('.slide-text-content');
      if (textDiv) {
        if (updates.fontSize !== undefined) textDiv.style.fontSize = `${elem.fontSize}px`;
        if (updates.color !== undefined) textDiv.style.color = elem.color;
        if (updates.fontWeight !== undefined) textDiv.style.fontWeight = elem.fontWeight;
        if (updates.borderWidth !== undefined || updates.borderColor !== undefined) {
          textDiv.style.border = (elem.borderWidth && elem.borderWidth > 0)
            ? `${elem.borderWidth}px solid ${elem.borderColor || '#1e293b'}`
            : 'none';
        }
        if (updates.borderRadius !== undefined) {
          textDiv.style.borderRadius = `${elem.borderRadius || 0}px`;
        }
        if (updates.backgroundColor !== undefined) {
          textDiv.style.backgroundColor = elem.backgroundColor || 'transparent';
        }
        if (updates.textAlign !== undefined) {
          textDiv.style.textAlign = elem.textAlign;
        }
        const hasFrame = (elem.borderWidth && elem.borderWidth > 0) || (elem.backgroundColor && elem.backgroundColor !== 'transparent');
        textDiv.style.padding = hasFrame ? '6px 12px' : '0px';
      }
    }
    this.app.updateFloatingToolbar();
  }

  // テキストの枠線太さステップ変更
  stepTextBorderWidth(delta) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type !== 'text') return;
    const cur = elem.borderWidth || 0;
    const next = Math.max(0, Math.min(16, cur + delta));
    this.updateTextElement(elem.id, { borderWidth: next });
    this.app.recordHistory();
  }

  // テキストの角丸ステップ変更
  stepTextBorderRadius(delta) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type !== 'text') return;
    const cur = elem.borderRadius !== undefined ? elem.borderRadius : 8;
    const next = Math.max(0, Math.min(50, cur + delta));
    this.updateTextElement(elem.id, { borderRadius: next });
    this.app.recordHistory();
  }

  // 図形プロパティの更新
  updateShapeElement(id, updates = {}) {
    const elem = this.app.elements.find(el => el.id === id);
    if (!elem || elem.type !== 'shape') return;
    Object.assign(elem, updates);

    const elDiv = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
    if (elDiv) {
      if (elem.shapeType === 'rect') {
        const shapeContent = elDiv.querySelector('.slide-shape-content');
        if (shapeContent) {
          if (updates.strokeColor !== undefined || updates.strokeWidth !== undefined) {
            shapeContent.style.border = `${elem.strokeWidth || 2}px solid ${elem.strokeColor || '#1e293b'}`;
          }
          if (updates.borderRadius !== undefined) {
            shapeContent.style.borderRadius = `${elem.borderRadius}px`;
          }
          if (updates.fillColor !== undefined) {
            shapeContent.style.backgroundColor = elem.fillColor || 'transparent';
          }
        }
      } else if (elem.shapeType === 'circle') {
        const shapeContent = elDiv.querySelector('.slide-shape-content');
        if (shapeContent) {
          if (updates.strokeColor !== undefined || updates.strokeWidth !== undefined) {
            shapeContent.style.border = `${elem.strokeWidth || 2}px solid ${elem.strokeColor || '#1e293b'}`;
          }
          if (updates.fillColor !== undefined) {
            shapeContent.style.backgroundColor = elem.fillColor || 'transparent';
          }
        }
      } else if (elem.shapeType === 'line' || elem.shapeType === 'arrow') {
        const svgContent = elDiv.querySelector('.slide-line-svg');
        if (svgContent) {
          this.refreshLineSvg(svgContent, elem);
        }
      }
    }
    this.app.updateFloatingToolbar();
  }

  // 四角形の角丸ステップ変更
  stepShapeBorderRadius(delta) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type !== 'shape') return;
    const cur = elem.borderRadius !== undefined ? elem.borderRadius : 12;
    const next = Math.max(0, Math.min(200, cur + delta));
    this.updateShapeElement(elem.id, { borderRadius: next });
  }

  // 図形の枠線太さステップ変更
  stepShapeStrokeWidth(delta) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type !== 'shape') return;
    const cur = elem.strokeWidth !== undefined ? elem.strokeWidth : 2;
    const next = Math.max(0.5, Math.min(16, Math.round((cur + delta) * 2) / 2));
    this.updateShapeElement(elem.id, { strokeWidth: next });
  }

  // 要素の変形スタイル適用（回転・反転）
  applyElementTransform(elDiv, elem) {
    if (!elDiv || !elem) return;
    const rot = elem.rotation || 0;
    const sx = elem.flipH ? -1 : 1;
    const sy = elem.flipV ? -1 : 1;
    elDiv.style.transform = `rotate(${rot}deg) scale(${sx}, ${sy})`;
    elDiv.style.transformOrigin = 'center center';
  }

  // 要素一覧のDOMレンダリング
  renderElements() {
    if (!this.app.layerObjects) return;
    this.app.layerObjects.innerHTML = '';

    this.app.elements.forEach(elem => {
      if (elem.type === 'drawing') {
        elem.canvas.style.zIndex = elem.zIndex;
        elem.canvas.style.opacity = typeof elem.opacity === 'number' ? elem.opacity : 1.0;
        this.app.layerObjects.appendChild(elem.canvas);
        return;
      }

      const elDiv = document.createElement('div');
      elDiv.className = `slide-element ${elem.id === this.app.selectedElementId ? 'selected' : ''}`;
      elDiv.dataset.elementId = elem.id;
      elDiv.style.left = `${elem.x}px`;
      elDiv.style.top = `${elem.y}px`;
      elDiv.style.width = `${elem.width}px`;
      elDiv.style.height = `${elem.height}px`;
      elDiv.style.zIndex = elem.zIndex;
      elDiv.style.opacity = typeof elem.opacity === 'number' ? elem.opacity : 1.0;
      this.applyElementTransform(elDiv, elem);

      if (elem.type === 'image') {
        const img = document.createElement('img');
        img.crossOrigin = 'anonymous';
        img.src = elem.src;
        img.draggable = false;
        elDiv.appendChild(img);
      } else if (elem.type === 'text') {
        const textDiv = document.createElement('div');
        textDiv.className = 'slide-text-content';
        textDiv.innerText = elem.text;
        textDiv.style.fontSize = `${elem.fontSize}px`;
        textDiv.style.color = elem.color;
        textDiv.style.fontWeight = elem.fontWeight;
        textDiv.style.textAlign = elem.textAlign;
        textDiv.style.border = (elem.borderWidth && elem.borderWidth > 0)
          ? `${elem.borderWidth}px solid ${elem.borderColor || '#1e293b'}`
          : 'none';
        textDiv.style.borderRadius = `${elem.borderRadius !== undefined ? elem.borderRadius : 0}px`;
        textDiv.style.backgroundColor = elem.backgroundColor || 'transparent';
        const hasFrame = (elem.borderWidth && elem.borderWidth > 0) || (elem.backgroundColor && elem.backgroundColor !== 'transparent');
        textDiv.style.padding = hasFrame ? '6px 12px' : '0px';

        textDiv.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          elDiv.classList.add('editing');
          try {
            textDiv.contentEditable = 'plaintext-only';
          } catch (_) {
            textDiv.contentEditable = 'true';
          }
          textDiv.focus();
        });

        const syncText = () => {
          elem.text = textDiv.innerText;
          const scrollH = textDiv.scrollHeight;
          if (scrollH > elem.height) {
            elem.height = Math.round(scrollH);
            elDiv.style.height = `${elem.height}px`;
          }
        };

        textDiv.addEventListener('input', syncText);

        textDiv.addEventListener('blur', () => {
          elDiv.classList.remove('editing');
          textDiv.contentEditable = 'false';
          syncText();
          if (this.app.layerManager) this.app.layerManager.render();
        });

        textDiv.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            textDiv.blur();
          }
        });

        elDiv.appendChild(textDiv);
      } else if (elem.type === 'shape') {
        if (elem.shapeType === 'line' || elem.shapeType === 'arrow') {
          const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svgEl.setAttribute('class', 'slide-line-svg');
          svgEl.setAttribute('width', '100%');
          svgEl.setAttribute('height', '100%');
          svgEl.style.overflow = 'visible';
          svgEl.style.pointerEvents = 'none';
          this.refreshLineSvg(svgEl, elem);
          elDiv.appendChild(svgEl);
        } else {
          const shapeDiv = document.createElement('div');
          shapeDiv.className = 'slide-shape-content';
          shapeDiv.style.width = '100%';
          shapeDiv.style.height = '100%';
          shapeDiv.style.boxSizing = 'border-box';
          shapeDiv.style.border = `${elem.strokeWidth || 2}px solid ${elem.strokeColor || '#1e293b'}`;
          shapeDiv.style.borderRadius = elem.shapeType === 'circle' ? '50%' : `${elem.borderRadius !== undefined ? elem.borderRadius : 12}px`;
          shapeDiv.style.backgroundColor = elem.fillColor || 'transparent';
          shapeDiv.style.pointerEvents = 'none';
          elDiv.appendChild(shapeDiv);
        }
      }

      elDiv.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.selectElement(elem.id);
        if (this.app.layerManager && typeof this.app.layerManager.openLayerPropsModal === 'function') {
          this.app.layerManager.openLayerPropsModal(elem.id);
        }
      });

      elDiv.addEventListener('mousedown', (e) => {
        if (this.app.currentTool !== 'select') return;
        if (elDiv.classList.contains('editing')) return;
        e.preventDefault();
        e.stopPropagation();

        const handle = e.target.dataset.handle;
        if (handle) {
          this.app.isResizingElement = true;
          this.app.activeResizeHandle = handle;

          const rad = ((elem.rotation || 0) * Math.PI) / 180;
          const sx = elem.flipH ? -1 : 1;
          const sy = elem.flipV ? -1 : 1;
          const cx = elem.x + elem.width / 2;
          const cy = elem.y + elem.height / 2;

          let localAnchorX = 0;
          let localAnchorY = 0;
          if (handle === 'se') {
            localAnchorX = -elem.width / 2;
            localAnchorY = -elem.height / 2;
          } else if (handle === 'sw') {
            localAnchorX = elem.width / 2;
            localAnchorY = -elem.height / 2;
          } else if (handle === 'ne') {
            localAnchorX = -elem.width / 2;
            localAnchorY = elem.height / 2;
          } else if (handle === 'nw') {
            localAnchorX = elem.width / 2;
            localAnchorY = elem.height / 2;
          }

          const uPrime = localAnchorX * sx;
          const vPrime = localAnchorY * sy;
          this.app.resizeAnchorCoords = {
            x: cx + uPrime * Math.cos(rad) - vPrime * Math.sin(rad),
            y: cy + uPrime * Math.sin(rad) + vPrime * Math.cos(rad)
          };
        } else {
          this.app.isDraggingElement = true;
          this.app.isCloneDrag = e.ctrlKey || e.metaKey;
          this.app.hasClonedForDrag = false;

          if (e.shiftKey) {
            this.selectElement(elem.id, true);
          } else {
            if (!this.app.selectedElementIds.has(elem.id)) {
              this.selectElement(elem.id, false);
            }
          }

          if (this.app.selectedElementIds.size > 1) {
            this.app.setHint(`${this.app.selectedElementIds.size} 個の要素を選択中 &nbsp;|&nbsp; <kbd>Ctrl</kbd> ドラッグで一括複製 &nbsp;|&nbsp; <kbd>Delete</kbd> で一括削除`);
          } else {
            this.app.setHint('<kbd>Ctrl</kbd> ドラッグで複製 &nbsp;|&nbsp; <kbd>Shift</kbd> 水平・垂直移動 &nbsp;|&nbsp; <kbd>Alt</kbd> スナップ解除');
          }
        }

        this.app.elementInitialRects.clear();
        this.app.selectedElementIds.forEach(id => {
          const item = this.app.elements.find(el => el.id === id);
          if (item) {
            this.app.elementInitialRects.set(item.id, { x: item.x, y: item.y, width: item.width, height: item.height });
          }
        });

        this.app.dragStartCoords = { x: e.clientX, y: e.clientY };
        this.app.elementInitialRect = { x: elem.x, y: elem.y, width: elem.width, height: elem.height };
      });

      this.app.layerObjects.appendChild(elDiv);
    });

    this.updateElementSelectionVisuals();
    if (this.app.layerManager) this.app.layerManager.render();
  }

  // 選択ハイライト・リサイズ・回転ハンドルの更新
  updateElementSelectionVisuals() {
    if (!this.app.layerObjects) return;
    const isMulti = this.app.selectedElementIds.size > 1;
    const allDivs = this.app.layerObjects.querySelectorAll('.slide-element');
    allDivs.forEach(div => {
      const isSelected = this.app.selectedElementIds.has(div.dataset.elementId) || div.dataset.elementId === this.app.selectedElementId;
      div.classList.toggle('selected', isSelected);

      const existingHandles = div.querySelectorAll('.resize-handle');
      existingHandles.forEach(h => h.remove());
      const existingRotateStem = div.querySelector('.rotate-handle-stem');
      if (existingRotateStem) existingRotateStem.remove();
      const existingRotateHandle = div.querySelector('.rotate-handle');
      if (existingRotateHandle) existingRotateHandle.remove();

      if (isSelected && !isMulti) {
        const elem = this.app.elements.find(it => it.id === div.dataset.elementId);
        ['nw', 'ne', 'sw', 'se'].forEach(pos => {
          const handle = document.createElement('div');
          handle.className = `resize-handle ${pos}`;
          handle.dataset.handle = pos;
          if (elem && elem.type === 'text') {
            handle.title = 'ドラッグでリサイズ（ダブルクリックで枠を文字に合わせる）';
            handle.addEventListener('dblclick', (e) => {
              e.preventDefault();
              e.stopPropagation();
              this.fitTextElementToContent(elem.id);
            });
          }
          div.appendChild(handle);
        });

        const stem = document.createElement('div');
        stem.className = 'rotate-handle-stem';
        div.appendChild(stem);

        const rotHandle = document.createElement('div');
        rotHandle.className = 'rotate-handle';
        rotHandle.title = 'ドラッグして回転（Shiftで15°刻み）';

        rotHandle.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.app.isRotatingElement = true;

          const elem = this.app.elements.find(it => it.id === div.dataset.elementId);
          const rect = div.getBoundingClientRect();
          this.app.rotateCenterCoords = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
          };
          this.app.elementInitialRotation = elem ? (elem.rotation || 0) : 0;
          const dx = e.clientX - this.app.rotateCenterCoords.x;
          const dy = e.clientY - this.app.rotateCenterCoords.y;
          this.app.rotateStartAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
        });

        div.appendChild(rotHandle);
      }
    });

    document.querySelectorAll('.layer-item').forEach(item => {
      const isSelected = this.app.selectedElementIds.has(item.dataset.elementId) || item.dataset.elementId === this.app.selectedElementId;
      item.classList.toggle('selected', isSelected);
    });

    if (isMulti) {
      const tb = document.getElementById('floating-quick-toolbar');
      if (tb) tb.style.display = 'none';
      this.app.setHint(`${this.app.selectedElementIds.size} 個の要素を選択中 &nbsp;|&nbsp; <kbd>Ctrl</kbd> ドラッグで一括複製 &nbsp;|&nbsp; <kbd>Delete</kbd> で一括削除`);
    } else {
      this.app.updateFloatingToolbar();
    }
  }

  // 選択中要素のスタイルをコピー
  copyElementStyle() {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem) return;

    if (elem.type === 'text') {
      this.app.copiedStyle = {
        type: 'text',
        fontSize: elem.fontSize,
        fontWeight: elem.fontWeight,
        color: elem.color,
        textAlign: elem.textAlign,
        borderWidth: elem.borderWidth,
        borderColor: elem.borderColor,
        backgroundColor: elem.backgroundColor,
        borderRadius: elem.borderRadius
      };
      this.app.setHint('テキストの書式をコピーしました（<kbd>Ctrl+Alt+V</kbd> で適用）');
    } else if (elem.type === 'shape') {
      this.app.copiedStyle = {
        type: 'shape',
        strokeWidth: elem.strokeWidth,
        strokeColor: elem.strokeColor,
        fillColor: elem.fillColor,
        borderRadius: elem.borderRadius
      };
      this.app.setHint('図形の書式をコピーしました（<kbd>Ctrl+Alt+V</kbd> で適用）');
    }
    this.app.updateFloatingToolbar();
  }

  // 選択中要素にコピー済みスタイルを適用
  pasteElementStyle() {
    if (!this.app.selectedElementId || !this.app.copiedStyle) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem) return;

    if (elem.type === 'text') {
      const updates = {};
      if (this.app.copiedStyle.fontSize !== undefined) updates.fontSize = this.app.copiedStyle.fontSize;
      if (this.app.copiedStyle.fontWeight !== undefined) updates.fontWeight = this.app.copiedStyle.fontWeight;
      if (this.app.copiedStyle.color !== undefined) updates.color = this.app.copiedStyle.color;
      if (this.app.copiedStyle.textAlign !== undefined) updates.textAlign = this.app.copiedStyle.textAlign;
      if (this.app.copiedStyle.borderWidth !== undefined) updates.borderWidth = this.app.copiedStyle.borderWidth;
      if (this.app.copiedStyle.borderColor !== undefined) updates.borderColor = this.app.copiedStyle.borderColor;
      if (this.app.copiedStyle.backgroundColor !== undefined) updates.backgroundColor = this.app.copiedStyle.backgroundColor;
      if (this.app.copiedStyle.borderRadius !== undefined) updates.borderRadius = this.app.copiedStyle.borderRadius;
      this.updateTextElement(elem.id, updates);
      this.app.setHint('書式を適用しました');
      this.app.recordHistory();
    } else if (elem.type === 'shape') {
      const updates = {};
      if (this.app.copiedStyle.strokeWidth !== undefined) updates.strokeWidth = this.app.copiedStyle.strokeWidth;
      if (this.app.copiedStyle.strokeColor !== undefined) updates.strokeColor = this.app.copiedStyle.strokeColor;
      if (this.app.copiedStyle.fillColor !== undefined) updates.fillColor = this.app.copiedStyle.fillColor;
      if (this.app.copiedStyle.borderRadius !== undefined) updates.borderRadius = this.app.copiedStyle.borderRadius;
      this.updateShapeElement(elem.id, updates);
      this.app.setHint('書式を適用しました');
      this.app.recordHistory();
    }
  }

  // フォントサイズの直接設定
  setTextFontSize(size) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type !== 'text') return;
    elem.fontSize = Math.max(8, Math.min(300, Math.round(size)));

    const selEl = document.getElementById('quick-text-size-select');
    if (selEl) {
      let found = Array.from(selEl.options).some(opt => Number(opt.value) === elem.fontSize);
      if (!found) {
        const opt = document.createElement('option');
        opt.value = elem.fontSize;
        opt.textContent = `${elem.fontSize}px`;
        selEl.appendChild(opt);
      }
      selEl.value = elem.fontSize;
    }

    const textDiv = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"] .slide-text-content`);
    if (textDiv) textDiv.style.fontSize = `${elem.fontSize}px`;

    const inputFs = document.getElementById('props-input-fontsize');
    if (inputFs) inputFs.value = elem.fontSize;
    const rangeFs = document.getElementById('props-range-fontsize');
    if (rangeFs) rangeFs.value = Math.min(elem.fontSize, 120);
    const badgeFs = document.getElementById('props-val-fontsize');
    if (badgeFs) badgeFs.textContent = `${elem.fontSize}px`;
  }

  // フォントサイズの増減ステップ
  stepTextFontSize(delta) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type !== 'text') return;
    this.setTextFontSize((elem.fontSize || 32) + delta);
  }

  // 要素の複製
  duplicateElement(id) {
    const src = this.app.elements.find(el => el.id === id);
    if (!src || src.type === 'drawing') return;
    const cloned = JSON.parse(JSON.stringify(src));
    cloned.id = `elem-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    cloned.name = `${src.name || '要素'} (コピー)`;
    cloned.x += 30;
    cloned.y += 30;
    cloned.zIndex = ++this.app.elementZCounter;
    this.app.elements.push(cloned);
    this.renderElements();
    this.selectElement(cloned.id);
  }

  // 選択中要素の90度単位回転
  rotateSelectedElement(delta = 90) {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type === 'drawing') return;

    elem.rotation = (((elem.rotation || 0) + delta) % 360 + 360) % 360;
    const activeEl = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
    if (activeEl) this.applyElementTransform(activeEl, elem);
  }

  // 選択中要素の左右反転
  flipSelectedElementH() {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type === 'drawing') return;

    elem.flipH = !elem.flipH;
    const activeEl = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
    if (activeEl) this.applyElementTransform(activeEl, elem);
  }

  // 選択中要素の上下反転
  flipSelectedElementV() {
    if (!this.app.selectedElementId) return;
    const elem = this.app.elements.find(el => el.id === this.app.selectedElementId);
    if (!elem || elem.type === 'drawing') return;

    elem.flipV = !elem.flipV;
    const activeEl = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"]`);
    if (activeEl) this.applyElementTransform(activeEl, elem);
  }

  // 単一または複数選択
  selectElement(id, isMulti = false) {
    if (!id) {
      this.app.selectedElementIds.clear();
      this.app.selectedElementId = null;
    } else if (isMulti) {
      if (this.app.selectedElementIds.has(id)) {
        this.app.selectedElementIds.delete(id);
        const arr = Array.from(this.app.selectedElementIds);
        this.app.selectedElementId = arr.length > 0 ? arr[arr.length - 1] : null;
      } else {
        this.app.selectedElementIds.add(id);
        this.app.selectedElementId = id;
      }
    } else {
      this.app.selectedElementIds.clear();
      this.app.selectedElementIds.add(id);
      this.app.selectedElementId = id;
    }
    this.updateElementSelectionVisuals();
  }

  // 複数要素の一括選択
  selectElements(ids = []) {
    this.app.selectedElementIds = new Set(ids);
    this.app.selectedElementId = ids.length > 0 ? ids[ids.length - 1] : null;
    this.updateElementSelectionVisuals();
  }

  // 選択中要素の一括削除
  deleteSelectedElement() {
    if (this.app.selectedElementIds.size === 0 && !this.app.selectedElementId) return;
    const targetIds = this.app.selectedElementIds.size > 0 
      ? Array.from(this.app.selectedElementIds) 
      : [this.app.selectedElementId];
    
    let deletedCount = 0;
    targetIds.forEach(id => {
      const target = this.app.elements.find(item => item.id === id);
      if (!target) return;
      if (target.type === 'drawing') {
        const drawingCount = this.app.elements.filter(el => el.type === 'drawing').length;
        if (drawingCount <= 1) return;
      }
      this.app.elements = this.app.elements.filter(item => item.id !== id);
      deletedCount++;
    });

    this.app.selectedElementIds.clear();
    this.app.selectedElementId = null;

    if (deletedCount > 0) {
      this.renderElements();
      this.app.recordHistory();
    }
  }

  // ID指定での要素削除
  deleteElementById(id) {
    const target = this.app.elements.find(item => item.id === id);
    if (!target) return;

    if (target.type === 'drawing') {
      const drawingCount = this.app.elements.filter(el => el.type === 'drawing').length;
      if (drawingCount <= 1) {
        Toast.show('最後の手書きレイヤーは削除できません', 'error');
        return;
      }
    }

    this.app.elements = this.app.elements.filter(item => item.id !== id);
    this.app.selectedElementIds.delete(id);
    if (this.app.selectedElementId === id) {
      const arr = Array.from(this.app.selectedElementIds);
      this.app.selectedElementId = arr.length > 0 ? arr[arr.length - 1] : null;
    }
    if (this.app.activeDrawingLayerId === id) {
      const remainingDrawings = this.app.elements.filter(el => el.type === 'drawing');
      this.app.activeDrawingLayerId = remainingDrawings[0]?.id || null;
    }
    this.renderElements();
    this.app.recordHistory();
  }
}
