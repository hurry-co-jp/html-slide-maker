/**
 * 素材倉庫マネージャー (StockManager)
 * - 標準アイコン（Lucide Icons / Tabler Icons SVG ベクターセット切り替え）
 * - 追加素材（ユーザーが D&D やクリップボードから追加した画像）
 * の 2 セクションで分類管理
 */

class StockManager {
  constructor(app) {
    this.app = app;
    this.currentLib = 'lucide'; // 'lucide' | 'tabler'
    this.lucideItems = [];
    this.tablerItems = [];
    this.presetItems = []; // 現在選択中のライブラリのアイコン一覧
    this.customItems = []; // 追加素材 [{ id, name, src, blob, ext }]

    // DOM要素
    this.countEl = document.getElementById('stock-count');
    this.customCountEl = document.getElementById('stock-custom-count');
    this.presetCountEl = document.getElementById('stock-preset-count');

    this.dropArea = document.getElementById('stock-drop-area');
    this.inputFile = document.getElementById('input-stock-file');
    this.customGrid = document.getElementById('stock-grid-custom');
    this.presetGrid = document.getElementById('stock-grid-presets');

    this.btnLibLucide = document.getElementById('btn-lib-lucide');
    this.btnLibTabler = document.getElementById('btn-lib-tabler');

    this.initEvents();
  }

  initEvents() {
    // ライブラリ切り替え（Lucide / Tabler）
    if (this.btnLibLucide) {
      this.btnLibLucide.addEventListener('click', () => this.switchLibrary('lucide'));
    }
    if (this.btnLibTabler) {
      this.btnLibTabler.addEventListener('click', () => this.switchLibrary('tabler'));
    }

    // ドロップゾーンクリック
    if (this.dropArea) {
      this.dropArea.addEventListener('click', () => {
        if (this.inputFile) this.inputFile.click();
      });

      this.dropArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        this.dropArea.classList.add('drag-over');
      });

      this.dropArea.addEventListener('dragleave', () => {
        this.dropArea.classList.remove('drag-over');
      });

      this.dropArea.addEventListener('drop', (e) => {
        e.preventDefault();
        this.dropArea.classList.remove('drag-over');
        if (e.dataTransfer && e.dataTransfer.files) {
          this.handleImageFiles(e.dataTransfer.files);
        }
      });
    }

    // ファイル選択
    if (this.inputFile) {
      this.inputFile.addEventListener('change', (e) => {
        if (e.target.files) {
          this.handleImageFiles(e.target.files);
          this.inputFile.value = '';
        }
      });
    }

    // ウィンドウ全体での Ctrl+V（画像貼り付け）をキャッチ
    window.addEventListener('paste', (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      if (activeTag === 'input' || activeTag === 'textarea') return;

      const items = (e.clipboardData || e.originalEvent.clipboardData)?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            this.addCustomItemFromBlob(blob, `貼り付け画像_${Date.now()}`);
            Toast.show('クリップボードから素材倉庫に追加しました', 'success');
          }
        }
      }
    });
  }

  // ライブラリ切り替え
  switchLibrary(lib) {
    if (this.currentLib === lib) return;
    this.currentLib = lib;

    if (this.btnLibLucide) this.btnLibLucide.classList.toggle('active', lib === 'lucide');
    if (this.btnLibTabler) this.btnLibTabler.classList.toggle('active', lib === 'tabler');

    this.presetItems = lib === 'lucide' ? this.lucideItems : this.tablerItems;
    this.renderPresets();
    this.updateCounts();
  }

  // 標準SVGアイコンのロード（Lucide & Tabler マニフェスト fetch）
  async loadPresets() {
    try {
      const [resLucide, resTabler] = await Promise.all([
        fetch('./assets/icons-manifest.json'),
        fetch('./assets/tabler-icons-manifest.json')
      ]);

      if (resLucide.ok) {
        this.lucideItems = await resLucide.json();
      } else {
        this.lucideItems = this.getFallbackIcons('lucide');
      }

      if (resTabler.ok) {
        this.tablerItems = await resTabler.json();
      } else {
        this.tablerItems = this.getFallbackIcons('tabler');
      }
    } catch (e) {
      this.lucideItems = this.getFallbackIcons('lucide');
      this.tablerItems = this.getFallbackIcons('tabler');
    }

    this.presetItems = this.currentLib === 'lucide' ? this.lucideItems : this.tablerItems;
    this.render();
  }

  // 通信失敗時の基本フォールバックアイコン
  getFallbackIcons(lib) {
    const list = [
      { id: `${lib}-server`, name: "server", label: "サーバー", category: "インフラ" },
      { id: `${lib}-database`, name: "database", label: "データベース", category: "インフラ" },
      { id: `${lib}-cloud`, name: "cloud", label: "クラウド", category: "インフラ" },
      { id: `${lib}-cpu`, name: "cpu", label: "CPU / 演算", category: "インフラ" },
      { id: `${lib}-monitor`, name: lib === 'lucide' ? "monitor" : "device-desktop", label: "PC / モニター", category: "端末" },
      { id: `${lib}-user`, name: "user", label: "ユーザー", category: "ユーザー" },
      { id: `${lib}-shield`, name: "shield", label: "セキュリティ", category: "セキュリティ" }
    ];
    const baseUrl = lib === 'lucide'
      ? 'https://cdn.jsdelivr.net/npm/lucide-static@latest/icons/'
      : 'https://cdn.jsdelivr.net/npm/@tabler/icons@latest/icons/outline/';

    return list.map(item => ({
      ...item,
      src: `${baseUrl}${item.name}.svg`
    }));
  }

  // 複数画像ファイルの処理
  async handleImageFiles(fileList) {
    let count = 0;
    for (const file of Array.from(fileList)) {
      if (file.type.startsWith('image/')) {
        await this.addCustomItemFromBlob(file, file.name);
        count++;
      }
    }
    if (count > 0) {
      Toast.show(`${count} 件の素材を追加しました`, 'success');
    }
  }

  // Blob から追加素材を登録
  async addCustomItemFromBlob(blob, name = '素材') {
    const id = `custom-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    const dataUrl = await FileHelper.readAsDataURL(blob);
    this.customItems.push({
      id,
      name,
      src: dataUrl,
      blob: blob,
      ext: blob.type === 'image/svg+xml' ? 'svg' : (blob.type === 'image/png' ? 'png' : 'jpg')
    });
    this.renderCustom();
    this.updateCounts();
  }

  // 直接 URL / DataURL から追加素材を登録（プロジェクト読み込み時用）
  addCustomItem(src, name = '素材', id = null) {
    const itemId = id || `custom-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    this.customItems.push({
      id: itemId,
      name,
      src
    });
    this.renderCustom();
    this.updateCounts();
  }

  // 全体描画
  render() {
    this.renderCustom();
    this.renderPresets();
    this.updateCounts();
  }

  // 追加素材の描画
  renderCustom() {
    if (!this.customGrid) return;
    this.customGrid.innerHTML = '';

    if (this.customItems.length === 0) {
      this.customGrid.style.display = 'none';
      return;
    }

    this.customGrid.style.display = 'grid';
    this.customItems.forEach(item => {
      const div = document.createElement('div');
      div.className = 'stock-item stock-item-custom';
      div.title = `${item.name}\n（クリックまたはドラッグしてスライドに配置）`;
      div.draggable = true;

      div.addEventListener('dragstart', (e) => {
        if (e.dataTransfer) {
          e.dataTransfer.setData('text/plain', item.src);
          e.dataTransfer.setData('application/x-stock-id', item.id);
          e.dataTransfer.effectAllowed = 'copy';
        }
      });

      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.name;
      img.className = 'stock-item-img';

      const label = document.createElement('span');
      label.className = 'stock-item-name';
      label.textContent = item.name;

      // 削除ボタン
      const delBtn = document.createElement('button');
      delBtn.className = 'stock-item-del';
      delBtn.innerHTML = '&times;';
      delBtn.title = '倉庫から削除';
      delBtn.onclick = (e) => {
        e.stopPropagation();
        this.customItems = this.customItems.filter(s => s.id !== item.id);
        this.renderCustom();
        this.updateCounts();
      };

      div.appendChild(img);
      div.appendChild(label);
      div.appendChild(delBtn);

      // クリックで配置
      div.onclick = () => {
        if (this.app && typeof this.app.addImageElement === 'function') {
          this.app.addImageElement(item.src, 160);
        }
      };

      this.customGrid.appendChild(div);
    });
  }

  // 標準SVGアイコンの描画
  renderPresets() {
    if (!this.presetGrid) return;
    this.presetGrid.innerHTML = '';

    if (this.presetCountEl) {
      this.presetCountEl.textContent = `${this.presetItems.length}件`;
    }

    if (this.presetItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'stock-empty-hint';
      empty.textContent = 'アイコンがありません';
      this.presetGrid.appendChild(empty);
      return;
    }

    this.presetItems.forEach(item => {
      const div = document.createElement('div');
      div.className = 'stock-item stock-item-preset';
      div.title = `[${item.category}] ${item.label} (${item.name})\n（クリックまたはドラッグしてスライドに配置）`;
      div.draggable = true;

      div.addEventListener('dragstart', (e) => {
        if (e.dataTransfer) {
          e.dataTransfer.setData('text/plain', item.src);
          e.dataTransfer.setData('application/x-stock-id', item.id);
          e.dataTransfer.setData('application/x-svg-icon', JSON.stringify(item));
          e.dataTransfer.effectAllowed = 'copy';
        }
      });

      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.label || item.name;
      img.className = 'stock-item-img';
      img.loading = 'lazy';
      img.crossOrigin = 'anonymous';

      const label = document.createElement('span');
      label.className = 'stock-item-name';
      label.textContent = item.label || item.name;

      div.appendChild(img);
      div.appendChild(label);

      // クリックでスライドに配置（色・太さ変更可能なSVG要素として配置）
      div.onclick = () => {
        if (this.app) {
          if (typeof this.app.addSvgIconElement === 'function') {
            this.app.addSvgIconElement(item, 80);
          } else if (typeof this.app.addImageElement === 'function') {
            this.app.addImageElement(item.src, 80);
          }
        }
      };

      this.presetGrid.appendChild(div);
    });
  }

  // 件数表示の更新
  updateCounts() {
    const total = this.customItems.length + this.presetItems.length;
    if (this.countEl) {
      this.countEl.textContent = `${total}件`;
    }
    if (this.customCountEl) {
      this.customCountEl.textContent = `${this.customItems.length}件`;
    }
  }

  // 全追加素材をクリア
  clearCustomItems() {
    this.customItems = [];
    this.renderCustom();
    this.updateCounts();
  }
}

window.StockManager = StockManager;
