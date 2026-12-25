import test from 'node:test';
import assert from 'node:assert/strict';
import { TicTacPopEngine, checkWinner, getWinningLines } from '../js/engine.js';
import { chooseAIMove } from '../js/ai.js';

test('getWinningLines returns 8 lines for 3x3 and 10 lines for 4x4', () => {
  assert.equal(getWinningLines(3, 3).length, 8);
  assert.equal(getWinningLines(4, 4).length, 10);
});

test('Classic mode detects row win and rejects moves after game over', () => {
  const g = new TicTacPopEngine({ mode: 'classic' });
  assert.equal(g.placeMark(0).ok, true); // X
  assert.equal(g.placeMark(3).ok, true); // O
  assert.equal(g.placeMark(1).ok, true); // X
  assert.equal(g.placeMark(4).ok, true); // O
  const winRes = g.placeMark(2); // X wins top row
  assert.equal(winRes.ok, true);
  assert.equal(winRes.winner, 'X');
  assert.deepEqual(winRes.winLine, [0, 1, 2]);
  assert.equal(g.placeMark(5).ok, false);
});

test('Classic mode detects draw on full board with no winner', () => {
  const g = new TicTacPopEngine({ mode: 'classic', powerUpsEnabled: false });
  // X O X / X O O / O X X
  const moves = [0, 1, 2, 4, 3, 5, 7, 6, 8];
  for (const m of moves) {
    assert.equal(g.placeMark(m).ok, true);
  }
  assert.equal(g.winner, 'draw');
});

test('Infinity mode enforces max 3 pieces per player and vanishes oldest mark', () => {
  const g = new TicTacPopEngine({ mode: 'infinity', powerUpsEnabled: false });
  g.placeMark(0); // X: [0]
  g.placeMark(1); // O: [1]
  g.placeMark(4); // X: [0,4]
  g.placeMark(2); // O: [1,2]
  g.placeMark(6); // X: [0,4,6] (no win yet)
  g.placeMark(3); // O: [1,2,3]

  // X now has 3 marks -> oldest (0) should be expiring
  assert.equal(g.getExpiringIndex('X'), 0);

  // X places 4th mark at 7 -> 0 vanishes!
  const res = g.placeMark(7);
  assert.equal(res.ok, true);
  assert.equal(res.vanishedIndex, 0);
  assert.equal(g.board[0], null);
  assert.equal(g.board[7], 'X');
  assert.deepEqual(g.queues.X, [4, 6, 7]);
});

test('Mega 4x4 mode requires 4 in a row to win', () => {
  const g = new TicTacPopEngine({ mode: 'mega', powerUpsEnabled: false });
  g.placeMark(0); // X
  g.placeMark(1); // O
  g.placeMark(5); // X
  g.placeMark(2); // O
  g.placeMark(10); // X (3 in a diag — not a win yet)
  assert.equal(g.winner, null);
  g.placeMark(3); // O
  const res = g.placeMark(15); // X completes 4-diagonal [0,5,10,15]
  assert.equal(res.winner, 'X');
  assert.deepEqual(res.winLine, [0, 5, 10, 15]);
});

test('Power-Ups: Shield is bonus action and blocks Bomb & Swap; Bomb removes mark; Swap can win', () => {
  const g = new TicTacPopEngine({ mode: 'classic', powerUpsEnabled: true });
  g.placeMark(0); // X at 0
  g.placeMark(4); // O at 4
  g.placeMark(1); // X at 1
  g.placeMark(2); // O at 2

  // X shields 0 (bonus action: still X's turn!)
  const shieldRes = g.useShield(0);
  assert.equal(shieldRes.ok, true);
  assert.equal(g.currentPlayer, 'X');
  assert.equal(g.isShielded(0), true);

  // X places at 6 to pass turn to O
  g.placeMark(6); // X at 6; now O's turn

  // O cannot bomb shielded cell 0
  assert.equal(g.useBomb(0).ok, false);
  // O can bomb unshielded cell 6
  const bombRes = g.useBomb(6);
  assert.equal(bombRes.ok, true);
  assert.equal(g.board[6], null);
  assert.equal(g.currentPlayer, 'X');

  // Now X has [0, 1] and O has [2, 4]. X places at 8? Better: X swaps 0 with 4? No, if X places at 7 first:
  g.placeMark(7); // X at 7 -> X has 0, 1, 7; O has 2, 4
  g.placeMark(8); // O at 8
  // X swaps 7 with O's 2 -> X gets [0, 1, 2] and wins immediately!
  const swapRes = g.useSwap(7, 2);
  assert.equal(swapRes.ok, true);
  assert.equal(swapRes.winner, 'X');
  assert.deepEqual(swapRes.winLine, [0, 1, 2]);
});

test('Speed Blitz timeout awards win to opponent', () => {
  const g = new TicTacPopEngine({ mode: 'blitz' });
  g.placeMark(4); // X moves, now O's turn
  const t = g.timeoutCurrentPlayer();
  assert.equal(t.ok, true);
  assert.equal(g.winner, 'X');
  assert.equal(g.winReason, 'timeout');
});

test('Undo restores previous board state cleanly', () => {
  const g = new TicTacPopEngine({ mode: 'classic' });
  g.placeMark(4);
  g.placeMark(0);
  assert.equal(g.undo(2), true);
  assert.equal(g.moveCount, 0);
  assert.equal(g.board[4], null);
  assert.equal(g.board[0], null);
  assert.equal(g.currentPlayer, 'X');
});

test('Turbo AI takes immediate winning move and blocks opponent threats', () => {
  const g = new TicTacPopEngine({ mode: 'classic', powerUpsEnabled: false });
  // X at 0, 1 -> O must block at 2
  g.placeMark(0); // X
  g.placeMark(4); // O
  g.placeMark(1); // X
  const move = chooseAIMove(g, 'turbo');
  assert.deepEqual(move, { action: 'place', index: 2 });

  // Give O a winning line at 4, 2 -> wait let's set up O at 3, 4 and X at 0, 8
  const g2 = new TicTacPopEngine({ mode: 'classic', powerUpsEnabled: false });
  g2.placeMark(0); // X
  g2.placeMark(3); // O
  g2.placeMark(8); // X
  g2.placeMark(4); // O
  g2.placeMark(7); // X
  const winMove = chooseAIMove(g2, 'turbo');
  assert.deepEqual(winMove, { action: 'place', index: 5 });
});

test('Turbo AI is never defeated by optimal or greedy opponent on Classic 3x3 (no power-ups)', () => {
  // Play all 9 possible opening moves by X against Turbo O
  for (let opening = 0; opening < 9; opening++) {
    const g = new TicTacPopEngine({ mode: 'classic', powerUpsEnabled: false });
    g.placeMark(opening);
    while (!g.winner) {
      const m = chooseAIMove(g, 'turbo');
      assert.equal(m.action, 'place');
      g.placeMark(m.index);
    }
    // Against itself playing optimal minimax, X should never beat O on 3x3
    assert.notEqual(g.winner, 'X', `Turbo O lost against opening ${opening}`);
  }
});
