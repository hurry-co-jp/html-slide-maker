/**
 * ProjectIOManager
 * プロジェクトZIP保存・復元、PNGエクスポート、統合Canvas生成、AI仕様書Markdown生成を管理するクラス
 */
class ProjectIOManager {
  constructor(app) {
    this.app = app;
  }

  // 読み込みモーダル内イベントの初期化
  initLoadModalEvents() {
    const modalOpen = document.getElementById('modal-open-project');
    const btnCloseOpen = document.getElementById('btn-close-open-modal');
    const btnCancelOpen = document.getElementById('btn-cancel-open-modal');
    const modalFileDrop = document.getElementById('modal-file-drop');
    const inputModalZipFile = document.getElementById('input-modal-json-file');

    const closeOpenModal = () => { if (modalOpen) modalOpen.style.display = 'none'; };
    if (btnCloseOpen) btnCloseOpen.addEventListener('click', closeOpenModal);
    if (btnCancelOpen) btnCancelOpen.addEventListener('click', closeOpenModal);

    if (modalFileDrop) {
      modalFileDrop.addEventListener('click', () => {
        if (inputModalZipFile) inputModalZipFile.click();
      });
      modalFileDrop.addEventListener('dragover', (e) => {
        e.preventDefault();
        modalFileDrop.classList.add('drag-over');
      });
      modalFileDrop.addEventListener('dragleave', () => {
        modalFileDrop.classList.remove('drag-over');
      });
      modalFileDrop.addEventListener('drop', (e) => {
        e.preventDefault();
        modalFileDrop.classList.remove('drag-over');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          this.loadProjectZipFile(e.dataTransfer.files[0]);
        }
      });
    }

    if (inputModalZipFile) {
      inputModalZipFile.accept = '.zip';
      inputModalZipFile.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.loadProjectZipFile(e.target.files[0]);
          inputModalZipFile.value = '';
        }
      });
    }
  }

  // 読み込みモーダルを開く
  openLoadModal() {
    const modal = document.getElementById('modal-open-project');
    if (modal) modal.style.display = 'flex';
  }

  // 全レイヤー統合Canvasの生成
  buildFlattenedCanvas() {
    const cv = document.createElement('canvas');
    cv.width = this.app.canvasWidth;
    cv.height = this.app.canvasHeight;
    const c = cv.getContext('2d');

    // 背景白
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, this.app.canvasWidth, this.app.canvasHeight);

    // zIndex 昇順で合成
    const sorted = [...this.app.elements].sort((a, b) => a.zIndex - b.zIndex);
    sorted.forEach(elem => {
      c.save();
      const alpha = typeof elem.opacity === 'number' ? Math.max(0, Math.min(1, elem.opacity)) : 1.0;
      c.globalAlpha = alpha;

      if (elem.type === 'drawing') {
        c.drawImage(elem.canvas, 0, 0);
      } else if (elem.type === 'image') {
        const imgEl = this.app.layerObjects.querySelector(`[data-element-id="${elem.id}"] img`);
        if (imgEl && imgEl.complete) {
          const cx = elem.x + elem.width / 2;
          const cy = elem.y + elem.height / 2;
          c.translate(cx, cy);
          if (elem.rotation) c.rotate((elem.rotation * Math.PI) / 180);
          const sx = elem.flipH ? -1 : 1;
          const sy = elem.flipV ? -1 : 1;
          if (sx !== 1 || sy !== 1) c.scale(sx, sy);
          c.drawImage(imgEl, -elem.width / 2, -elem.height / 2, elem.width, elem.height);
        }
      } else if (elem.type === 'text') {
        const cx = elem.x + elem.width / 2;
        const cy = elem.y + elem.height / 2;
        c.translate(cx, cy);
        if (elem.rotation) c.rotate((elem.rotation * Math.PI) / 180);
        const sx = elem.flipH ? -1 : 1;
        const sy = elem.flipV ? -1 : 1;
        if (sx !== 1 || sy !== 1) c.scale(sx, sy);

        const w = elem.width;
        const h = elem.height;
        const r = Math.min(elem.borderRadius !== undefined ? elem.borderRadius : 8, w / 2, h / 2);

        // 背景塗りつぶし
        if (elem.backgroundColor && elem.backgroundColor !== 'transparent') {
          c.beginPath();
          if (typeof c.roundRect === 'function') {
            c.roundRect(-w / 2, -h / 2, w, h, r);
          } else {
            const x0 = -w / 2, y0 = -h / 2;
            c.moveTo(x0 + r, y0);
            c.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
            c.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
            c.arcTo(x0, y0 + h, x0, y0, r);
            c.arcTo(x0, y0, x0 + w, y0, r);
            c.closePath();
          }
          c.fillStyle = elem.backgroundColor;
          c.fill();
        }

        // 枠線の描画
        if (elem.borderWidth && elem.borderWidth > 0 && elem.borderColor && elem.borderColor !== 'transparent') {
          c.beginPath();
          if (typeof c.roundRect === 'function') {
            c.roundRect(-w / 2, -h / 2, w, h, r);
          } else {
            const x0 = -w / 2, y0 = -h / 2;
            c.moveTo(x0 + r, y0);
            c.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
            c.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
            c.arcTo(x0, y0 + h, x0, y0, r);
            c.arcTo(x0, y0, x0 + w, y0, r);
            c.closePath();
          }
          c.lineWidth = elem.borderWidth;
          c.strokeStyle = elem.borderColor;
          c.stroke();
        }

        c.font = `${elem.fontWeight} ${elem.fontSize}px sans-serif`;
        c.fillStyle = elem.color;
        c.textBaseline = 'top';

        const lines = (elem.text || '').split('\n');
        const lineHeight = elem.fontSize * 1.25;
        const hasFrame = (elem.borderWidth && elem.borderWidth > 0) || (elem.backgroundColor && elem.backgroundColor !== 'transparent');
        const padLeft = hasFrame ? 12 : 0;
        const padTop = hasFrame ? 6 : 0;

        lines.forEach((line, idx) => {
          let drawX = -w / 2 + padLeft;
          if (elem.textAlign === 'center') {
            c.textAlign = 'center';
            drawX = 0;
          } else if (elem.textAlign === 'right') {
            c.textAlign = 'right';
            drawX = w / 2 - padLeft;
          } else {
            c.textAlign = 'left';
          }
          c.fillText(line, drawX, -h / 2 + padTop + idx * lineHeight);
        });
      } else if (elem.type === 'shape') {
        const cx = elem.x + elem.width / 2;
        const cy = elem.y + elem.height / 2;
        c.translate(cx, cy);
        if (elem.rotation) c.rotate((elem.rotation * Math.PI) / 180);
        const sx = elem.flipH ? -1 : 1;
        const sy = elem.flipV ? -1 : 1;
        if (sx !== 1 || sy !== 1) c.scale(sx, sy);

        const w = elem.width;
        const h = elem.height;

        if (elem.shapeType === 'circle') {
          const rx = w / 2;
          const ry = h / 2;
          c.beginPath();
          c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          if (elem.fillColor && elem.fillColor !== 'transparent') {
            c.fillStyle = elem.fillColor;
            c.fill();
          }
          if (elem.strokeWidth && elem.strokeColor && elem.strokeColor !== 'transparent') {
            c.lineWidth = elem.strokeWidth;
            c.strokeStyle = elem.strokeColor;
            c.stroke();
          }
        } else if (elem.shapeType === 'line') {
          c.beginPath();
          c.moveTo(-w / 2, 0);
          c.lineTo(w / 2, 0);
          c.lineWidth = elem.strokeWidth || 2;
          c.strokeStyle = elem.strokeColor || '#1e293b';
          c.lineCap = 'round';
          c.stroke();
        } else if (elem.shapeType === 'arrow') {
          const arrowSize = Math.max(10, (elem.strokeWidth || 2) * 3.5);
          const endX = w / 2;
          const lineEndX = Math.max(-w / 2, endX - arrowSize * 0.7);
          c.beginPath();
          c.moveTo(-w / 2, 0);
          c.lineTo(lineEndX, 0);
          c.lineWidth = elem.strokeWidth || 2;
          c.strokeStyle = elem.strokeColor || '#1e293b';
          c.lineCap = 'round';
          c.stroke();

          // 矢尻
          c.beginPath();
          c.moveTo(endX, 0);
          c.lineTo(endX - arrowSize, -arrowSize * 0.55);
          c.lineTo(endX - arrowSize * 0.75, 0);
          c.lineTo(endX - arrowSize, arrowSize * 0.55);
          c.closePath();
          c.fillStyle = elem.strokeColor || '#1e293b';
          c.fill();
        } else {
          // rect
          const r = Math.min(elem.borderRadius !== undefined ? elem.borderRadius : 12, w / 2, h / 2);
          c.beginPath();
          if (typeof c.roundRect === 'function') {
            c.roundRect(-w / 2, -h / 2, w, h, r);
          } else {
            const x0 = -w / 2, y0 = -h / 2;
            c.moveTo(x0 + r, y0);
            c.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
            c.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
            c.arcTo(x0, y0 + h, x0, y0, r);
            c.arcTo(x0, y0, x0 + w, y0, r);
            c.closePath();
          }

          if (elem.fillColor && elem.fillColor !== 'transparent') {
            c.fillStyle = elem.fillColor;
            c.fill();
          }
          if (elem.strokeWidth && elem.strokeColor && elem.strokeColor !== 'transparent') {
            c.lineWidth = elem.strokeWidth;
            c.strokeStyle = elem.strokeColor;
            c.stroke();
          }
        }
      }
      c.restore();
    });

    return cv;
  }

  // クリップボードへコピー
  async copyPngToClipboard() {
    try {
      const cv = this.buildFlattenedCanvas();
      const blob = await FileHelper.canvasToBlob(cv, 'image/png');
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      Toast.show('スライド画像をクリップボードにコピーしました', 'success');
    } catch (err) {
      Toast.show(`コピーに失敗しました: ${err.message}`, 'error');
    }
  }

  // PNG画像保存
  async exportPng() {
    const cv = this.buildFlattenedCanvas();
    const blob = await FileHelper.canvasToBlob(cv, 'image/png');
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
    const filename = `slide_${this.app.canvasWidth}x${this.app.canvasHeight}_${timestamp}.png`;

    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    Toast.show('PNG画像を保存しました', 'success');
  }

  // プロジェクトを ZIP アーカイブとして保存（ワンクリック出力）
  async saveProjectZip() {
    try {
      Toast.show('ZIPアーカイブを生成中...', 'info', 1500);
      this.app.syncAllDrawingsToBuffer();

      const zip = new ZipArchive();
      const serializedElements = [];

      // 1. 各要素をシリアライズ＆画像を ZIP に格納
      for (const el of this.app.elements) {
        if (el.type === 'drawing') {
          const blob = await FileHelper.canvasToBlob(el.bufferCanvas, 'image/png');
          const relPath = `assets/${el.id}.png`;
          await zip.file(relPath, blob);

          serializedElements.push({
            id: el.id,
            type: 'drawing',
            name: el.name,
            zIndex: el.zIndex,
            opacity: el.opacity,
            src: relPath
          });
        } else if (el.type === 'image') {
          let relPath = el.src;
          // 画像実体をZIPに同梱
          try {
            let imgBlob = null;
            if (el.src.startsWith('data:')) {
              const res = await fetch(el.src);
              imgBlob = await res.blob();
            } else if (el.src.startsWith('blob:')) {
              const res = await fetch(el.src);
              imgBlob = await res.blob();
            } else {
              // 相対パスの静的ファイルも fetch で取得してZIPに含める
              const res = await fetch(el.src);
              if (res.ok) imgBlob = await res.blob();
            }

            if (imgBlob) {
              const ext = imgBlob.type === 'image/svg+xml' ? 'svg' : 'png';
              relPath = `assets/${el.id}.${ext}`;
              await zip.file(relPath, imgBlob);
            }
          } catch (e) {
            console.warn(`画像 ${el.src} のZIP格納をスキップ:`, e);
          }

          serializedElements.push({
            id: el.id,
            type: 'image',
            name: el.name || 'イラスト素材',
            src: relPath,
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            aspectRatio: el.aspectRatio,
            rotation: el.rotation || 0,
            flipH: !!el.flipH,
            flipV: !!el.flipV,
            opacity: el.opacity,
            zIndex: el.zIndex
          });
        } else {
          // テキスト要素・図形要素
          serializedElements.push(el);
        }
      }

      // 2. 素材倉庫の追加素材も ZIP に格納
      const serializedCustomStock = [];
      for (const stock of this.app.stockManager.customItems) {
        let relPath = stock.src;
        try {
          let blob = stock.blob;
          if (!blob && stock.src) {
            const res = await fetch(stock.src);
            if (res.ok) blob = await res.blob();
          }
          if (blob) {
            const ext = blob.type === 'image/svg+xml' ? 'svg' : 'png';
            relPath = `assets/stock_${stock.id}.${ext}`;
            await zip.file(relPath, blob);
          }
        } catch (e) {
          console.warn(`追加素材 ${stock.name} の格納をスキップ:`, e);
        }
        serializedCustomStock.push({
          id: stock.id,
          name: stock.name,
          src: relPath
        });
      }

      // 3. project.json を生成
      const projectData = {
        version: '2.0',
        format: 'slide-builder-zip',
        canvas: {
          width: this.app.canvasWidth,
          height: this.app.canvasHeight,
          backgroundColor: '#ffffff'
        },
        elements: serializedElements,
        customStockItems: serializedCustomStock
      };

      await zip.file('project.json', JSON.stringify(projectData, null, 2));

      // 3.5. 全体プレビュー画像（preview.png）を同梱
      const previewCanvas = this.buildFlattenedCanvas();
      const previewBlob = await FileHelper.canvasToBlob(previewCanvas, 'image/png');
      await zip.file('preview.png', previewBlob);

      // 3.6. AI用超軽量Markdown（ai_spec.md）を同梱
      const aiSpecMd = this.generateAiSpecMarkdown(serializedElements);
      await zip.file('ai_spec.md', aiSpecMd);

      // 4. ZIP Blob 生成＆ダウンロード
      const zipBlob = await zip.generateBlob({ compress: true });
      const timestamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
      const filename = `slide_project_${timestamp}.zip`;

      const a = document.createElement('a');
      a.href = URL.createObjectURL(zipBlob);
      a.download = filename;
      a.click();

      Toast.show('プロジェクトZIPファイルを保存しました', 'success');
    } catch (err) {
      console.error(err);
      Toast.show(`保存エラー: ${err.message}`, 'error');
    }
  }

  // AI向け超軽量Markdown要約の生成
  generateAiSpecMarkdown(elements) {
    const lines = [];
    lines.push(`# スライド構図仕様 (${this.app.canvasWidth}x${this.app.canvasHeight})`);
    lines.push('');

    // X座標順（左から右への視線の流れ）にソート
    const sorted = [...elements].sort((a, b) => (a.x || 0) - (b.x || 0));

    for (const el of sorted) {
      if (el.type === 'drawing') {
        lines.push(`- 手書き注釈: ${el.src}`);
        continue;
      }

      const xPos = el.x < this.app.canvasWidth * 0.35 ? '左' : (el.x > this.app.canvasWidth * 0.65 ? '右' : '中央');
      const yPos = el.y < this.app.canvasHeight * 0.35 ? '上' : (el.y > this.app.canvasHeight * 0.65 ? '下' : '中');

      let item = `- [${xPos}${yPos}] ${el.name || el.type}`;
      if (el.text) {
        item += `: 「${el.text.replace(/\n/g, ' ')}」`;
      }
      if (el.src) {
        item += ` (${el.src})`;
      }
      lines.push(item);
    }

    return lines.join('\n');
  }

  // プロジェクト ZIP ファイルの読み込み・復元
  async loadProjectZipFile(file) {
    try {
      Toast.show('ZIPファイルを解凍・読み込み中...', 'info', 2000);
      const zip = await ZipArchive.loadBlob(file);

      const projectJsonText = zip.getText('project.json');
      if (!projectJsonText) {
        throw new Error('ZIP内に project.json が見つかりません');
      }

      const project = JSON.parse(projectJsonText);
      if (!project.canvas || !Array.isArray(project.elements)) {
        throw new Error('無効なスライドプロジェクトデータです');
      }

      // ZIP内アセットの ObjectURL マップを作成
      const assetUrlMap = new Map();
      for (const filePath of zip.getFileList()) {
        if (filePath.startsWith('assets/')) {
          let mime = 'image/png';
          if (filePath.endsWith('.svg')) mime = 'image/svg+xml';
          else if (filePath.endsWith('.jpg') || filePath.endsWith('.jpeg')) mime = 'image/jpeg';
          else if (filePath.endsWith('.webp')) mime = 'image/webp';

          const blob = zip.getBlob(filePath, mime);
          const url = URL.createObjectURL(blob);
          assetUrlMap.set(filePath, url);
        }
      }

      // キャンバスサイズ設定
      this.app.setCanvasDimensions(project.canvas.width, project.canvas.height);

      // 既存要素の破棄
      this.app.layerObjects.innerHTML = '';
      this.app.elements = [];
      this.app.selectedElementId = null;
      if (this.app.selectedElementIds) this.app.selectedElementIds.clear();
      this.app.activeDrawingLayerId = null;

      // 手書きレイヤーと配置要素の復元
      for (const el of project.elements) {
        if (el.type === 'drawing') {
          const imgSrc = assetUrlMap.get(el.src) || el.src || el.dataUrl;
          let img = null;
          if (imgSrc) {
            try {
              img = await FileHelper.loadImage(imgSrc);
            } catch (e) {
              console.warn(`手書きレイヤー ${el.name} の画像ロード失敗:`, e);
            }
          }
          const layer = this.app.addDrawingLayer(el.name, img);
          layer.id = el.id;
          layer.zIndex = el.zIndex;
          layer.opacity = typeof el.opacity === 'number' ? el.opacity : 1.0;
          layer.canvas.dataset.elementId = el.id;
          layer.canvas.style.zIndex = layer.zIndex;
          layer.canvas.style.opacity = layer.opacity;
        } else if (el.type === 'image') {
          const resolvedSrc = assetUrlMap.get(el.src) || el.src;
          this.app.elements.push({
            id: el.id,
            type: 'image',
            name: el.name || 'イラスト素材',
            src: resolvedSrc,
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            aspectRatio: el.aspectRatio || (el.width / el.height),
            rotation: el.rotation || 0,
            flipH: !!el.flipH,
            flipV: !!el.flipV,
            opacity: typeof el.opacity === 'number' ? el.opacity : 1.0,
            zIndex: el.zIndex
          });
        } else if (el.type === 'text') {
          this.app.elements.push({
            id: el.id,
            type: 'text',
            name: el.name || 'テキスト',
            text: el.text,
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            fontSize: el.fontSize,
            color: el.color,
            fontWeight: el.fontWeight || 'normal',
            textAlign: el.textAlign || 'center',
            borderWidth: el.borderWidth,
            borderColor: el.borderColor,
            backgroundColor: el.backgroundColor,
            borderRadius: el.borderRadius,
            rotation: el.rotation || 0,
            flipH: !!el.flipH,
            flipV: !!el.flipV,
            opacity: typeof el.opacity === 'number' ? el.opacity : 1.0,
            zIndex: el.zIndex
          });
        } else if (el.type === 'shape') {
          this.app.elements.push({
            ...el,
            opacity: typeof el.opacity === 'number' ? el.opacity : 1.0
          });
        }
      }

      // 素材倉庫の追加素材の復元
      this.app.stockManager.clearCustomItems();
      const customItems = project.customStockItems || [];
      for (const stock of customItems) {
        const resolvedSrc = assetUrlMap.get(stock.src) || stock.src;
        this.app.stockManager.addCustomItem(resolvedSrc, stock.name, stock.id);
      }

      // 最大 zIndex の更新
      const maxZ = this.app.elements.reduce((max, el) => Math.max(max, el.zIndex || 0), 0);
      this.app.elementZCounter = Math.max(this.app.elementZCounter, maxZ + 1);

      this.app.renderElements();
      this.app.layerManager.render();

      const modal = document.getElementById('modal-open-project');
      if (modal) modal.style.display = 'none';

      Toast.show('プロジェクトZIPを復元しました', 'success');
    } catch (err) {
      console.error(err);
      Toast.show(`読み込みエラー: ${err.message}`, 'error');
    }
  }
}
