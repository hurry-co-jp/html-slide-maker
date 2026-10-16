/**
 * 手書き注釈描画エンジン (DrawingEngine)
 * ペン、蛍光ペン、直線、矢印、四角、円、モザイク、消しゴム、スポイト
 */

class DrawingEngine {
  constructor(app) {
    this.app = app;
    this.isDrawing = false;
    this.startX = 0;
    this.startY = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.tempSnapshot = null;
    this.highlighterPoints = [];
  }

  // 筆圧スケールの算出（ペンタブ時は筆圧反映、マウス・タッチ時は1.0）
  getPressureScale(e) {
    if (e && e.pointerType === 'pen' && typeof e.pressure === 'number' && e.pressure > 0) {
      return 0.5 + e.pressure * 0.8; // 0.5倍 〜 1.3倍の自然な抑揚
    }
    return 1.0;
  }

  // ポインター・マウスダウン処理
  handlePointerDown(e) {
    if (this.app.currentTool === 'select' || this.app.isPanning || e.button === 1) return;
    if (e.preventDefault) e.preventDefault();

    const { x, y } = this.app.getCanvasCoords(e);

    // 右クリックまたはスタイラスのサブボタンで即座にスポイト
    if (e.button === 2) {
      this.app.pickColorAt(x, y);
      return;
    }

    this.startX = x;
    this.startY = y;
    this.lastX = x;
    this.lastY = y;

    if (this.app.currentTool === 'eyedropper') {
      this.app.pickColorAt(x, y);
      this.app.setTool(this.app.previousTool && this.app.previousTool !== 'eyedropper' ? this.app.previousTool : 'pen');
      return;
    }

    const layer = this.app.getActiveDrawingLayer();
    if (!layer) return;
    const ctx = layer.ctx;

    if (this.app.currentTool === 'eraser') {
      this.isDrawing = true;
      this.eraseAnnotationAt(layer, x, y);
      return;
    }

    this.isDrawing = true;
    this.tempSnapshot = ctx.getImageData(0, 0, this.app.canvasWidth, this.app.canvasHeight);

    if (this.app.currentTool === 'pen') {
      const pScale = this.getPressureScale(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.strokeStyle = this.app.penColor;
      ctx.lineWidth = Math.max(1, this.app.penSize * pScale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    } else if (this.app.currentTool === 'highlighter') {
      this.highlighterPoints = [{ x, y }];
      ctx.beginPath();
      ctx.arc(x, y, Math.max(8, this.app.penSize * 2), 0, Math.PI * 2);
      ctx.fillStyle = this.hexToRgba(this.app.penColor, 0.25);
      ctx.fill();
    }
  }

  // 後方互換
  handleMouseDown(e) {
    this.handlePointerDown(e);
  }

  // ポインター・マウス移動処理
  handlePointerMove(e) {
    if (!this.isDrawing) return;
    if (e.preventDefault) e.preventDefault();

    const { x, y } = this.app.getCanvasCoords(e);
    const layer = this.app.getActiveDrawingLayer();
    if (!layer) return;
    const ctx = layer.ctx;

    if (this.app.currentTool === 'eraser') {
      this.eraseAnnotationLine(layer, this.lastX, this.lastY, x, y);
      this.lastX = x;
      this.lastY = y;
      return;
    }

    if (this.app.currentTool === 'pen') {
      const pScale = this.getPressureScale(e);
      ctx.beginPath();
      ctx.moveTo(this.lastX, this.lastY);
      ctx.lineTo(x, y);
      ctx.strokeStyle = this.app.penColor;
      ctx.lineWidth = Math.max(1, this.app.penSize * pScale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      this.lastX = x;
      this.lastY = y;
    } else if (this.app.currentTool === 'highlighter') {
      this.highlighterPoints.push({ x, y });
      if (this.tempSnapshot) ctx.putImageData(this.tempSnapshot, 0, 0);
      if (this.highlighterPoints.length > 1) {
        ctx.beginPath();
        ctx.moveTo(this.highlighterPoints[0].x, this.highlighterPoints[0].y);
        for (let i = 1; i < this.highlighterPoints.length; i++) {
          ctx.lineTo(this.highlighterPoints[i].x, this.highlighterPoints[i].y);
        }
        ctx.strokeStyle = this.hexToRgba(this.app.penColor, 0.25);
        ctx.lineWidth = Math.max(16, this.app.penSize * 4);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      this.lastX = x;
      this.lastY = y;
    } else if (this.tempSnapshot && (this.app.currentTool === 'line' || this.app.currentTool === 'arrow' || this.app.currentTool === 'rect' || this.app.currentTool === 'rect-fill' || this.app.currentTool === 'rect-erase' || this.app.currentTool === 'circle' || this.app.currentTool === 'circle-fill' || this.app.currentTool === 'circle-erase' || this.app.currentTool === 'mosaic')) {
      const snapped = this.getSnapCoords(this.startX, this.startY, x, y, this.app.currentTool, e.shiftKey);
      const drawX = snapped.x;
      const drawY = snapped.y;

      ctx.putImageData(this.tempSnapshot, 0, 0);

      if (this.app.currentTool === 'line') {
        ctx.beginPath();
        ctx.moveTo(this.startX, this.startY);
        ctx.lineTo(drawX, drawY);
        ctx.strokeStyle = this.app.penColor;
        ctx.lineWidth = this.app.penSize;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else if (this.app.currentTool === 'arrow') {
        this.drawArrow(ctx, this.startX, this.startY, drawX, drawY, this.app.penColor, this.app.penSize);
      } else if (this.app.currentTool === 'rect' || this.app.currentTool === 'rect-fill') {
        const x = Math.min(this.startX, drawX);
        const y = Math.min(this.startY, drawY);
        const w = Math.abs(drawX - this.startX);
        const h = Math.abs(drawY - this.startY);
        const r = Math.min(12, w / 2, h / 2);
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(x, y, w, h, r);
        } else {
          ctx.rect(x, y, w, h);
        }
        if (this.app.currentTool === 'rect-fill') {
          ctx.fillStyle = this.app.penColor;
          ctx.fill();
        } else {
          ctx.strokeStyle = this.app.penColor;
          ctx.lineWidth = this.app.penSize;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
      } else if (this.app.currentTool === 'rect-erase') {
        const w = drawX - this.startX;
        const h = drawY - this.startY;
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(this.startX, this.startY, w, h);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
        ctx.fillRect(this.startX, this.startY, w, h);
        ctx.restore();
      } else if (this.app.currentTool === 'circle') {
        const rx = Math.abs(drawX - this.startX) / 2;
        const ry = Math.abs(drawY - this.startY) / 2;
        const cx = Math.min(this.startX, drawX) + rx;
        const cy = Math.min(this.startY, drawY) + ry;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = this.app.penColor;
        ctx.lineWidth = this.app.penSize;
        ctx.stroke();
      } else if (this.app.currentTool === 'circle-fill') {
        const rx = Math.abs(drawX - this.startX) / 2;
        const ry = Math.abs(drawY - this.startY) / 2;
        const cx = Math.min(this.startX, drawX) + rx;
        const cy = Math.min(this.startY, drawY) + ry;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = this.app.penColor;
        ctx.fill();
      } else if (this.app.currentTool === 'circle-erase') {
        const rx = Math.abs(drawX - this.startX) / 2;
        const ry = Math.abs(drawY - this.startY) / 2;
        const cx = Math.min(this.startX, drawX) + rx;
        const cy = Math.min(this.startY, drawY) + ry;
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
        ctx.fill();
        ctx.restore();
      } else if (this.app.currentTool === 'mosaic') {
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.startX, this.startY, drawX - this.startX, drawY - this.startY);
        ctx.setLineDash([]);
      }
      this.lastX = drawX;
      this.lastY = drawY;
    }
  }

  // ポインター・マウスアップ処理
  handlePointerUp(e) {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    const layer = this.app.getActiveDrawingLayer();
    if (!layer) return;
    const ctx = layer.ctx;

    if (this.app.currentTool === 'eraser') {
      this.app.saveLayerHistory(layer);
      return;
    }

    if (this.app.currentTool === 'highlighter') {
      this.highlighterPoints = [];
      this.tempSnapshot = null;
      this.app.saveLayerHistory(layer);
      return;
    }

    if (this.app.currentTool === 'mosaic') {
      if (this.tempSnapshot) ctx.putImageData(this.tempSnapshot, 0, 0);
      const minX = Math.round(Math.min(this.startX, this.lastX));
      const minY = Math.round(Math.min(this.startY, this.lastY));
      const width = Math.round(Math.abs(this.startX - this.lastX));
      const height = Math.round(Math.abs(this.startY - this.lastY));

      if (width > 5 && height > 5) {
        this.applyMosaic(ctx, minX, minY, width, height, 14);
        this.app.saveLayerHistory(layer);
      }
      this.tempSnapshot = null;
      return;
    }

    if (this.app.currentTool === 'line' || this.app.currentTool === 'arrow') {
      if (this.tempSnapshot) {
        ctx.putImageData(this.tempSnapshot, 0, 0);
        this.tempSnapshot = null;
      }
      const dx = this.lastX - this.startX;
      const dy = this.lastY - this.startY;
      const dist = Math.hypot(dx, dy);

      if (dist >= 10) {
        // ドラッグ描画
        this.app.addLineShapeElement(
          this.startX, this.startY, this.lastX, this.lastY,
          this.app.penColor || '#1e293b',
          this.app.penSize || 2,
          this.app.currentTool === 'arrow'
        );
      } else {
        // クリック配置（長さ200pxの標準直線/矢印）
        this.app.addLineShapeElement(
          this.startX, this.startY, this.startX + 200, this.startY,
          this.app.penColor || '#1e293b',
          this.app.penSize || 2,
          this.app.currentTool === 'arrow'
        );
      }
      this.app.setTool('select');
      return;
    }

    if (this.app.currentTool === 'circle' || this.app.currentTool === 'circle-fill') {
      if (this.tempSnapshot) {
        ctx.putImageData(this.tempSnapshot, 0, 0);
        this.tempSnapshot = null;
      }
      const dx = Math.abs(this.lastX - this.startX);
      const dy = Math.abs(this.lastY - this.startY);
      const isFill = this.app.currentTool === 'circle-fill';

      if (dx >= 10 || dy >= 10) {
        // ドラッグ描画
        const x = Math.min(this.startX, this.lastX);
        const y = Math.min(this.startY, this.lastY);
        const w = Math.max(20, dx);
        const h = Math.max(20, dy);
        this.app.addCircleShapeElement(
          x, y, w, h,
          isFill ? 'transparent' : (this.app.penColor || '#1e293b'),
          isFill ? (this.app.penColor || '#1e293b') : 'transparent',
          isFill ? 0 : (this.app.penSize || 2)
        );
      } else {
        // クリック配置（直径180pxの標準円を中心配置）
        const size = 180;
        const x = Math.round(this.startX - size / 2);
        const y = Math.round(this.startY - size / 2);
        this.app.addCircleShapeElement(
          x, y, size, size,
          isFill ? 'transparent' : (this.app.penColor || '#1e293b'),
          isFill ? (this.app.penColor || '#1e293b') : 'transparent',
          isFill ? 0 : (this.app.penSize || 2)
        );
      }
      this.app.setTool('select');
      return;
    }

    if (this.app.currentTool === 'rect' || this.app.currentTool === 'rect-fill') {
      if (this.tempSnapshot) {
        ctx.putImageData(this.tempSnapshot, 0, 0);
        this.tempSnapshot = null;
      }
      const dx = Math.abs(this.lastX - this.startX);
      const dy = Math.abs(this.lastY - this.startY);
      const isFill = this.app.currentTool === 'rect-fill';

      if (dx >= 10 || dy >= 10) {
        // ドラッグ描画
        const x = Math.min(this.startX, this.lastX);
        const y = Math.min(this.startY, this.lastY);
        const w = Math.max(20, dx);
        const h = Math.max(20, dy);
        this.app.addRectShapeElement(
          x, y, w, h,
          isFill ? 'transparent' : (this.app.penColor || '#1e293b'),
          isFill ? (this.app.penColor || '#1e293b') : 'transparent',
          isFill ? 0 : (this.app.penSize || 2),
          12
        );
      } else {
        // クリック配置（幅240px、高さ160pxの標準四角形を中心配置）
        const w = 240;
        const h = 160;
        const x = Math.round(this.startX - w / 2);
        const y = Math.round(this.startY - h / 2);
        this.app.addRectShapeElement(
          x, y, w, h,
          isFill ? 'transparent' : (this.app.penColor || '#1e293b'),
          isFill ? (this.app.penColor || '#1e293b') : 'transparent',
          isFill ? 0 : (this.app.penSize || 2),
          12
        );
      }
      this.app.setTool('select');
      return;
    }

    if (this.app.currentTool === 'rect-erase' || this.app.currentTool === 'circle-erase') {
      if (this.tempSnapshot) ctx.putImageData(this.tempSnapshot, 0, 0);
      if (this.app.currentTool === 'rect-erase') {
        const x = Math.min(this.startX, this.lastX);
        const y = Math.min(this.startY, this.lastY);
        const w = Math.abs(this.lastX - this.startX);
        const h = Math.abs(this.lastY - this.startY);
        if (w > 2 && h > 2) {
          ctx.clearRect(x, y, w, h);
        }
      } else if (this.app.currentTool === 'circle-erase') {
        const rx = Math.abs(this.lastX - this.startX) / 2;
        const ry = Math.abs(this.lastY - this.startY) / 2;
        const cx = Math.min(this.startX, this.lastX) + rx;
        const cy = Math.min(this.startY, this.lastY) + ry;
        if (rx > 1 && ry > 1) {
          ctx.save();
          ctx.globalCompositeOperation = 'destination-out';
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#000000';
          ctx.fill();
          ctx.restore();
        }
      }
      this.tempSnapshot = null;
      this.app.saveLayerHistory(layer);
      return;
    }

    this.tempSnapshot = null;
    this.app.saveLayerHistory(layer);
  }

  // 後方互換およびポインターキャンセル処理
  handleMouseUp(e) {
    this.handlePointerUp(e);
  }

  handlePointerCancel(e) {
    this.handlePointerUp(e);
  }

  // 消しゴム処理
  eraseAnnotationAt(layer, x, y) {
    if (!layer || !layer.ctx) return;
    const radius = Math.max(14, this.app.penSize * 4);
    layer.ctx.save();
    layer.ctx.globalCompositeOperation = 'destination-out';
    layer.ctx.beginPath();
    layer.ctx.arc(x, y, radius, 0, Math.PI * 2);
    layer.ctx.fill();
    layer.ctx.restore();
  }

  eraseAnnotationLine(layer, fromX, fromY, toX, toY) {
    const dist = Math.hypot(toX - fromX, toY - fromY);
    const radius = Math.max(14, this.app.penSize * 4);
    const step = Math.max(2, radius / 2);
    const steps = Math.ceil(dist / step);
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      this.eraseAnnotationAt(layer, fromX + (toX - fromX) * t, fromY + (toY - fromY) * t);
    }
  }

  // 矢印描画ヘルパー
  drawArrow(ctx, fromX, fromY, toX, toY, color, size) {
    const headlen = Math.max(16, size * 3.8);
    const angle = Math.atan2(toY - fromY, toX - fromX);

    const lineEndX = toX - (headlen * 0.7) * Math.cos(angle);
    const lineEndY = toY - (headlen * 0.7) * Math.sin(angle);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(lineEndX, lineEndY);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(
      toX - headlen * Math.cos(angle - Math.PI / 6),
      toY - headlen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      toX - headlen * Math.cos(angle + Math.PI / 6),
      toY - headlen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.restore();
  }

  // モザイク処理
  applyMosaic(ctx, startX, startY, width, height, blockSize = 14) {
    const maxX = Math.min(ctx.canvas.width, startX + width);
    const maxY = Math.min(ctx.canvas.height, startY + height);
    const actualW = maxX - startX;
    const actualH = maxY - startY;
    if (actualW <= 0 || actualH <= 0) return;

    const exportCv = this.app.buildFlattenedCanvas();
    const expCtx = exportCv.getContext('2d');
    const imgData = expCtx.getImageData(startX, startY, actualW, actualH);
    const data = imgData.data;

    for (let by = 0; by < actualH; by += blockSize) {
      for (let bx = 0; bx < actualW; bx += blockSize) {
        let r = 0, g = 0, b = 0, count = 0;
        const bw = Math.min(blockSize, actualW - bx);
        const bh = Math.min(blockSize, actualH - by);

        for (let dy = 0; dy < bh; dy++) {
          for (let dx = 0; dx < bw; dx++) {
            const idx = ((by + dy) * actualW + (bx + dx)) * 4;
            r += data[idx];
            g += data[idx + 1];
            b += data[idx + 2];
            count++;
          }
        }

        const avgR = Math.round(r / count);
        const avgG = Math.round(g / count);
        const avgB = Math.round(b / count);

        for (let dy = 0; dy < bh; dy++) {
          for (let dx = 0; dx < bw; dx++) {
            const idx = ((by + dy) * actualW + (bx + dx)) * 4;
            data[idx] = avgR;
            data[idx + 1] = avgG;
            data[idx + 2] = avgB;
          }
        }
      }
    }
    ctx.putImageData(imgData, startX, startY);
  }

  // Shiftキーによるスナップ座標計算
  getSnapCoords(fromX, fromY, toX, toY, tool, isShift) {
    if (!isShift) return { x: toX, y: toY };
    const dx = toX - fromX;
    const dy = toY - fromY;

    if (tool === 'line' || tool === 'arrow') {
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const snapAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      return {
        x: fromX + dist * Math.cos(snapAngle),
        y: fromY + dist * Math.sin(snapAngle)
      };
    } else if (tool === 'rect' || tool === 'rect-fill' || tool === 'rect-erase' || tool === 'circle' || tool === 'circle-fill' || tool === 'circle-erase' || tool === 'mosaic') {
      const size = Math.max(Math.abs(dx), Math.abs(dy));
      return {
        x: fromX + (dx >= 0 ? size : -size),
        y: fromY + (dy >= 0 ? size : -size)
      };
    }
    return { x: toX, y: toY };
  }

  hexToRgba(hex, alpha) {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const num = parseInt(c, 16);
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }
}

window.DrawingEngine = DrawingEngine;
