/**
 * 汎用ユーティリティ（トースト通知、確認ダイアログ、ファイルヘルパーなど）
 */

// トースト通知ユーティリティ
const Toast = {
  get container() {
    return document.getElementById('toast-container');
  },
  show(message, type = 'info', duration = 2500) {
    const cont = this.container;
    if (!cont) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    cont.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.2s ease-out';
      setTimeout(() => toast.remove(), 200);
    }, duration);
  }
};

// 確認ダイアログユーティリティ
const Dialog = {
  get overlay() { return document.getElementById('dialog-overlay'); },
  get titleEl() { return document.getElementById('dialog-title'); },
  get messageEl() { return document.getElementById('dialog-message'); },
  get okBtn() { return document.getElementById('btn-dialog-ok'); },
  get cancelBtn() { return document.getElementById('btn-dialog-cancel'); },

  confirm({ title = '確認', message = '操作を続行しますか？', okText = 'OK', cancelText = 'キャンセル' }) {
    return new Promise((resolve) => {
      if (!this.overlay) return resolve(false);

      this.titleEl.textContent = title;
      this.messageEl.textContent = message;
      this.okBtn.textContent = okText;
      this.cancelBtn.textContent = cancelText;

      const cleanup = () => {
        this.overlay.style.display = 'none';
        this.okBtn.onclick = null;
        this.cancelBtn.onclick = null;
      };

      this.okBtn.onclick = () => {
        cleanup();
        resolve(true);
      };

      this.cancelBtn.onclick = () => {
        cleanup();
        resolve(false);
      };

      this.overlay.style.display = 'flex';
    });
  }
};

// ファイル読み込みヘルパー
const FileHelper = {
  // Blob / File を DataURL に変換
  readAsDataURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(blob);
    });
  },

  // Blob / File を テキストに変換
  readAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (err) => reject(err);
      reader.readAsText(file);
    });
  },

  // 画像 URL から Image オブジェクトを読み込み
  loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = src;
    });
  },

  // Canvas から Blob を取得
  canvasToBlob(canvas, type = 'image/png', quality) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), type, quality);
    });
  }
};

// グローバルスコープへ公開
window.Toast = Toast;
window.Dialog = Dialog;
window.FileHelper = FileHelper;
