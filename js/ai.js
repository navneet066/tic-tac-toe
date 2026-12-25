/**
 * Tic-Tac-Pop! Expressive AI Engine
 * Supports 3 playful personas (Sunny Chill, Tricky Clever, Turbo Unbeatable),
 * Infinity FIFO search, Mega 4x4 alpha-beta pruning, and Power-Up tactics.
 */

import { checkWinner, getOpponent, getWinningLines } from './engine.js';

export const AI_PERSONAS = {
  chill: {
    id: 'chill',
    name: 'Sunny',
    title: 'Chill',
    emoji: '🐣',
    color: '#FFB703',
    tagline: 'Laid-back & friendly',
  },
  tricky: {
    id: 'tricky',
    name: 'Tricky',
    title: 'Clever',
    emoji: '🦊',
    color: '#FF6B35',
    tagline: 'Loves forks & surprises',
  },
  turbo: {
    id: 'turbo',
    name: 'Turbo',
    title: 'Unbeatable',
    emoji: '🤖',
    color: '#00B4D8',
    tagline: 'Pure minimax brainpower',
  },
};

const QUIPS = {
  chill: {
    welcome: [
      'Tap any tile! Let’s have fun! ✨',
      'Ooh, fresh board! You go first!',
      'Ready to pop some tiles? 🎯',
    ],
    playerMove: [
      'Nice spot! Hmm, my turn…',
      'Ooh, shiny! Let me try here!',
      'Wait, that looked smart! 👀',
    ],
    aiMove: [
      'Boop! Right there! 🐣',
      'How about this cozy corner?',
      'Beep-boop… wait, I mean peep-peep!',
    ],
    playerWin: [
      'Woohoo! You got me! 🎉',
      'Whoa, total Tic-Tac pro!',
      'Rematch? I’ll bring extra snacks!',
    ],
    aiWin: [
      'Hehe! Lucky chirp! 🐣✨',
      'Yay! Beginner’s luck strikes again!',
      'Oops, I actually lined them up!',
    ],
    draw: [
      'A tie! Great minds think alike! 🤝',
      'So close! Try Infinity for zero draws!',
    ],
    powerBomb: ['KABOOM! Sorry not sorry! 💣', 'Whoops, blew up your spot!'],
    powerSwap: ['Switcheroo! Look at that! 🔄', 'Trade ya! Hehe!'],
    powerShield: ['Shields up! Cozy & safe! 🛡️'],
    infinityVanish: ['Poof! Old tile went bye-bye! ♾️', 'Vanishing act! Keep track!'],
    timeout: ['Time’s up! Speed mode is wild! ⚡'],
  },
  tricky: {
    welcome: [
      'Bet you can’t outfox me! Tap a tile 🦊',
      'Ready for a mind game? Your move!',
      'Let’s see what tricks you’ve got! ✨',
    ],
    playerMove: [
      'Interesting… I see your plan 👀',
      'Oh, bold choice! Watch this…',
      'Not bad, human. Not bad!',
    ],
    aiMove: [
      'Sneaky spot! Your move 🦊',
      'Caught that fork coming a mile away!',
      'Check out this angle… 😏',
    ],
    playerWin: [
      'Okay, okay — you outfoxed me! 🏆',
      'Respect! Want to try Turbo next?',
      'Oof! Clean finish! Rematch! 🔥',
    ],
    aiWin: [
      'Outfoxed! Better luck next round 🦊',
      'Haha! Fell right into the trap!',
      'Boom! Want revenge?',
    ],
    draw: [
      'Deadlock! You’re sharp! 🤝',
      'Stalemate! Hit Infinity mode to break the tie!',
    ],
    powerBomb: ['💣 BOOM! That threat is history!', 'Clearing the board my way! 💣'],
    powerSwap: ['🔄 Plot twist! Swapped!', 'Yoink! That square is mine now! 🔄'],
    powerShield: ['🛡️ Locked down! Can’t touch this!'],
    infinityVanish: ['♾️ Watch the fading tile closely!', 'Poof! Space just opened up!'],
    timeout: ['⚡ Too slow! Speed Blitz claims another!'],
  },
  turbo: {
    welcome: [
      'Calculators hot. Dare to beat me? 🤖',
      'Simulation loaded. Make your move ⚡',
      'Zero errors detected. Your turn!',
    ],
    playerMove: [
      'Analyzing 255,168 futures… ⚡',
      'Move logged. Counter-strategy ready.',
      'Optimal response computed.',
    ],
    aiMove: [
      'Precision placement. Your move 🤖',
      'Win probability recalculated.',
      'Try breaking through that! ⚡',
    ],
    playerWin: [
      'ERROR 404: Defeat?! Incredible! 🏆',
      'Wait… you beat Turbo?! Respect! 🤯',
      'Recalibrating circuits… Rematch NOW!',
    ],
    aiWin: [
      'Checkmate in 3×3! 🤖✨',
      'Flawless execution! Try again?',
      'Beep boop. Victory achieved!',
    ],
    draw: [
      'Impressive — you matched Turbo! 🤝',
      'A draw against Turbo is a badge of honor!',
    ],
    powerBomb: ['💣 Threat neutralized with precision.', 'Target eliminated! 💣'],
    powerSwap: ['🔄 Tactical swap executed!', 'Geometry optimized via Swap! 🔄'],
    powerShield: ['🛡️ Fortifying key node!'],
    infinityVanish: ['♾️ FIFO queue cycled. Stay sharp!', 'Oldest mark purged! ♾️'],
    timeout: ['⚡ Clock expired! Faster reflexes needed!'],
  },
};

export function getReaction(personaId, event) {
  const bank = QUIPS[personaId] || QUIPS.tricky;
  const list = bank[event] || bank.aiMove;
  return list[Math.floor(Math.random() * list.length)];
}

function getEmptyIndices(board) {
  const empty = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) empty.push(i);
  }
  return empty;
}

/**
 * Simulate placing a mark on a cloned state (supports Infinity FIFO vanishing).
 */
function simulatePlace(board, queues, player, idx, maxPieces) {
  const nextBoard = [...board];
  const nextQueues = { X: [...queues.X], O: [...queues.O] };

  if (maxPieces && nextQueues[player].length >= maxPieces) {
    const vanished = nextQueues[player].shift();
    nextBoard[vanished] = null;
  }
  nextBoard[idx] = player;
  nextQueues[player].push(idx);
  return { board: nextBoard, queues: nextQueues };
}

/**
 * Fast immediate win check for `player`.
 */
function findImmediateWin(board, queues, size, winLength, maxPieces, player) {
  const empty = getEmptyIndices(board);
  for (const idx of empty) {
    const sim = simulatePlace(board, queues, player, idx, maxPieces);
    const res = checkWinner(sim.board, size, winLength, player);
    if (res && res.winner === player) return idx;
  }
  return null;
}

/**
 * Heuristic evaluation for non-terminal states (used for 4x4 and depth-limited Infinity).
 */
function evaluateHeuristic(board, size, winLength, aiPlayer) {
  const opp = getOpponent(aiPlayer);
  const lines = getWinningLines(size, winLength);
  let score = 0;

  for (const line of lines) {
    let aiCount = 0;
    let oppCount = 0;
    for (const idx of line) {
      if (board[idx] === aiPlayer) aiCount++;
      else if (board[idx] === opp) oppCount++;
    }
    if (aiCount > 0 && oppCount > 0) continue; // blocked line
    if (aiCount > 0) score += Math.pow(6, aiCount);
    else if (oppCount > 0) score -= Math.pow(6.5, oppCount);
  }

  // Center control bonus
  if (size === 3) {
    if (board[4] === aiPlayer) score += 8;
    else if (board[4] === opp) score -= 8;
  } else if (size === 4) {
    for (const c of [5, 6, 9, 10]) {
      if (board[c] === aiPlayer) score += 6;
      else if (board[c] === opp) score -= 6;
    }
  }

  return score;
}

/**
 * Move ordering for faster alpha-beta pruning (centers & corners first).
 */
function orderMoves(empty, size) {
  if (size === 3) {
    const prio = [4, 0, 2, 6, 8, 1, 3, 5, 7];
    return empty.sort((a, b) => prio.indexOf(a) - prio.indexOf(b));
  }
  if (size === 4) {
    const prio = [5, 6, 9, 10, 0, 3, 12, 15, 1, 2, 4, 7, 8, 11, 13, 14];
    return empty.sort((a, b) => prio.indexOf(a) - prio.indexOf(b));
  }
  return empty;
}

function minimax(
  board,
  queues,
  size,
  winLength,
  maxPieces,
  turn,
  aiPlayer,
  depth,
  maxDepth,
  alpha,
  beta
) {
  const opp = getOpponent(aiPlayer);
  const winRes = checkWinner(board, size, winLength);
  if (winRes) {
    if (winRes.winner === aiPlayer) return 10000 - depth * 10;
    return -10000 + depth * 10;
  }

  const empty = getEmptyIndices(board);
  if (!maxPieces && empty.length === 0) return 0;
  if (depth >= maxDepth) {
    return evaluateHeuristic(board, size, winLength, aiPlayer);
  }

  const ordered = orderMoves(empty, size);
  const isMax = turn === aiPlayer;

  if (isMax) {
    let best = -Infinity;
    for (const idx of ordered) {
      const sim = simulatePlace(board, queues, turn, idx, maxPieces);
      const val = minimax(
        sim.board,
        sim.queues,
        size,
        winLength,
        maxPieces,
        opp,
        aiPlayer,
        depth + 1,
        maxDepth,
        alpha,
        beta
      );
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const idx of ordered) {
      const sim = simulatePlace(board, queues, turn, idx, maxPieces);
      const val = minimax(
        sim.board,
        sim.queues,
        size,
        winLength,
        maxPieces,
        aiPlayer,
        aiPlayer,
        depth + 1,
        maxDepth,
        alpha,
        beta
      );
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

/**
 * Look for an immediate winning Swap power-up move.
 */
function findWinningSwap(engine, aiPlayer) {
  if (!engine.canUsePowerUp(aiPlayer, 'swap')) return null;
  const opp = getOpponent(aiPlayer);
  const ownCells = [];
  const oppUnshielded = [];

  for (let i = 0; i < engine.board.length; i++) {
    if (engine.board[i] === aiPlayer) ownCells.push(i);
    else if (engine.board[i] === opp && !engine.isShielded(i)) oppUnshielded.push(i);
  }

  for (const ownIdx of ownCells) {
    for (const oppIdx of oppUnshielded) {
      const copy = [...engine.board];
      copy[ownIdx] = opp;
      copy[oppIdx] = aiPlayer;
      const res = checkWinner(copy, engine.size, engine.winLength, aiPlayer);
      if (res && res.winner === aiPlayer) {
        return { action: 'swap', ownIndex: ownIdx, oppIndex: oppIdx };
      }
    }
  }
  return null;
}

/**
 * Look for a smart Bomb target (when opponent has multiple immediate threats or strong center).
 */
function findSmartBomb(engine, aiPlayer) {
  if (!engine.canUsePowerUp(aiPlayer, 'bomb')) return null;
  const opp = getOpponent(aiPlayer);
  const empty = getEmptyIndices(engine.board);

  // Count how many distinct cells give opponent an immediate win
  const oppWinCells = new Set();
  for (const idx of empty) {
    const sim = simulatePlace(engine.board, engine.queues, opp, idx, engine.config.maxPieces);
    const res = checkWinner(sim.board, engine.size, engine.winLength, opp);
    if (res && res.winner === opp) oppWinCells.add(idx);
  }

  // If opponent created a fork (2+ winning threats), bomb the unshielded opponent piece that breaks the most threats!
  if (oppWinCells.size >= 2) {
    let bestTarget = null;
    let minRemainingThreats = Infinity;

    for (let i = 0; i < engine.board.length; i++) {
      if (engine.board[i] === opp && !engine.isShielded(i)) {
        const nextBoard = [...engine.board];
        nextBoard[i] = null;
        const nextQueues = {
          X: engine.queues.X.filter((q) => q !== i),
          O: engine.queues.O.filter((q) => q !== i),
        };
        let threats = 0;
        for (const eIdx of getEmptyIndices(nextBoard)) {
          const sim = simulatePlace(nextBoard, nextQueues, opp, eIdx, engine.config.maxPieces);
          const res = checkWinner(sim.board, engine.size, engine.winLength, opp);
          if (res && res.winner === opp) threats++;
        }
        if (threats < minRemainingThreats) {
          minRemainingThreats = threats;
          bestTarget = i;
        }
      }
    }

    if (bestTarget !== null) {
      return { action: 'bomb', targetIndex: bestTarget };
    }
  }

  return null;
}

/**
 * Choose the AI's next action for the given engine state and persona.
 * Returns one of:
 *   { action: 'place', index }
 *   { action: 'swap', ownIndex, oppIndex }
 *   { action: 'bomb', targetIndex }
 */
export function chooseAIMove(engine, personaId = 'tricky') {
  const aiPlayer = engine.currentPlayer;
  const opp = getOpponent(aiPlayer);
  const { size, winLength, maxPieces } = engine.config;
  const empty = getEmptyIndices(engine.board);

  if (empty.length === 0) return null;

  // 1. Check immediate regular win first
  const immediateWin = findImmediateWin(engine.board, engine.queues, size, winLength, maxPieces, aiPlayer);
  if (immediateWin !== null) {
    if (personaId !== 'chill' || Math.random() < 0.65) {
      return { action: 'place', index: immediateWin };
    }
  }

  // 2. Check winning Swap power-up (for Tricky & Turbo)
  if (personaId !== 'chill') {
    const winSwap = findWinningSwap(engine, aiPlayer);
    if (winSwap) return winSwap;
  }

  // 3. Sunny (Chill): playful mix of random and occasional blocks
  if (personaId === 'chill') {
    const blockMove = findImmediateWin(engine.board, engine.queues, size, winLength, maxPieces, opp);
    if (blockMove !== null && Math.random() < 0.45) {
      return { action: 'place', index: blockMove };
    }
    const randomIdx = empty[Math.floor(Math.random() * empty.length)];
    return { action: 'place', index: randomIdx };
  }

  // 4. Smart Bomb if opponent set up a fork (unblockable double threat)
  const smartBomb = findSmartBomb(engine, aiPlayer);
  if (smartBomb && (personaId === 'turbo' || Math.random() < 0.75)) {
    return smartBomb;
  }

  // 5. Block immediate threat
  const immediateBlock = findImmediateWin(engine.board, engine.queues, size, winLength, maxPieces, opp);
  if (immediateBlock !== null && personaId === 'tricky') {
    return { action: 'place', index: immediateBlock };
  }

  // 6. Tricky: occasionally picks a fun tactical move (20% variety so games stay fresh)
  if (personaId === 'tricky' && Math.random() < 0.22) {
    const ordered = orderMoves([...empty], size);
    const topPool = ordered.slice(0, Math.min(3, ordered.length));
    return { action: 'place', index: topPool[Math.floor(Math.random() * topPool.length)] };
  }

  // 7. Opening speedup on empty board
  if (engine.moveCount === 0) {
    const openings = size === 3 ? [4, 0, 2, 6, 8] : [5, 6, 9, 10];
    return { action: 'place', index: openings[Math.floor(Math.random() * openings.length)] };
  }

  // 8. Minimax with alpha-beta pruning
  let maxDepth;
  if (size === 3 && !maxPieces) {
    maxDepth = 9; // exact full-tree solve for 3x3 Classic / Blitz
  } else if (size === 3 && maxPieces) {
    maxDepth = personaId === 'turbo' ? 6 : 4; // Infinity FIFO search
  } else {
    maxDepth = personaId === 'turbo' ? 4 : 3; // Mega 4x4 alpha-beta
  }

  const ordered = orderMoves([...empty], size);
  let bestScore = -Infinity;
  let bestMoves = [];

  for (const idx of ordered) {
    const sim = simulatePlace(engine.board, engine.queues, aiPlayer, idx, maxPieces);
    const score = minimax(
      sim.board,
      sim.queues,
      size,
      winLength,
      maxPieces,
      opp,
      aiPlayer,
      1,
      maxDepth,
      -Infinity,
      Infinity
    );

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  // Pick randomly among equally optimal moves so Turbo isn't robotic
  const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)];
  return { action: 'place', index: chosen };
}
