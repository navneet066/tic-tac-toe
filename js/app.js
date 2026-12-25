/**
 * Tic-Tac-Pop! Interactive UI Controller
 * Connects the pure engine, AI personas, synthesized sound/haptics, confetti,
 * Speed Blitz timer, Power-Up targeting, and PWA service worker.
 */

import { MODES, TicTacPopEngine } from './engine.js';
import { AI_PERSONAS, chooseAIMove, getReaction } from './ai.js';
import { sound } from './sound.js';
import { THEMES, SKINS, TROPHIES, renderMarkMarkup } from './skins.js';
import { loadStore, saveStore } from './storage.js';
import { ConfettiEngine } from './confetti.js';

const THEME_META_COLORS = {
  citrus: '#FFF7EB',
  berry: '#FFF1F6',
  matcha: '#EFFBF2',
  ocean: '#EEF7FF',
};

const $ = (id) => document.getElementById(id);

class TicTacPopApp {
  constructor() {
    this.store = loadStore();
    this.engine = new TicTacPopEngine({
      mode: this.store.mode,
      powerUpsEnabled: this.store.powerUpsEnabled,
    });
    this.confetti = new ConfettiEngine($('confetti-canvas'));

    // UI transient state
    this.aiThinking = false;
    this.aiTimerId = null;
    this.armedPower = null; // 'bomb' | 'swap' | 'shield' | null
    this.swapFirstIndex = null;
    this.lastPlacedIndex = null;
    this.lastBombedIndex = null;
    this.lastSwappedIndices = [];

    // Blitz timer state
    this.blitzRafId = null;
    this.blitzDeadline = 0;
    this.blitzLastTickSec = 99;

    // Session scores (in addition to lifetime stats)
    this.sessionScores = { X: 0, O: 0 };

    this._cacheElements();
    this._bindEvents();
    this._applyTheme(this.store.theme, false);
    sound.setMuted(this.store.muted);
    this._renderCustomizePickers();
    this._renderTrophies();
    this._syncHeaderAndControls();
    this._buildBoardDOM();
    this._renderAll();
    this._showWelcomePrompt();
    this._registerServiceWorker();
  }

  _cacheElements() {
    this.el = {
      boardGrid: $('board-grid'),
      boardFrame: $('board-frame'),
      winLineSvg: $('win-line-svg'),
      winLineStroke: $('win-line-stroke'),
      blitzWrap: $('blitz-timer-wrap'),
      blitzBar: $('blitz-timer-bar'),

      scoreCardX: $('score-card-x'),
      scoreCardO: $('score-card-o'),
      labelX: $('label-x'),
      labelO: $('label-o'),
      scoreX: $('score-x'),
      scoreO: $('score-o'),
      streakPill: $('streak-pill'),

      btnOpponent: $('btn-opponent'),
      opponentEmoji: $('opponent-emoji'),
      opponentLabel: $('opponent-label'),

      statusBubble: $('status-bubble'),
      statusAvatar: $('status-avatar'),
      statusText: $('status-text'),

      resultBanner: $('result-banner'),
      resultEmoji: $('result-emoji'),
      resultTitle: $('result-title'),
      resultSubtitle: $('result-subtitle'),
      btnPlayAgain: $('btn-play-again'),
      btnShare: $('btn-share'),

      btnPowerToggle: $('btn-power-toggle'),
      powerButtons: $('power-buttons'),
      powerBomb: $('power-bomb'),
      powerSwap: $('power-swap'),
      powerShield: $('power-shield'),
      countBomb: $('count-bomb'),
      countSwap: $('count-swap'),
      countShield: $('count-shield'),

      btnUndo: $('btn-undo'),
      btnRestart: $('btn-restart'),
      btnRules: $('btn-rules'),
      btnCustomize: $('btn-customize'),
      btnTrophies: $('btn-trophies'),
      btnSound: $('btn-sound'),
      soundIcon: $('sound-icon'),
      trophyCount: $('trophy-count'),

      toast: $('toast'),
      themePicker: $('theme-picker'),
      skinPicker: $('skin-picker'),
      trophyList: $('trophy-list'),
      statGames: $('stat-games'),
      statWins: $('stat-wins'),
      statBestStreak: $('stat-best-streak'),
    };
  }

  _bindEvents() {
    // Mode pills
    document.querySelectorAll('.mode-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        if (!mode || mode === this.engine.mode) return;
        sound.playTap();
        this.store.mode = mode;
        saveStore(this.store);
        this.startNewRound({ mode });
      });
    });

    // Opponent picker modal
    this.el.btnOpponent.addEventListener('click', () => {
      sound.playTap();
      this._syncOpponentModal();
      this._openModal('modal-opponent');
    });

    document.querySelectorAll('.opponent-card').forEach((card) => {
      card.addEventListener('click', () => {
        sound.playTap();
        const opp = card.dataset.opp;
        const persona = card.dataset.persona;
        this.store.opponent = opp;
        if (opp === 'ai' && AI_PERSONAS[persona]) {
          this.store.aiPersona = persona;
        }
        saveStore(this.store);
        this.sessionScores = { X: 0, O: 0 };
        this._closeModal('modal-opponent');
        this.startNewRound();
      });
    });

    // Power-up toggle
    this.el.btnPowerToggle.addEventListener('click', () => {
      sound.playTap();
      this.store.powerUpsEnabled = !this.store.powerUpsEnabled;
      saveStore(this.store);
      this.startNewRound({ powerUpsEnabled: this.store.powerUpsEnabled });
    });

    // Power-up buttons
    [this.el.powerBomb, this.el.powerSwap, this.el.powerShield].forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.power;
        this._togglePowerUp(type);
      });
    });

    // Utility buttons
    this.el.btnUndo.addEventListener('click', () => this._handleUndo());
    this.el.btnRestart.addEventListener('click', () => {
      sound.playTap();
      this.startNewRound();
    });
    this.el.btnPlayAgain.addEventListener('click', () => {
      sound.playTap();
      this.startNewRound();
    });
    this.el.btnShare.addEventListener('click', () => this._handleShare());

    // Header modal buttons
    this.el.btnCustomize.addEventListener('click', () => {
      sound.playTap();
      this._openModal('modal-customize');
    });
    this.el.btnTrophies.addEventListener('click', () => {
      sound.playTap();
      this._renderTrophies();
      this._openModal('modal-trophies');
    });
    this.el.btnRules.addEventListener('click', () => {
      sound.playTap();
      this._openModal('modal-rules');
    });
    this.el.btnSound.addEventListener('click', () => {
      this.store.muted = !this.store.muted;
      sound.setMuted(this.store.muted);
      saveStore(this.store);
      this._syncHeaderAndControls();
      if (!this.store.muted) sound.playTap();
    });

    // Modal closers & backdrop clicks
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        this._closeModal(btn.dataset.closeModal);
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          this._closeModal(backdrop.id);
        }
      });
    });

    // Escape key closes open modal or disarms power-up
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop:not(.is-hidden)').forEach((m) => {
          this._closeModal(m.id);
        });
        if (this.armedPower) {
          this._disarmPowerUp();
          this._renderAll();
        }
      }
    });
  }

  _openModal(id) {
    const modal = $(id);
    if (modal) modal.classList.remove('is-hidden');
  }

  _closeModal(id) {
    const modal = $(id);
    if (modal) modal.classList.add('is-hidden');
  }

  _applyTheme(themeId, persist = true) {
    const valid = THEMES.some((t) => t.id === themeId) ? themeId : 'citrus';
    document.documentElement.setAttribute('data-theme', valid);
    const meta = $('meta-theme-color');
    if (meta && THEME_META_COLORS[valid]) {
      meta.setAttribute('content', THEME_META_COLORS[valid]);
    }
    if (persist) {
      this.store.theme = valid;
      saveStore(this.store);
    }
    this._renderCustomizePickers();
  }

  _applySkin(skinId) {
    this.store.skin = skinId;
    saveStore(this.store);
    this._renderCustomizePickers();
    this._renderBoard();
  }

  _renderCustomizePickers() {
    this.el.themePicker.innerHTML = THEMES.map((t) => {
      const selected = this.store.theme === t.id ? 'is-selected' : '';
      const dots = t.preview
        .map((c) => `<span class="swatch" style="background:${c}"></span>`)
        .join('');
      return `
        <button class="theme-chip ${selected}" data-theme-id="${t.id}" type="button">
          <div class="theme-swatches">${dots}</div>
          <span>${t.name}</span>
        </button>`;
    }).join('');

    this.el.themePicker.querySelectorAll('.theme-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        sound.playPop('X', 2);
        this._applyTheme(chip.dataset.themeId, true);
      });
    });

    this.el.skinPicker.innerHTML = SKINS.map((s) => {
      const selected = this.store.skin === s.id ? 'is-selected' : '';
      return `
        <button class="skin-chip ${selected}" data-skin-id="${s.id}" type="button">
          <span>${s.name}</span>
          <span>${s.preview}</span>
        </button>`;
    }).join('');

    this.el.skinPicker.querySelectorAll('.skin-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        sound.playPop('O', 3);
        this._applySkin(chip.dataset.skinId);
      });
    });
  }

  _renderTrophies() {
    const unlocked = new Set(this.store.trophies);
    this.el.trophyCount.textContent = String(unlocked.size);
    this.el.statGames.textContent = String(this.store.stats.gamesPlayed);
    this.el.statWins.textContent = String(this.store.stats.winsX);
    this.el.statBestStreak.textContent = String(this.store.stats.bestStreak);

    this.el.trophyList.innerHTML = TROPHIES.map((t) => {
      const isDone = unlocked.has(t.id);
      return `
        <div class="trophy-row ${isDone ? 'is-unlocked' : ''}">
          <span class="trophy-ico" aria-hidden="true">${t.icon}</span>
          <div class="trophy-meta">
            <strong>${t.name} ${isDone ? '✓' : ''}</strong>
            <span>${t.desc}</span>
          </div>
        </div>`;
    }).join('');
  }

  _unlockTrophy(id) {
    if (this.store.trophies.includes(id)) return;
    const trophy = TROPHIES.find((t) => t.id === id);
    if (!trophy) return;
    this.store.trophies.push(id);
    saveStore(this.store);
    this._renderTrophies();
    sound.playTrophy();
    this._showToast(`🏆 Trophy Unlocked: ${trophy.name}!`);
  }

  _showToast(message) {
    clearTimeout(this.toastTimer);
    this.el.toast.textContent = message;
    this.el.toast.classList.add('is-visible');
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('is-visible');
    }, 2800);
  }

  _syncOpponentModal() {
    document.querySelectorAll('.opponent-card').forEach((card) => {
      const isMatch =
        this.store.opponent === 'pvp'
          ? card.dataset.opp === 'pvp'
          : card.dataset.opp === 'ai' && card.dataset.persona === this.store.aiPersona;
      card.classList.toggle('is-selected', isMatch);
    });
  }

  _syncHeaderAndControls() {
    // Sound icon
    this.el.soundIcon.textContent = this.store.muted ? '🔇' : '🔊';

    // Mode tabs
    document.querySelectorAll('.mode-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === this.engine.mode);
    });

    // Opponent button & scoreboard names
    if (this.store.opponent === 'pvp') {
      this.el.opponentEmoji.textContent = '👥';
      this.el.opponentLabel.textContent = '2 Players';
      this.el.labelX.textContent = 'Player 1';
      this.el.labelO.textContent = 'Player 2';
    } else {
      const persona = AI_PERSONAS[this.store.aiPersona] || AI_PERSONAS.tricky;
      this.el.opponentEmoji.textContent = persona.emoji;
      this.el.opponentLabel.textContent = persona.name;
      this.el.labelX.textContent = 'You';
      this.el.labelO.textContent = persona.name;
    }

    // Power toggle
    const on = this.engine.powerUpsEnabled;
    this.el.btnPowerToggle.classList.toggle('is-on', on);
    this.el.btnPowerToggle.setAttribute('aria-pressed', String(on));
    this.el.powerButtons.classList.toggle('is-off', !on);
  }

  _buildBoardDOM() {
    const size = this.engine.size;
    const grid = this.el.boardGrid;
    grid.className = `board-grid grid-${size}`;
    grid.innerHTML = '';

    for (let i = 0; i < size * size; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell is-empty';
      cell.dataset.index = String(i);
      cell.style.setProperty('--cell-idx', String(i));
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `Row ${Math.floor(i / size) + 1}, Column ${(i % size) + 1}, empty`);
      cell.addEventListener('click', (e) => this._handleCellClick(i, e.currentTarget));
      grid.appendChild(cell);
    }

    this._hideWinLine();
  }

  startNewRound({ mode, powerUpsEnabled } = {}) {
    clearTimeout(this.aiTimerId);
    this.aiThinking = false;
    this._stopBlitzTimer();
    this._disarmPowerUp();
    this.lastPlacedIndex = null;
    this.lastBombedIndex = null;
    this.lastSwappedIndices = [];

    const prevSize = this.engine.size;
    this.engine.reset({
      mode: mode || this.engine.mode,
      powerUpsEnabled: typeof powerUpsEnabled === 'boolean' ? powerUpsEnabled : this.engine.powerUpsEnabled,
      startingPlayer: 'X',
    });

    if (this.engine.size !== prevSize) {
      this._buildBoardDOM();
    } else {
      this._hideWinLine();
    }

    this.el.resultBanner.classList.add('is-hidden');
    this._syncHeaderAndControls();
    this._renderAll();
    this._showWelcomePrompt();
  }

  _showWelcomePrompt() {
    const modeCfg = MODES[this.engine.mode];
    if (this.store.opponent === 'pvp') {
      this._setStatus('👥', `Player 1 starts! ${modeCfg.tagline}`);
    } else {
      const persona = AI_PERSONAS[this.store.aiPersona] || AI_PERSONAS.tricky;
      const line =
        this.engine.mode === 'classic'
          ? getReaction(persona.id, 'welcome')
          : `${modeCfg.icon} ${modeCfg.tagline}`;
      this._setStatus(persona.emoji, line);
    }
  }

  _setStatus(avatar, text, { isPower = false } = {}) {
    this.el.statusAvatar.textContent = avatar;
    this.el.statusText.textContent = text;
    this.el.statusBubble.classList.toggle('is-power', isPower);
    this.el.statusBubble.classList.remove('is-pop');
    void this.el.statusBubble.offsetWidth;
    this.el.statusBubble.classList.add('is-pop');
  }

  _isHumanTurn() {
    if (this.engine.winner !== null) return false;
    if (this.store.opponent === 'pvp') return true;
    return this.engine.currentPlayer === 'X' && !this.aiThinking;
  }

  _togglePowerUp(type) {
    if (!this._isHumanTurn()) return;
    const player = this.engine.currentPlayer;
    if (!this.engine.canUsePowerUp(player, type)) return;

    sound.playTap();

    if (this.armedPower === type) {
      this._disarmPowerUp();
      this._renderAll();
      this._setStatus(player === 'X' ? '✨' : '🎯', 'Power-Up cancelled. Tap any empty square!');
      return;
    }

    this.armedPower = type;
    this.swapFirstIndex = null;

    if (type === 'bomb') {
      this._setStatus('💣', 'Tap an opponent mark to blast it away!', { isPower: true });
    } else if (type === 'swap') {
      this._setStatus('🔄', 'Step 1: Tap one of YOUR marks to swap!', { isPower: true });
    } else if (type === 'shield') {
      this._setStatus('🛡️', 'Tap one of YOUR marks to lock & shield it!', { isPower: true });
    }

    this._renderAll();
  }

  _disarmPowerUp() {
    this.armedPower = null;
    this.swapFirstIndex = null;
  }

  _burstFromCell(cellEl, colors) {
    if (!cellEl) return;
    const rect = cellEl.getBoundingClientRect();
    this.confetti.burstAt(rect.left + rect.width / 2, rect.top + rect.height / 2, {
      count: 16,
      colors,
      spread: 5.5,
    });
  }

  _handleCellClick(index, cellEl) {
    if (!this._isHumanTurn()) return;

    // 1. Handle armed Power-Up targeting
    if (this.armedPower) {
      this._handlePowerUpTarget(index, cellEl);
      return;
    }

    // 2. Regular placement
    if (!this.engine.canPlace(index)) return;

    this.lastBombedIndex = null;
    this.lastSwappedIndices = [];
    const res = this.engine.placeMark(index);
    if (!res.ok) return;

    this.lastPlacedIndex = index;
    sound.playPop(res.player, this.engine.moveCount);
    if (res.vanishedIndex !== null) sound.playVanish();

    this._burstFromCell(
      cellEl,
      res.player === 'X' ? ['#FF4D6D', '#FFB703', '#FF8FA3'] : ['#00B4D8', '#90E0EF', '#FFB703']
    );

    this._afterAction(res);
  }

  _handlePowerUpTarget(index, cellEl) {
    const type = this.armedPower;
    const player = this.engine.currentPlayer;

    if (type === 'bomb') {
      const res = this.engine.useBomb(index);
      if (!res.ok) return;
      this._disarmPowerUp();
      this.lastPlacedIndex = null;
      this.lastSwappedIndices = [];
      this.lastBombedIndex = index;
      sound.playBomb();
      this._burstFromCell(cellEl, ['#FF6B35', '#FFB703', '#FF4D6D']);
      this._setStatus('💣', 'KABOOM! Opponent tile blasted off the board!');
      this._afterAction(res);
      return;
    }

    if (type === 'shield') {
      const res = this.engine.useShield(index);
      if (!res.ok) return;
      this._disarmPowerUp();
      sound.playShield();
      this._burstFromCell(cellEl, ['#10B981', '#34D399', '#FFB703']);
      this._setStatus('🛡️', 'Shield locked! Now place your mark (bonus action)!');
      this._renderAll();
      return;
    }

    if (type === 'swap') {
      if (this.swapFirstIndex === null) {
        if (this.engine.board[index] !== player) return;
        sound.playTap();
        this.swapFirstIndex = index;
        this._setStatus('🔄', 'Step 2: Now tap an unshielded OPPONENT mark!', { isPower: true });
        this._renderAll();
      } else {
        if (index === this.swapFirstIndex) {
          this.swapFirstIndex = null;
          this._setStatus('🔄', 'Step 1: Tap one of YOUR marks to swap!', { isPower: true });
          this._renderAll();
          return;
        }
        const res = this.engine.useSwap(this.swapFirstIndex, index);
        if (!res.ok) return;
        this._disarmPowerUp();
        this.lastPlacedIndex = null;
        this.lastBombedIndex = null;
        this.lastSwappedIndices = [res.ownIndex, res.oppIndex];
        sound.playSwap();
        this._burstFromCell(cellEl, ['#E11D74', '#FFB703', '#00B4D8']);
        this._setStatus('🔄', 'Switcheroo! Tiles swapped!');
        this._afterAction(res);
      }
    }
  }

  _afterAction(res) {
    this._renderAll();

    if (this.engine.winner) {
      this._handleGameOver();
      return;
    }

    // Start / reset Speed Blitz shot clock
    if (this.engine.mode === 'blitz') {
      this._startBlitzTimer();
    }

    // If vs AI and now it's O's turn, schedule AI move
    if (this.store.opponent === 'ai' && this.engine.currentPlayer === 'O') {
      this._scheduleAIMove(res);
    } else if (this.store.opponent === 'pvp') {
      const nextName = this.engine.currentPlayer === 'X' ? 'Player 1' : 'Player 2';
      if (res.type === 'place') {
        const extra = res.vanishedIndex !== null ? ' Oldest mark vanished! ♾️' : '';
        this._setStatus(this.engine.currentPlayer === 'X' ? '🔴' : '🔵', `${nextName}’s turn!${extra}`);
      }
    }
  }

  _scheduleAIMove(prevPlayerRes) {
    const persona = AI_PERSONAS[this.store.aiPersona] || AI_PERSONAS.tricky;
    this.aiThinking = true;
    this._renderPowerUps();

    if (prevPlayerRes?.vanishedIndex !== null && prevPlayerRes?.type === 'place') {
      this._setStatus(persona.emoji, getReaction(persona.id, 'infinityVanish'));
    } else if (prevPlayerRes?.type === 'place') {
      this._setStatus(persona.emoji, getReaction(persona.id, 'playerMove'));
    }

    // Snappy AI delay (faster in Blitz mode so it feels electric!)
    const delay = this.engine.mode === 'blitz' ? 360 + Math.random() * 220 : 420 + Math.random() * 260;

    this.aiTimerId = setTimeout(() => {
      if (this.engine.winner !== null) {
        this.aiThinking = false;
        return;
      }

      const move = chooseAIMove(this.engine, persona.id);
      this.aiThinking = false;
      if (!move) return;

      this.lastPlacedIndex = null;
      this.lastBombedIndex = null;
      this.lastSwappedIndices = [];

      let res;
      if (move.action === 'bomb') {
        res = this.engine.useBomb(move.targetIndex);
        this.lastBombedIndex = move.targetIndex;
        sound.playBomb();
        this._burstFromCell(this._getCellEl(move.targetIndex), ['#FF6B35', '#FFB703']);
        this._setStatus(persona.emoji, getReaction(persona.id, 'powerBomb'));
      } else if (move.action === 'swap') {
        res = this.engine.useSwap(move.ownIndex, move.oppIndex);
        this.lastSwappedIndices = [move.ownIndex, move.oppIndex];
        sound.playSwap();
        this._burstFromCell(this._getCellEl(move.oppIndex), ['#E11D74', '#00B4D8']);
        this._setStatus(persona.emoji, getReaction(persona.id, 'powerSwap'));
      } else {
        res = this.engine.placeMark(move.index);
        this.lastPlacedIndex = move.index;
        sound.playPop('O', this.engine.moveCount);
        if (res.vanishedIndex !== null) sound.playVanish();
        this._burstFromCell(this._getCellEl(move.index), ['#00B4D8', '#90E0EF', '#FFB703']);
        this._setStatus(
          persona.emoji,
          res.vanishedIndex !== null
            ? getReaction(persona.id, 'infinityVanish')
            : getReaction(persona.id, 'aiMove')
        );
      }

      this._renderAll();

      if (this.engine.winner) {
        this._handleGameOver();
      } else if (this.engine.mode === 'blitz') {
        this._startBlitzTimer();
      }
    }, delay);
  }

  _startBlitzTimer() {
    this._stopBlitzTimer();
    const duration = this.engine.config.turnTimeMs || 5000;
    this.blitzDeadline = performance.now() + duration;
    this.blitzLastTickSec = Math.ceil(duration / 1000);
    this.el.blitzWrap.classList.remove('is-hidden');

    const step = (now) => {
      if (this.engine.winner !== null || this.engine.mode !== 'blitz') {
        this._stopBlitzTimer();
        return;
      }

      const remaining = Math.max(0, this.blitzDeadline - now);
      const ratio = remaining / duration;
      this.el.blitzBar.style.transform = `scaleX(${ratio})`;
      this.el.blitzBar.classList.toggle('is-warn', ratio <= 0.5 && ratio > 0.28);
      this.el.blitzBar.classList.toggle('is-danger', ratio <= 0.28);

      const secLeft = Math.ceil(remaining / 1000);
      if (secLeft < this.blitzLastTickSec && secLeft > 0 && secLeft <= 2) {
        this.blitzLastTickSec = secLeft;
        sound.playTick(secLeft === 1);
      }

      if (remaining <= 0) {
        this._stopBlitzTimer();
        this.engine.timeoutCurrentPlayer();
        this._renderAll();
        this._handleGameOver();
        return;
      }

      this.blitzRafId = requestAnimationFrame(step);
    };

    this.blitzRafId = requestAnimationFrame(step);
  }

  _stopBlitzTimer() {
    if (this.blitzRafId !== null) {
      cancelAnimationFrame(this.blitzRafId);
      this.blitzRafId = null;
    }
    this.el.blitzWrap.classList.add('is-hidden');
    this.el.blitzBar.style.transform = 'scaleX(1)';
    this.el.blitzBar.classList.remove('is-warn', 'is-danger');
  }

  _handleGameOver() {
    this._stopBlitzTimer();
    clearTimeout(this.aiTimerId);
    this.aiThinking = false;
    this._disarmPowerUp();

    const winner = this.engine.winner;
    const isPvP = this.store.opponent === 'pvp';
    const persona = AI_PERSONAS[this.store.aiPersona] || AI_PERSONAS.tricky;

    // Update persistent stats
    this.store.stats.gamesPlayed += 1;

    if (winner === 'X') {
      this.sessionScores.X += 1;
      this.store.stats.winsX += 1;
      this.store.stats.streak += 1;
      if (this.store.stats.streak > this.store.stats.bestStreak) {
        this.store.stats.bestStreak = this.store.stats.streak;
      }
    } else if (winner === 'O') {
      this.sessionScores.O += 1;
      this.store.stats.winsO += 1;
      if (!isPvP) this.store.stats.streak = 0;
    } else {
      this.store.stats.draws += 1;
    }

    saveStore(this.store);

    // Draw animated winning line
    if (this.engine.winLine) {
      this._drawWinLine(this.engine.winLine, winner);
    }

    // Audio, confetti, mascot quip & result banner
    if (winner === 'draw') {
      sound.playDraw();
      this.el.resultEmoji.textContent = '🤝';
      this.el.resultTitle.textContent = 'So Close — Draw!';
      this.el.resultSubtitle.textContent = 'Try Infinity mode for zero draws!';
      if (!isPvP) this._setStatus(persona.emoji, getReaction(persona.id, 'draw'));
      else this._setStatus('🤝', 'Deadlock! Hit Play Again for a tiebreaker!');
    } else if (winner === 'X') {
      sound.playWin();
      this.confetti.celebrateWin();
      this.el.resultEmoji.textContent = this.engine.winReason === 'timeout' ? '⚡' : '🎉';
      this.el.resultTitle.textContent = isPvP ? 'Player 1 Wins!' : 'You Popped It!';
      this.el.resultSubtitle.textContent =
        this.engine.winReason === 'timeout'
          ? 'Opponent ran out of time!'
          : this.store.stats.streak >= 2 && !isPvP
          ? `🔥 ${this.store.stats.streak}-win streak! Unstoppable!`
          : 'Crisp victory! Ready for another?';
      if (!isPvP) {
        this._setStatus(
          persona.emoji,
          this.engine.winReason === 'timeout'
            ? getReaction(persona.id, 'timeout')
            : getReaction(persona.id, 'playerWin')
        );
      } else {
        this._setStatus('🎉', 'Player 1 claims the round!');
      }
    } else {
      if (isPvP) {
        sound.playWin();
        this.confetti.celebrateWin();
        this.el.resultEmoji.textContent = '🏆';
        this.el.resultTitle.textContent = 'Player 2 Wins!';
        this.el.resultSubtitle.textContent =
          this.engine.winReason === 'timeout' ? 'Player 1 ran out of time!' : 'Awesome comeback!';
        this._setStatus('🏆', 'Player 2 takes the crown!');
      } else {
        sound.playLose();
        this.el.resultEmoji.textContent = persona.emoji;
        this.el.resultTitle.textContent = `${persona.name} Wins!`;
        this.el.resultSubtitle.textContent =
          this.engine.winReason === 'timeout'
            ? 'Out of time on the 5s Blitz clock!'
            : 'Tap Play Again for instant revenge!';
        this._setStatus(
          persona.emoji,
          this.engine.winReason === 'timeout'
            ? getReaction(persona.id, 'timeout')
            : getReaction(persona.id, 'aiWin')
        );
      }
    }

    this.el.resultBanner.classList.remove('is-hidden');
    this._checkTrophies();
    this._renderAll();
  }

  _checkTrophies() {
    const winner = this.engine.winner;
    const isPvP = this.store.opponent === 'pvp';

    if (isPvP) {
      this._unlockTrophy('party_mode');
    }

    if (winner === 'X') {
      this._unlockTrophy('first_win');
      if (this.store.stats.streak >= 3) this._unlockTrophy('hot_streak');
      if (this.engine.mode === 'infinity') this._unlockTrophy('infinity_master');
      if (this.engine.mode === 'mega') this._unlockTrophy('mega_champ');
      if (this.engine.mode === 'blitz') this._unlockTrophy('speed_demon');
      if (this.engine.usedPowerUpInMatch.X) this._unlockTrophy('power_play');
    }

    if (!isPvP && this.store.aiPersona === 'turbo' && (winner === 'X' || winner === 'draw')) {
      this._unlockTrophy('turbo_challenger');
    }
  }

  _handleUndo() {
    if (!this.engine.canUndo() || this.aiThinking) return;
    sound.playTap();
    this._disarmPowerUp();
    this.el.resultBanner.classList.add('is-hidden');
    this._hideWinLine();
    // In vs-AI mode, step back 2 moves (AI + player) when it's player's turn so player can retry their move
    const steps =
      this.store.opponent === 'ai' && this.engine.currentPlayer === 'X' && this.engine.history.length >= 2
        ? 2
        : 1;
    this.engine.undo(steps);
    this.lastPlacedIndex = null;
    this.lastBombedIndex = null;
    this.lastSwappedIndices = [];
    this._renderAll();
    this._setStatus('↩️', 'Rewound! Try a different move!');
  }

  async _handleShare() {
    sound.playTap();
    const modeLabel = MODES[this.engine.mode].label;
    const text = `🎯 I’m playing Tic-Tac-Pop! (${modeLabel}) — Best streak: 🔥 ${this.store.stats.bestStreak} | Trophies: 🏆 ${this.store.trophies.length}/${TROPHIES.length}. Can you beat Turbo AI?`;
    const url = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'Tic-Tac-Pop!', text, url });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }

    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      this._showToast('📋 Score copied! Share it with a friend!');
    } catch {
      this._showToast('✨ Challenge a friend right on this page!');
    }
  }

  _getCellEl(index) {
    return this.el.boardGrid.querySelector(`.cell[data-index="${index}"]`);
  }

  _drawWinLine(line, winner) {
    const size = this.engine.size;
    const first = line[0];
    const last = line[line.length - 1];

    const r1 = Math.floor(first / size);
    const c1 = first % size;
    const r2 = Math.floor(last / size);
    const c2 = last % size;

    const step = 300 / size;
    const x1 = c1 * step + step / 2;
    const y1 = r1 * step + step / 2;
    const x2 = c2 * step + step / 2;
    const y2 = r2 * step + step / 2;

    const stroke = this.el.winLineStroke;
    stroke.setAttribute('x1', String(x1));
    stroke.setAttribute('y1', String(y1));
    stroke.setAttribute('x2', String(x2));
    stroke.setAttribute('y2', String(y2));
    stroke.className.baseVal = `win-line-stroke is-visible win-${winner.toLowerCase()}`;
  }

  _hideWinLine() {
    this.el.winLineStroke.className.baseVal = 'win-line-stroke';
  }

  _renderAll() {
    this._renderScoreboard();
    this._renderBoard();
    this._renderPowerUps();
    this.el.btnUndo.disabled = !this.engine.canUndo() || this.aiThinking;
  }

  _renderScoreboard() {
    this.el.scoreX.textContent = String(this.sessionScores.X);
    this.el.scoreO.textContent = String(this.sessionScores.O);

    const active = this.engine.winner ? null : this.engine.currentPlayer;
    this.el.scoreCardX.classList.toggle('is-turn', active === 'X');
    this.el.scoreCardO.classList.toggle('is-turn', active === 'O');

    const streak = this.store.stats.streak;
    if (streak >= 2 && this.store.opponent === 'ai') {
      this.el.streakPill.textContent = `🔥 ${streak}`;
      this.el.streakPill.classList.remove('is-hidden');
    } else {
      this.el.streakPill.classList.add('is-hidden');
    }
  }

  _renderBoard() {
    const state = this.engine.getState();
    const cells = this.el.boardGrid.querySelectorAll('.cell');
    const winSet = new Set(state.winLine || []);
    const targetSet = new Set(
      this.armedPower
        ? this.engine.getValidPowerUpTargets(this.armedPower, { firstIndex: this.swapFirstIndex })
        : []
    );

    this.el.boardGrid.classList.toggle('is-pristine', state.moveCount === 0 && !state.winner);

    cells.forEach((cell, i) => {
      const mark = state.board[i];
      const isWin = winSet.has(i);
      const isExpiring =
        (mark === 'X' && state.expiringX === i) || (mark === 'O' && state.expiringO === i);
      const isShielded = Boolean(state.shields[i]);
      const isTarget = targetSet.has(i);
      const isSelectedSwap = this.armedPower === 'swap' && this.swapFirstIndex === i;

      cell.className = 'cell';
      if (!mark) cell.classList.add('is-empty');
      else cell.classList.add(mark === 'X' ? 'is-x' : 'is-o');

      if (i === this.lastPlacedIndex) cell.classList.add('just-placed');
      if (i === this.lastBombedIndex) cell.classList.add('just-bombed');
      if (this.lastSwappedIndices.includes(i)) cell.classList.add('just-swapped');
      if (isWin) {
        cell.classList.add('is-win');
        cell.style.setProperty('--win-order', String(state.winLine.indexOf(i)));
      }
      if (isExpiring) cell.classList.add('is-expiring');
      if (isTarget) cell.classList.add('is-target');
      if (isSelectedSwap) cell.classList.add('is-selected-swap');

      const row = Math.floor(i / state.size) + 1;
      const col = (i % state.size) + 1;
      cell.setAttribute(
        'aria-label',
        `Row ${row}, Column ${col}, ${mark ? `occupied by ${mark}` : 'empty'}${isShielded ? ', shielded' : ''}${isExpiring ? ', vanishing next' : ''}`
      );

      let inner = '';
      if (mark) {
        inner += `<div class="mark-wrap">${renderMarkMarkup(mark, this.store.skin)}</div>`;
      }
      if (isExpiring) {
        inner += `<span class="expiring-badge" title="Vanishes on next move" aria-hidden="true">⏳</span>`;
      }
      if (isShielded) {
        inner += `<span class="shield-badge" title="Shielded" aria-hidden="true">🛡️</span>`;
      }
      cell.innerHTML = inner;
    });
  }

  _renderPowerUps() {
    const player = this.store.opponent === 'pvp' ? this.engine.currentPlayer : 'X';
    const inv = this.engine.powerUps[player];
    const humanCanAct = this._isHumanTurn();

    this.el.countBomb.textContent = String(inv.bomb);
    this.el.countSwap.textContent = String(inv.swap);
    this.el.countShield.textContent = String(inv.shield);

    const map = [
      { type: 'bomb', el: this.el.powerBomb },
      { type: 'swap', el: this.el.powerSwap },
      { type: 'shield', el: this.el.powerShield },
    ];

    for (const { type, el } of map) {
      const enabled = humanCanAct && this.engine.canUsePowerUp(player, type);
      el.disabled = !enabled;
      el.classList.toggle('is-armed', this.armedPower === type);
    }
  }

  _registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.ticTacPop = new TicTacPopApp();
});
