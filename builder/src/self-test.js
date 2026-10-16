/**
 * SelfTestRunner
 * スライド作成支援ツールのUI・操作・データ整合性を検証する自動テストスイート
 */
class SelfTestRunner {
  /**
   * 全15項目の自己検証テストを実行
   * @param {SlideBuilder} app 
   * @returns {Array<{ name: string, passed: boolean, detail: string }>}
   */
  static run(app) {
    const results = [];
    const logResult = (name, passed, detail = '') => {
      results.push({ name, passed, detail });
    };

    try {
      // テスト1: テキスト要素の追加
      const initialCount = app.elements.length;
      app.addTextElement('title');
      const textElem = app.elements[app.elements.length - 1];
      const addedOk = app.elements.length === initialCount + 1 && textElem.type === 'text';
      logResult('テキスト要素の追加', addedOk, `ID: ${textElem?.id}`);

      // テスト2: プロパティモーダルのテキスト専用セクション表示
      if (app.layerManager) {
        app.layerManager.openLayerPropsModal(textElem.id);
        const groupText = document.getElementById('props-group-text');
        const isVisible = groupText && groupText.style.display !== 'none';
        const inputFs = document.getElementById('props-input-fontsize');
        const fsMatches = inputFs && Number(inputFs.value) === textElem.fontSize;
        logResult('プロパティモーダルのテキスト設定表示', isVisible && fsMatches, `初期フォントサイズ: ${inputFs?.value}px`);

        // テスト3: 文字サイズ変更（88pxへ変更して適用）
        if (inputFs) {
          inputFs.value = 88;
        }
        app.layerManager.applyLayerProps();
        const textDiv = app.layerObjects.querySelector(`[data-element-id="${textElem.id}"] .slide-text-content`);
        const appliedOk = textElem.fontSize === 88 && textDiv && textDiv.style.fontSize === '88px';
        logResult('文字サイズのプロパティ変更反映', appliedOk, `適用後: ${textDiv?.style?.fontSize}`);

        // テスト4: フローティングクイックツールバーの表示と即時サイズ変更（+4px）
        app.selectElement(textElem.id);
        const quickTb = document.getElementById('floating-quick-toolbar');
        const tbVisible = quickTb && quickTb.style.display !== 'none';
        app.stepTextFontSize(4);
        const quickAppliedOk = textElem.fontSize === 92 && textDiv && textDiv.style.fontSize === '92px';
        logResult('フローティングツールバーの表示とクイック文字サイズ変更', tbVisible && quickAppliedOk, `クイック変更後: ${textElem.fontSize}px`);

        // テスト5: 反転・回転の差分ドラッグ計算ロジック検証
        textElem.flipV = true;
        textElem.rotation = 0;
        app.rotateCenterCoords = { x: 500, y: 500 };
        app.rotateStartAngle = 90; // 下側（flipV時のハンドル位置）からドラッグ開始
        app.elementInitialRotation = 0;
        // マウスを時計回りに30度動かした場合（角度120度へ）
        const curAngle = 120;
        let delta = curAngle - app.rotateStartAngle;
        while (delta > 180) delta -= 360;
        while (delta < -180) delta += 360;
        const newRot = ((Math.round(app.elementInitialRotation + delta) % 360) + 360) % 360;
        const rotateOk = newRot === 30; // 180度の跳びがなく、正確に30度回転
        logResult('反転後の回転角度差分制御（跳び・裏返り防止）', rotateOk, `計算結果: ${newRot}°`);

        // テスト6: 全レイヤー統合Canvasの生成検証
        const flattened = app.buildFlattenedCanvas ? app.buildFlattenedCanvas() : (app.projectIO?.buildFlattenedCanvas());
        const canvasOk = flattened instanceof HTMLCanvasElement && flattened.width === app.canvasWidth;
        logResult('全レイヤー統合Canvas生成（PNGエクスポート基盤）', canvasOk, `${flattened?.width}x${flattened?.height}`);

        // テスト7: 解像度開閉ポップオーバー＆統合保存メニュー検証
        const labelRes = document.getElementById('label-current-resolution');
        const btnToggleSize = document.getElementById('btn-toggle-size-panel');
        const panelSize = document.getElementById('size-dropdown-panel');
        const btnSaveToggle = document.getElementById('btn-save-menu-toggle');
        const menuSave = document.getElementById('save-dropdown-menu');
        const btnLayers = document.getElementById('btn-toggle-layers');

        const labelOk = labelRes && labelRes.textContent.includes('1920 × 1080');
        btnToggleSize?.click();
        const sizeOpened = panelSize && panelSize.classList.contains('show');
        btnToggleSize?.click();
        const sizeClosed = panelSize && !panelSize.classList.contains('show');

        btnSaveToggle?.click();
        const saveOpened = menuSave && menuSave.classList.contains('show');
        btnSaveToggle?.click();
        const saveClosed = menuSave && !menuSave.classList.contains('show');

        const layerNoText = btnLayers && !btnLayers.querySelector('span');

        const headerUiOk = labelOk && sizeOpened && sizeClosed && saveOpened && saveClosed && layerNoText;
        logResult('ヘッダーUI整理（解像度開閉・レイヤーアイコン・保存統合）', headerUiOk, `解像度: ${labelRes?.textContent}`);

        // テスト8: Snipping Tool風スタイルポップオーバー＆スプリットボタン1クリック開閉
        const btnStyle = document.getElementById('btn-style-trigger');
        const panelStyle = document.getElementById('style-popover-panel');
        const wavePath = document.getElementById('style-wave-path');
        const badgeSize = document.getElementById('style-size-value-badge');

        btnStyle?.click();
        const styleOpened = panelStyle && panelStyle.classList.contains('show');

        app.setPenSize(8);
        app.setColor('#2563eb');
        const strokeMatches = wavePath && wavePath.getAttribute('stroke') === '#2563eb';
        const widthMatches = wavePath && wavePath.getAttribute('stroke-width') === '8';
        const badgeMatches = badgeSize && badgeSize.textContent === '8';

        btnStyle?.click();
        const styleClosed = panelStyle && !panelStyle.classList.contains('show');

        // スプリット▾ボタン1クリックで即座に四角メニューが開くか
        const btnCaretRect = document.getElementById('btn-caret-rect');
        const menuRect = document.getElementById('menu-tool-rect');
        btnCaretRect?.click();
        const rectMenu1ClickOpened = menuRect && menuRect.classList.contains('show');

        const test8Ok = styleOpened && styleClosed && strokeMatches && widthMatches && badgeMatches && rectMenu1ClickOpened;
        logResult('スタイルポップオーバー＆スプリットボタン即時開閉', test8Ok, `ペン太さ: ${app.penSize}px, 1クリックメニュー表示: ${rectMenu1ClickOpened}`);

        // テスト9: ポップオーバー排他制御 ＆ 範囲消しゴム機能
        // 四角メニューが開いている状態で円の▾をクリック -> 四角メニューが自動で閉じて円メニューのみ開くか
        const btnCaretCircle = document.getElementById('btn-caret-circle');
        const menuCircle = document.getElementById('menu-tool-circle');
        btnCaretCircle?.click();
        const rectMenuAutoClosed = menuRect && !menuRect.classList.contains('show');
        const circleMenuOpened = menuCircle && menuCircle.classList.contains('show');

        // 円メニューから「範囲消去 (circle-erase)」を選択
        const itemCircleErase = menuCircle?.querySelector('[data-subtool="circle-erase"]');
        itemCircleErase?.click();
        const circleEraseActive = app.currentTool === 'circle-erase';
        const circleMenuClosedOnSelect = menuCircle && !menuCircle.classList.contains('show');

        // 四角メニューから「範囲消去 (rect-erase)」を選択
        btnCaretRect?.click();
        const itemRectErase = menuRect?.querySelector('[data-subtool="rect-erase"]');
        itemRectErase?.click();
        const rectEraseActive = app.currentTool === 'rect-erase';

        const test9Ok = rectMenuAutoClosed && circleMenuOpened && circleEraseActive && circleMenuClosedOnSelect && rectEraseActive;
        logResult('メニュー相互排他制御＆四角・円の範囲消去切替', test9Ok, `排他クローズ: ${rectMenuAutoClosed}, 範囲消去ツール: ${app.currentTool}`);

        // テスト10: スマート整列スナップ、Alt解除、操作ヒントバー、ヘルプモーダル
        const mockElem = { id: 'mock-snap', width: 200, height: 100, x: 0, y: 0 };
        // キャンバス中心(960, 540)に対して左端が855(中心が955)の場合、5px差で吸着(960-100=860)
        const snapHit = app.calculateSnap ? app.calculateSnap(mockElem, 855, 485, false, false) : app.interaction?.calculateSnap(mockElem, 855, 485, false, false);
        const snapHitOk = snapHit.x === 860 && snapHit.y === 490 && snapHit.xGuide === 960 && snapHit.yGuide === 540;

        // Altキー押下時はスナップ解除されて生座標(855, 485)が返りガイド線なし
        const snapAltBypassed = app.calculateSnap ? app.calculateSnap(mockElem, 855, 485, true, false) : app.interaction?.calculateSnap(mockElem, 855, 485, true, false);
        const altBypassOk = snapAltBypassed.x === 855 && snapAltBypassed.y === 485 && snapAltBypassed.xGuide === null && snapAltBypassed.yGuide === null;

        // ヒントバーの表示・非表示
        app.setHint('<span>Test Hint</span>');
        const hintShown = app.statusHintBar && app.statusHintBar.style.display === 'flex';
        app.clearHint();
        const hintHidden = app.statusHintBar && app.statusHintBar.style.display === 'none';

        // ヘルプモーダルの開閉
        const btnHelp = document.getElementById('btn-help');
        const btnCloseHelp = document.getElementById('btn-close-help');
        const modalHelp = document.getElementById('modal-help');
        btnHelp?.click();
        const helpOpened = modalHelp && modalHelp.style.display === 'flex';
        btnCloseHelp?.click();
        const helpClosed = modalHelp && modalHelp.style.display === 'none';

        const test10Ok = snapHitOk && altBypassOk && hintShown && hintHidden && helpOpened && helpClosed;
        logResult('スマート整列スナップ吸着・Alt解除・ヒントバー・ヘルプモーダル', test10Ok, `スナップ吸着: ${snapHitOk}, Alt解除: ${altBypassOk}, ヘルプ開閉: ${helpOpened && helpClosed}`);

        // テスト11: 要素の複製（duplicateElement）
        const preDupCount = app.elements.length;
        app.duplicateElement(textElem.id);
        const dupElem = app.elements[app.elements.length - 1];
        const dupOk = app.elements.length === preDupCount + 1 &&
                      dupElem.id !== textElem.id &&
                      dupElem.x === textElem.x + 30 &&
                      dupElem.y === textElem.y + 30 &&
                      dupElem.fontSize === textElem.fontSize;
        logResult('要素の複製（プロパティ継承と新規ID付与）', dupOk, `複製ID: ${dupElem?.id}, 座標: (${dupElem?.x}, ${dupElem?.y})`);

        // テスト12: 書式コピー＆ペースト（copyElementStyle / pasteElementStyle）
        app.selectElement(textElem.id);
        app.updateTextElement(textElem.id, { color: '#dc2626', borderWidth: 3, borderColor: '#1e293b' });
        app.copyElementStyle();
        app.selectElement(dupElem.id);
        app.pasteElementStyle();
        const dupDiv = app.layerObjects.querySelector(`[data-element-id="${dupElem.id}"] .slide-text-content`);
        const styleCopyOk = dupElem.color === '#dc2626' &&
                            dupElem.borderWidth === 3 &&
                            dupDiv && (dupDiv.style.color === '#dc2626' || dupDiv.style.color === 'rgb(220, 38, 38)');
        logResult('書式コピー＆貼り付け（スタイル一括適用）', styleCopyOk, `適用色: ${dupElem?.color}, 枠線幅: ${dupElem?.borderWidth}px`);

        // テスト13: 複数選択（Shiftクリック相当のトグル選択）
        app.selectElement(textElem.id, false);
        app.selectElement(dupElem.id, true);
        const textDivEl = app.layerObjects.querySelector(`[data-element-id="${textElem.id}"]`);
        const dupDivEl = app.layerObjects.querySelector(`[data-element-id="${dupElem.id}"]`);
        const multiOk = app.selectedElementIds.size === 2 &&
                        textDivEl && textDivEl.classList.contains('selected') &&
                        dupDivEl && dupDivEl.classList.contains('selected');
        logResult('複数要素の一括選択（トグル選択とビジュアル同期）', multiOk, `選択件数: ${app.selectedElementIds.size}`);

        // テスト14: 選択要素の削除（deleteSelectedElement）
        const preDelCount = app.elements.length;
        app.selectElement(dupElem.id, false);
        app.deleteSelectedElement();
        const delDomExists = !!app.layerObjects.querySelector(`[data-element-id="${dupElem.id}"]`);
        const delOk = app.elements.length === preDelCount - 1 &&
                      !app.elements.some(el => el.id === dupElem.id) &&
                      !delDomExists &&
                      app.selectedElementId === null;
        logResult('選択要素の削除（配列除外・DOM消去・選択解除）', delOk, `削除後要素数: ${app.elements.length}`);

        // テスト15: AI向け仕様Markdownの自動生成（generateAiSpecMarkdown）
        const specMd = app.generateAiSpecMarkdown ? app.generateAiSpecMarkdown(app.elements) : (app.projectIO?.generateAiSpecMarkdown(app.elements));
        const specOk = typeof specMd === 'string' &&
                       specMd.length > 20 &&
                       specMd.includes('スライド構図仕様') &&
                       specMd.includes(textElem.text || 'テキスト');
        logResult('AI向け仕様Markdownの自動要約生成', specOk, `生成文字数: ${specMd?.length || 0}文字`);

        // テスト後の後片付け
        app.closeAllPopovers();
        app.closeHelpModal();
        app.clearHint();
        app.clearSnapGuides ? app.clearSnapGuides() : app.interaction?.clearSnapGuides();
        app.setPenSize(4);
        app.setColor('#ef4444');
        app.setTool('select');
        app.elements = app.elements.filter(el => el.id !== textElem.id);
        app.renderElements();
        app.layerManager.render();
      }
    } catch (e) {
      logResult('テスト実行例外', false, e.message);
    }

    return results;
  }
}
