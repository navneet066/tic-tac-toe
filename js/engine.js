/**
 * Tic-Tac-Pop! Core Game Engine
 * Pure, DOM-free game state and rules engine designed for web and future native mobile apps.
 */

export const MODES = {
  classic: {
    id: 'classic',
    label: 'Classic',
    shortLabel: 'Classic',
    size: 3,
    winLength: 3,
    maxPieces: null,
    turnTimeMs: null,
    icon: '🎯',
    tagline: '3 in a row — timeless & snappy!',
  },
  infinity: {
    id: 'infinity',
    label: 'Infinity',
    shortLabel: 'Infinity',
    size: 3,
    winLength: 3,
    maxPieces: 3,
    turnTimeMs: null,
    icon: '♾️',
    tagline: 'Max 3 marks each — oldest vanishes! Zero draws!',
  },
  mega: {
    id: 'mega',
    label: 'Mega 4×4',
    shortLabel: '4×4',
    size: 4,
    winLength: 4,
    maxPieces: null,
    turnTimeMs: null,
    icon: '🟦',
    tagline: 'Bigger 4×4 board — connect 4 to win!',
  },
  blitz: {
    id: 'blitz',
    label: 'Speed Blitz',
    shortLabel: 'Blitz',
    size: 3,
    winLength: 3,
    maxPieces: null,
    turnTimeMs: 5000,
    icon: '⚡',
    tagline: '5-second shot clock per turn — think fast!',
  },
};

export const POWER_UPS = {
  bomb: {
    id: 'bomb',
    label: 'Bomb',
    icon: '💣',
    desc: 'Blast an unshielded opponent mark off the board (uses turn)',
  },
  swap: {
    id: 'swap',
    label: 'Swap',
    icon: '🔄',
    desc: 'Trade one of your marks with an unshielded opponent mark (uses turn)',
  },
  shield: {
    id: 'shield',
    label: 'Shield',
    icon: '🛡️',
    desc: 'Protect one of your marks from Bomb & Swap (bonus action!)',
  },
};

const linesCache = new Map();

/**
 * Compute all winning index lines for a square grid of `size` and required `winLength`.
 */
export function getWinningLines(size, winLength) {
  const key = `${size}x${winLength}`;
  if (linesCache.has(key)) return linesCache.get(key);

  const lines = [];

  // Rows
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - winLength; c++) {
      const line = [];
      for (let k = 0; k < winLength; k++) {
        line.push(r * size + (c + k));
      }
      lines.push(line);
    }
  }

  // Columns
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - winLength; r++) {
      const line = [];
      for (let k = 0; k < winLength; k++) {
        line.push((r + k) * size + c);
      }
      lines.push(line);
    }
  }

  // Main diagonals (top-left to bottom-right)
  for (let r = 0; r <= size - winLength; r++) {
    for (let c = 0; c <= size - winLength; c++) {
      const line = [];
      for (let k = 0; k < winLength; k++) {
        line.push((r + k) * size + (c + k));
      }
      lines.push(line);
    }
  }

  // Anti-diagonals (top-right to bottom-left)
  for (let r = 0; r <= size - winLength; r++) {
    for (let c = winLength - 1; c < size; c++) {
      const line = [];
      for (let k = 0; k < winLength; k++) {
        line.push((r + k) * size + (c - k));
      }
      lines.push(line);
    }
  }

  linesCache.set(key, lines);
  return lines;
}

/**
 * Check if `board` has a winner. If `preferPlayer` is provided and both players
 * somehow complete a line simultaneously (e.g. via Swap), `preferPlayer` wins.
 */
export function checkWinner(board, size, winLength, preferPlayer = null) {
  const lines = getWinningLines(size, winLength);
  let fallback = null;

  for (const line of lines) {
    const first = board[line[0]];
    if (!first) continue;
    let allSame = true;
    for (let i = 1; i < line.length; i++) {
      if (board[line[i]] !== first) {
        allSame = false;
        break;
      }
    }
    if (allSame) {
      if (!preferPlayer || first === preferPlayer) {
        return { winner: first, line };
      }
      if (!fallback) {
        fallback = { winner: first, line };
      }
    }
  }

  return fallback;
}

export function getOpponent(player) {
  return player === 'X' ? 'O' : 'X';
}

export class TicTacPopEngine {
  constructor({ mode = 'classic', powerUpsEnabled = true, startingPlayer = 'X' } = {}) {
    this.mode = MODES[mode] ? mode : 'classic';
    this.powerUpsEnabled = Boolean(powerUpsEnabled);
    this.startingPlayer = startingPlayer;
    this.reset();
  }

  get config() {
    return MODES[this.mode];
  }

  reset({ mode, powerUpsEnabled, startingPlayer } = {}) {
    if (mode && MODES[mode]) this.mode = mode;
    if (typeof powerUpsEnabled === 'boolean') this.powerUpsEnabled = powerUpsEnabled;
    if (startingPlayer === 'X' || startingPlayer === 'O') this.startingPlayer = startingPlayer;

    const { size, winLength } = this.config;
    this.size = size;
    this.winLength = winLength;
    this.board = Array(size * size).fill(null);
    this.queues = { X: [], O: [] };
    this.shields = {};
    this.powerUps = {
      X: { bomb: 1, swap: 1, shield: 1 },
      O: { bomb: 1, swap: 1, shield: 1 },
    };
    this.currentPlayer = this.startingPlayer;
    this.winner = null; // 'X' | 'O' | 'draw' | null
    this.winLine = null;
    this.winReason = null; // 'line' | 'timeout' | null
    this.moveCount = 0;
    this.usedPowerUpInMatch = { X: false, O: false };
    this.lastAction = null;
    this.history = [];
  }

  _snapshot() {
    return {
      board: [...this.board],
      queues: { X: [...this.queues.X], O: [...this.queues.O] },
      shields: { ...this.shields },
      powerUps: {
        X: { ...this.powerUps.X },
        O: { ...this.powerUps.O },
      },
      currentPlayer: this.currentPlayer,
      winner: this.winner,
      winLine: this.winLine ? [...this.winLine] : null,
      winReason: this.winReason,
      moveCount: this.moveCount,
      usedPowerUpInMatch: { ...this.usedPowerUpInMatch },
      lastAction: this.lastAction ? { ...this.lastAction } : null,
    };
  }

  _restore(snap) {
    this.board = [...snap.board];
    this.queues = { X: [...snap.queues.X], O: [...snap.queues.O] };
    this.shields = { ...snap.shields };
    this.powerUps = {
      X: { ...snap.powerUps.X },
      O: { ...snap.powerUps.O },
    };
    this.currentPlayer = snap.currentPlayer;
    this.winner = snap.winner;
    this.winLine = snap.winLine ? [...snap.winLine] : null;
    this.winReason = snap.winReason;
    this.moveCount = snap.moveCount;
    this.usedPowerUpInMatch = { ...snap.usedPowerUpInMatch };
    this.lastAction = snap.lastAction ? { ...snap.lastAction } : null;
  }

  /**
   * In Infinity mode, returns the cell index that will vanish next when `player` places a mark.
   */
  getExpiringIndex(player = this.currentPlayer) {
    const maxPieces = this.config.maxPieces;
    if (!maxPieces || this.winner) return null;
    const queue = this.queues[player];
    return queue.length >= maxPieces ? queue[0] : null;
  }

  isShielded(index) {
    return Boolean(this.shields[index]);
  }

  canPlace(index) {
    return (
      this.winner === null &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < this.board.length &&
      this.board[index] === null
    );
  }

  placeMark(index) {
    if (!this.canPlace(index)) {
      return { ok: false, reason: 'invalid_move' };
    }

    this.history.push(this._snapshot());

    const player = this.currentPlayer;
    const maxPieces = this.config.maxPieces;
    let vanishedIndex = null;

    if (maxPieces && this.queues[player].length >= maxPieces) {
      vanishedIndex = this.queues[player].shift();
      this.board[vanishedIndex] = null;
      delete this.shields[vanishedIndex];
    }

    this.board[index] = player;
    this.queues[player].push(index);
    this.moveCount += 1;

    const winResult = checkWinner(this.board, this.size, this.winLength, player);
    if (winResult) {
      this.winner = winResult.winner;
      this.winLine = winResult.line;
      this.winReason = 'line';
    } else if (!maxPieces && this.board.every((cell) => cell !== null)) {
      this.winner = 'draw';
      this.winLine = null;
      this.winReason = null;
    } else {
      this.currentPlayer = getOpponent(player);
    }

    this.lastAction = { type: 'place', player, index, vanishedIndex };

    return {
      ok: true,
      type: 'place',
      player,
      index,
      vanishedIndex,
      winner: this.winner,
      winLine: this.winLine,
    };
  }

  canUsePowerUp(player, type) {
    if (!this.powerUpsEnabled || this.winner !== null) return false;
    if (player !== this.currentPlayer) return false;
    if (!this.powerUps[player] || this.powerUps[player][type] <= 0) return false;

    const opp = getOpponent(player);
    const ownCells = [];
    const ownUnshielded = [];
    const oppUnshielded = [];

    for (let i = 0; i < this.board.length; i++) {
      if (this.board[i] === player) {
        ownCells.push(i);
        if (!this.shields[i]) ownUnshielded.push(i);
      } else if (this.board[i] === opp && !this.shields[i]) {
        oppUnshielded.push(i);
      }
    }

    if (type === 'bomb') return oppUnshielded.length > 0;
    if (type === 'swap') return ownCells.length > 0 && oppUnshielded.length > 0;
    if (type === 'shield') return ownUnshielded.length > 0;
    return false;
  }

  getValidPowerUpTargets(type, { firstIndex = null } = {}) {
    const player = this.currentPlayer;
    const opp = getOpponent(player);
    if (!this.canUsePowerUp(player, type)) return [];

    const targets = [];
    for (let i = 0; i < this.board.length; i++) {
      if (type === 'bomb') {
        if (this.board[i] === opp && !this.shields[i]) targets.push(i);
      } else if (type === 'shield') {
        if (this.board[i] === player && !this.shields[i]) targets.push(i);
      } else if (type === 'swap') {
        if (firstIndex === null) {
          if (this.board[i] === player) targets.push(i);
        } else if (this.board[i] === opp && !this.shields[i]) {
          targets.push(i);
        }
      }
    }
    return targets;
  }

  useBomb(targetIndex) {
    const player = this.currentPlayer;
    const opp = getOpponent(player);
    if (!this.canUsePowerUp(player, 'bomb')) {
      return { ok: false, reason: 'unavailable' };
    }
    if (this.board[targetIndex] !== opp || this.shields[targetIndex]) {
      return { ok: false, reason: 'invalid_target' };
    }

    this.history.push(this._snapshot());

    this.board[targetIndex] = null;
    this.queues[opp] = this.queues[opp].filter((idx) => idx !== targetIndex);
    this.powerUps[player].bomb -= 1;
    this.usedPowerUpInMatch[player] = true;
    this.moveCount += 1;
    this.currentPlayer = opp;

    this.lastAction = { type: 'bomb', player, targetIndex };
    return { ok: true, type: 'bomb', player, targetIndex };
  }

  useSwap(ownIndex, oppIndex) {
    const player = this.currentPlayer;
    const opp = getOpponent(player);
    if (!this.canUsePowerUp(player, 'swap')) {
      return { ok: false, reason: 'unavailable' };
    }
    if (
      this.board[ownIndex] !== player ||
      this.board[oppIndex] !== opp ||
      this.shields[oppIndex]
    ) {
      return { ok: false, reason: 'invalid_target' };
    }

    this.history.push(this._snapshot());

    // Swap pieces on board
    this.board[ownIndex] = opp;
    this.board[oppIndex] = player;

    // Update Infinity FIFO queues cleanly
    this.queues[player] = this.queues[player].map((idx) => (idx === ownIndex ? oppIndex : idx));
    this.queues[opp] = this.queues[opp].map((idx) => (idx === oppIndex ? ownIndex : idx));

    // Carry player's shield along with their piece if shielded
    if (this.shields[ownIndex]) {
      delete this.shields[ownIndex];
      this.shields[oppIndex] = true;
    }

    this.powerUps[player].swap -= 1;
    this.usedPowerUpInMatch[player] = true;
    this.moveCount += 1;

    const winResult = checkWinner(this.board, this.size, this.winLength, player);
    if (winResult) {
      this.winner = winResult.winner;
      this.winLine = winResult.line;
      this.winReason = 'line';
    } else if (!this.config.maxPieces && this.board.every((cell) => cell !== null)) {
      this.winner = 'draw';
      this.winLine = null;
      this.winReason = null;
    } else {
      this.currentPlayer = opp;
    }

    this.lastAction = { type: 'swap', player, ownIndex, oppIndex };
    return {
      ok: true,
      type: 'swap',
      player,
      ownIndex,
      oppIndex,
      winner: this.winner,
      winLine: this.winLine,
    };
  }

  useShield(ownIndex) {
    const player = this.currentPlayer;
    if (!this.canUsePowerUp(player, 'shield')) {
      return { ok: false, reason: 'unavailable' };
    }
    if (this.board[ownIndex] !== player || this.shields[ownIndex]) {
      return { ok: false, reason: 'invalid_target' };
    }

    this.history.push(this._snapshot());

    this.shields[ownIndex] = true;
    this.powerUps[player].shield -= 1;
    this.usedPowerUpInMatch[player] = true;
    this.lastAction = { type: 'shield', player, ownIndex };
    // Bonus action: does not end the player's turn!
    return { ok: true, type: 'shield', player, ownIndex };
  }

  timeoutCurrentPlayer() {
    if (this.winner !== null) return { ok: false, reason: 'already_over' };
    const loser = this.currentPlayer;
    const winner = getOpponent(loser);
    this.winner = winner;
    this.winLine = null;
    this.winReason = 'timeout';
    this.lastAction = { type: 'timeout', loser, winner };
    return { ok: true, type: 'timeout', loser, winner };
  }

  canUndo() {
    return this.history.length > 0 && this.mode !== 'blitz';
  }

  undo(steps = 1) {
    if (!this.canUndo()) return false;
    let restored = false;
    for (let i = 0; i < steps && this.history.length > 0; i++) {
      const snap = this.history.pop();
      this._restore(snap);
      restored = true;
    }
    return restored;
  }

  exportSnapshot() {
    return {
      mode: this.mode,
      powerUpsEnabled: this.powerUpsEnabled,
      startingPlayer: this.startingPlayer,
      ...this._snapshot(),
    };
  }

  importSnapshot(snap) {
    if (!snap || !MODES[snap.mode]) return false;
    this.mode = snap.mode;
    this.powerUpsEnabled = Boolean(snap.powerUpsEnabled);
    this.startingPlayer = snap.startingPlayer === 'O' ? 'O' : 'X';
    const { size, winLength } = this.config;
    this.size = size;
    this.winLength = winLength;
    this._restore({
      board: Array.isArray(snap.board) ? snap.board : Array(size * size).fill(null),
      queues: {
        X: Array.isArray(snap.queues?.X) ? snap.queues.X : [],
        O: Array.isArray(snap.queues?.O) ? snap.queues.O : [],
      },
      shields: snap.shields && typeof snap.shields === 'object' ? snap.shields : {},
      powerUps: {
        X: { bomb: 1, swap: 1, shield: 1, ...(snap.powerUps?.X || {}) },
        O: { bomb: 1, swap: 1, shield: 1, ...(snap.powerUps?.O || {}) },
      },
      currentPlayer: snap.currentPlayer === 'O' ? 'O' : 'X',
      winner: snap.winner || null,
      winLine: Array.isArray(snap.winLine) ? snap.winLine : null,
      winReason: snap.winReason || null,
      moveCount: Number(snap.moveCount) || 0,
      usedPowerUpInMatch: {
        X: Boolean(snap.usedPowerUpInMatch?.X),
        O: Boolean(snap.usedPowerUpInMatch?.O),
      },
      lastAction: snap.lastAction || null,
    });
    this.history = [];
    return true;
  }

  getState() {
    return {
      mode: this.mode,
      config: this.config,
      powerUpsEnabled: this.powerUpsEnabled,
      size: this.size,
      winLength: this.winLength,
      board: [...this.board],
      queues: { X: [...this.queues.X], O: [...this.queues.O] },
      shields: { ...this.shields },
      powerUps: {
        X: { ...this.powerUps.X },
        O: { ...this.powerUps.O },
      },
      currentPlayer: this.currentPlayer,
      winner: this.winner,
      winLine: this.winLine ? [...this.winLine] : null,
      winReason: this.winReason,
      moveCount: this.moveCount,
      expiringX: this.getExpiringIndex('X'),
      expiringO: this.getExpiringIndex('O'),
      canUndo: this.canUndo(),
    };
  }
}
