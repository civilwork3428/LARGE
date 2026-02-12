
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createRoot } from 'react-dom/client';

// --- 遊戲常數與設定 ---
const COLORS = {
  RED: { id: 'RED', emoji: '🟥', hex: '#ef4444', bg: 'bg-red-500', shadow: 'shadow-red-900/50' },
  BLUE: { id: 'BLUE', emoji: '🟦', hex: '#3b82f6', bg: 'bg-blue-500', shadow: 'shadow-blue-900/50' },
  YELLOW: { id: 'YELLOW', emoji: '🟨', hex: '#eab308', bg: 'bg-yellow-500', shadow: 'shadow-yellow-900/50' },
};

const TOTAL_QUESTIONS = 20;
const GAME_TIME_LIMIT = 60;

type GameStatus = 'START' | 'PLAYING' | 'FEEDBACK' | 'LEVEL_UP' | 'GAMEOVER' | 'FINISHED';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  color: string; alpha: number; life: number;
}

const SquareGame: React.FC = () => {
  // 遊戲狀態
  const [status, setStatus] = useState<GameStatus>('START');
  const [level, setLevel] = useState(1);
  const [question, setQuestion] = useState(1);
  const [grid, setGrid] = useState<string[]>([]); // 存放顏色 ID: 'RED', 'BLUE', 'YELLOW'
  const [gridSize, setGridSize] = useState(4);
  const [timer, setTimer] = useState(GAME_TIME_LIMIT);
  const [nickname, setNickname] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const [correctColorId, setCorrectColorId] = useState('');
  const [finalTime, setFinalTime] = useState(0);

  // 猴子機制狀態
  const [showMonkey, setShowMonkey] = useState(false);
  const [monkeyStoleTime, setMonkeyStoleTime] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);

  // --- 聲音特效 ---
  const playSound = (freq: number, type: OscillatorType = 'sine', dur = 0.2) => {
    try {
      if (!audioCtx.current) audioCtx.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      const ctx = audioCtx.current;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(10, ctx.currentTime + dur);
      g.gain.setValueAtTime(0.1, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0, ctx.currentTime + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch (e) {}
  };

  // --- 粒子系統 ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    const update = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.current.length - 1; i >= 0; i--) {
        const p = particles.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.1; // 重力
        p.life -= 0.02;
        p.alpha = p.life;
        if (p.life <= 0) {
          particles.current.splice(i, 1);
        } else {
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, 10, 10);
        }
      }
      animId = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(animId);
  }, []);

  const triggerExplosion = (colorId: string) => {
    const hex = (COLORS as any)[colorId].hex;
    for (let i = 0; i < 40; i++) {
      particles.current.push({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        vx: (Math.random() - 0.5) * 15,
        vy: (Math.random() - 0.5) * 15,
        color: hex,
        alpha: 1,
        life: 1
      });
    }
  };

  // --- 題目生成邏輯 ---
  const generateGrid = useCallback((lvl: number) => {
    let items: string[] = [];
    let winnerId: string = '';

    if (lvl === 1) {
      setGridSize(4);
      const isRedWin = Math.random() > 0.5;
      winnerId = isRedWin ? 'RED' : 'BLUE';
      const redCount = isRedWin ? 9 : 7;
      const blueCount = isRedWin ? 7 : 9;
      items = [...Array(redCount).fill('RED'), ...Array(blueCount).fill('BLUE')];
    } else if (lvl === 2) {
      setGridSize(5);
      const isRedWin = Math.random() > 0.5;
      winnerId = isRedWin ? 'RED' : 'BLUE';
      const redCount = isRedWin ? 13 : 12;
      const blueCount = isRedWin ? 12 : 13;
      items = [...Array(redCount).fill('RED'), ...Array(blueCount).fill('BLUE')];
    } else if (lvl === 3) {
      setGridSize(5);
      const rand = Math.floor(Math.random() * 3);
      const counts = [8, 8, 8];
      counts[rand] = 9;
      const ids = ['RED', 'BLUE', 'YELLOW'];
      winnerId = ids[rand];
      items = [
        ...Array(counts[0]).fill('RED'),
        ...Array(counts[1]).fill('BLUE'),
        ...Array(counts[2]).fill('YELLOW')
      ];
    } else if (lvl === 4) {
      setGridSize(6);
      const ids = ['RED', 'BLUE', 'YELLOW'];
      const counts = [13, 12, 11].sort(() => Math.random() - 0.5);
      const maxVal = Math.max(...counts);
      winnerId = ids[counts.indexOf(maxVal)];
      items = [
        ...Array(counts[0]).fill('RED'),
        ...Array(counts[1]).fill('BLUE'),
        ...Array(counts[2]).fill('YELLOW')
      ];
    }

    setCorrectColorId(winnerId);
    setGrid(items.sort(() => Math.random() - 0.5));
  }, []);

  // --- 猴子干擾邏輯 ---
  const triggerMonkeyPenalty = () => {
    setShowMonkey(true);
    setMonkeyStoleTime(true);
    setTimer(prev => Math.max(0, prev - 1));
    playSound(150, 'sawtooth', 0.3);
    
    setTimeout(() => {
      setShowMonkey(false);
      setMonkeyStoleTime(false);
    }, 1500);
  };

  // --- 遊戲流程控制 ---
  const startGame = () => {
    setNickname('');
    setQuestion(1);
    setLevel(1);
    setTimer(GAME_TIME_LIMIT);
    setStatus('PLAYING');
    setFinalTime(0);
    generateGrid(1);
  };

  useEffect(() => {
    if (status === 'PLAYING') {
      timerRef.current = window.setInterval(() => {
        setTimer(prev => {
          if (prev <= 1) {
            setStatus('GAMEOVER');
            if (timerRef.current) clearInterval(timerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [status]);

  const handleChoice = (colorId: string) => {
    if (status !== 'PLAYING') return;

    if (colorId === correctColorId) {
      triggerExplosion(colorId);
      playSound(600, 'sine', 0.2);
      
      const nextQuestion = question + 1;

      if (nextQuestion > TOTAL_QUESTIONS) {
        setFinalTime(GAME_TIME_LIMIT - timer);
        setStatus('FINISHED');
        return;
      }

      setQuestion(nextQuestion);
      
      let nextLevel = level;
      if (nextQuestion === 6) nextLevel = 2;
      else if (nextQuestion === 11) nextLevel = 3;
      else if (nextQuestion === 16) nextLevel = 4;

      if (nextLevel !== level) {
        setLevel(nextLevel);
        setStatus('LEVEL_UP');
        setTimeout(() => {
          setStatus('PLAYING');
          generateGrid(nextLevel);
        }, 1500);
      } else {
        generateGrid(level);
      }
    } else {
      setIsWrong(true);
      triggerMonkeyPenalty();
      playSound(200, 'square', 0.4);
      setTimeout(() => setIsWrong(false), 800);
    }
  };

  const exportJpg = (isSuccess: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 背景
    ctx.fillStyle = isSuccess ? '#1e1b4b' : '#312e81'; // 失敗用稍微淡一點的深藍
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 邊框
    ctx.strokeStyle = isSuccess ? '#fbbf24' : '#94a3b8';
    ctx.lineWidth = 20;
    ctx.strokeRect(10, 10, 580, 780);

    // 標題
    ctx.fillStyle = isSuccess ? '#fbbf24' : '#cbd5e1';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isSuccess ? '數大美 - 榮耀證書' : '數大美 - 殘念證書', 300, 120);

    // 內容
    ctx.fillStyle = 'white';
    ctx.font = '24px sans-serif';
    ctx.fillText(`挑戰者：${nickname || '匿名玩家'}`, 300, 220);
    
    if (isSuccess) {
      ctx.font = 'bold 32px sans-serif';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('全數通關！', 300, 300);
      ctx.font = '24px sans-serif';
      ctx.fillStyle = 'white';
      ctx.fillText(`完成題數：${TOTAL_QUESTIONS} 題`, 300, 360);
      ctx.fillText(`通關秒數：${finalTime} 秒`, 300, 420);
    } else {
      ctx.font = 'bold 32px sans-serif';
      ctx.fillStyle = '#f87171';
      ctx.fillText('遺憾！時間已用罄', 300, 300);
      ctx.font = '24px sans-serif';
      ctx.fillStyle = 'white';
      ctx.fillText(`最終進度：第 ${question} 題`, 300, 360);
      ctx.fillText(`挑戰成績：未完成`, 300, 420);
    }

    // 裝飾 Emoji
    ctx.font = '100px sans-serif';
    ctx.fillText(isSuccess ? '🏆' : '🙊', 300, 580);

    // 版權
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('國土永續 2026年版', 300, 740);
    ctx.fillText('僅供公益宣導與教育使用，未經授權不得商業轉售。', 300, 770);

    const link = document.createElement('a');
    link.download = `數大美_${isSuccess ? '通關' : '殘念'}_${nickname || '玩家'}.jpg`;
    link.href = canvas.toDataURL('image/jpeg', 0.8);
    link.click();
  };

  return (
    <div className="min-h-screen bg-indigo-950 text-white flex flex-col items-center justify-center p-4 font-sans select-none overflow-hidden relative">
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-50" width={window.innerWidth} height={window.innerHeight} />

      {showMonkey && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[100] animate-monkey-peek">
          <div className="text-9xl relative">
            🐒
            <div className="absolute -top-10 -right-10 bg-red-600 text-white text-3xl font-black p-2 rounded-full border-4 border-white animate-bounce shadow-xl">
              -1s!
            </div>
          </div>
        </div>
      )}

      {status === 'PLAYING' && (
        <div className="absolute top-8 w-full flex flex-col items-center gap-2 px-8">
          <div className="flex justify-between w-full max-w-md relative">
            <span className="text-yellow-400 font-black text-xl italic">數大美 - Level {level}</span>
            <div className="flex items-center gap-2">
              <span className={`text-2xl font-black transition-all ${timer < 10 ? 'text-red-500 animate-pulse' : 'text-white'} ${monkeyStoleTime ? 'scale-150 text-red-600' : ''}`}>
                ⏱ {timer}s
              </span>
              {monkeyStoleTime && (
                <span className="absolute -right-12 top-0 text-red-500 font-black animate-ping">-1</span>
              )}
            </div>
          </div>
          <div className="w-full max-w-md bg-indigo-900 h-4 rounded-full overflow-hidden border border-indigo-700">
            <div 
              className="h-full bg-yellow-400 transition-all duration-300" 
              style={{ width: `${(question / TOTAL_QUESTIONS) * 100}%` }} 
            />
          </div>
          <span className="text-sm font-bold text-indigo-300">進度: {question} / {TOTAL_QUESTIONS}</span>
        </div>
      )}

      {status === 'START' && (
        <div className="flex flex-col items-center text-center gap-8 animate-in fade-in zoom-in duration-500">
          <h1 className="text-6xl font-black text-yellow-400 italic drop-shadow-[0_5px_0_rgba(0,0,0,0.5)]">數大美</h1>
          <p className="text-lg text-indigo-200 font-medium px-4">快速判斷哪種顏色的方塊比較多！<br/>挑戰 20 題，看你的眼力有多快。答錯猴子會偷時間喔！</p>
          <button 
            onClick={startGame}
            className="px-12 py-5 bg-yellow-500 hover:bg-yellow-400 text-indigo-950 text-3xl font-black rounded-full shadow-[0_8px_0_#b45309] active:translate-y-1 active:shadow-none transition-all"
          >
            開始挑戰 🚀
          </button>
        </div>
      )}

      {status === 'LEVEL_UP' && (
        <div className="flex flex-col items-center animate-bounce">
          <div className="text-8xl mb-4">✨</div>
          <h2 className="text-5xl font-black text-yellow-400 italic">難度升級！</h2>
          <p className="text-2xl font-bold mt-2">進入等級 {level}</p>
        </div>
      )}

      {(status === 'PLAYING' || status === 'FEEDBACK') && (
        <div className="flex flex-col items-center gap-8 w-full">
          <div className={`h-20 flex items-center justify-center transition-transform duration-300 ${isWrong ? 'scale-150' : 'scale-0'}`}>
            <span className="text-8xl">🙊</span>
          </div>

          <div 
            className={`grid gap-1.5 bg-indigo-900/40 p-3 rounded-3xl border-4 border-indigo-800 shadow-2xl transition-all duration-300 ${showMonkey ? 'blur-sm grayscale opacity-50' : ''}`}
            style={{ 
              gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
              width: 'min(90vw, 420px)',
              height: 'min(90vw, 420px)'
            }}
          >
            {grid.map((colorId, idx) => {
              const colorInfo = (COLORS as any)[colorId];
              return (
                <div 
                  key={idx}
                  onClick={() => handleChoice(colorId)}
                  className={`w-full h-full cursor-pointer hover:brightness-110 active:scale-95 transition-all rounded-lg sm:rounded-xl shadow-inner border border-white/10 ${colorInfo.bg} ${colorInfo.shadow}`}
                />
              );
            })}
          </div>

          <p className="text-indigo-300 font-bold italic animate-pulse">點選數量最多的顏色區域！</p>
        </div>
      )}

      {status === 'GAMEOVER' && (
        <div className="flex flex-col items-center text-center gap-6 animate-in fade-in duration-500 w-full max-w-sm">
          <div className="text-8xl">⏰</div>
          <h2 className="text-5xl font-black text-red-500 italic">時間到！</h2>
          <div className="bg-indigo-900/80 p-8 rounded-3xl border-2 border-red-500/30 w-full shadow-2xl space-y-4">
            <p className="text-lg text-indigo-200">差一點就成功了！<br/>你挑戰到了第 {question} 題。</p>
             <div className="flex flex-col gap-2">
               <input 
                 type="text" 
                 placeholder="輸入你的暱稱 (選填)" 
                 value={nickname}
                 onChange={(e) => setNickname(e.target.value)}
                 className="w-full px-4 py-3 bg-indigo-950 border border-indigo-700 rounded-xl text-center focus:outline-none focus:border-red-500 text-white"
               />
               <button onClick={() => exportJpg(false)} className="w-full py-4 bg-indigo-500 text-white font-black rounded-xl hover:bg-indigo-400 transition-all shadow-lg">導出殘念證書 .JPG 🖼️</button>
             </div>
          </div>
          <button onClick={startGame} className="px-10 py-4 bg-yellow-500 text-indigo-950 font-black rounded-full hover:bg-yellow-400 shadow-lg">再試一次 🔄</button>
        </div>
      )}

      {status === 'FINISHED' && (
        <div className="flex flex-col items-center text-center gap-6 w-full max-w-sm animate-in zoom-in duration-500">
          <div className="text-8xl">🏆</div>
          <h2 className="text-5xl font-black text-yellow-400 italic">挑戰成功！</h2>
          <div className="bg-indigo-900/80 p-8 rounded-3xl border-2 border-yellow-500/30 w-full shadow-2xl space-y-4">
             <div>
               <p className="text-indigo-400 text-sm font-bold uppercase tracking-widest">通關秒數</p>
               <p className="text-6xl font-black text-white">{finalTime} <span className="text-2xl">秒</span></p>
             </div>
             <div className="flex flex-col gap-2">
               <input 
                 type="text" 
                 placeholder="輸入你的暱稱 (選填)" 
                 value={nickname}
                 onChange={(e) => setNickname(e.target.value)}
                 className="w-full px-4 py-3 bg-indigo-950 border border-indigo-700 rounded-xl text-center focus:outline-none focus:border-yellow-500 text-white"
               />
               <button onClick={() => exportJpg(true)} className="w-full py-4 bg-yellow-500 text-indigo-950 font-black rounded-xl hover:bg-yellow-400 transition-all shadow-lg">導出榮耀證書 .JPG 🖼️</button>
             </div>
          </div>
          <button onClick={startGame} className="text-indigo-300 font-bold hover:text-white underline underline-offset-4">回主畫面</button>
        </div>
      )}

      <footer className="absolute bottom-4 text-center px-4">
        <div className="text-[10px] text-indigo-400/60 leading-tight">
          國土永續 2026年版<br/>
          僅供公益宣導與教育使用，未經授權不得商業轉售。
        </div>
      </footer>

      <style>{`
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes zoom-in { from { transform: scale(0.9); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        .animate-in { animation-fill-mode: forwards; }

        @keyframes monkey-peek {
          0% { transform: translate(-50%, 200%) rotate(0deg) scale(0.5); opacity: 0; }
          20% { transform: translate(-50%, -50%) rotate(-10deg) scale(1.2); opacity: 1; }
          40% { transform: translate(-50%, -50%) rotate(10deg) scale(1.1); opacity: 1; }
          60% { transform: translate(-50%, -50%) rotate(-5deg) scale(1.1); opacity: 1; }
          80% { transform: translate(-50%, -50%) rotate(0deg) scale(1); opacity: 1; }
          100% { transform: translate(-50%, -200%) rotate(20deg) scale(0.8); opacity: 0; }
        }
        .animate-monkey-peek { animation: monkey-peek 1.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
      `}</style>
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<SquareGame />);
}
