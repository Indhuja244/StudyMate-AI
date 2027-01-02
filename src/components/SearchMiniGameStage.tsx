import { memo, useEffect, useId, useRef } from 'react';

interface SearchMiniGameStageProps {
  isFocused: boolean;
  hasValue: boolean;
  hasRightButton?: boolean;
  rightReservePx?: number;
  variant?: 'search' | 'composer';
  isLongInput?: boolean;
}

interface RunnerState {
  x: number;
  dir: 1 | -1;
  speed: number;
  y: number;
  vy: number;
  jumpTimer: number;
  pauseTimer: number;
  dockSide: 'left' | 'right';
  dockOffset: number;
  lastTransform: string;
  lastDocked: string;
  lastJumping: string;
  lastFlip: number;
  lastShadowScale: string;
  lastShadowOpacity: string;
}

export const SearchMiniGameStage = memo(function SearchMiniGameStage({
  isFocused,
  hasValue,
  hasRightButton = true,
  rightReservePx,
  variant = 'search',
  isLongInput = false,
}: SearchMiniGameStageProps) {
  const uid = useId().replace(/:/g, '');
  const stageRef = useRef<HTMLDivElement>(null);
  const carrierRefs = useRef<Array<HTMLDivElement | null>>([]);
  const flipRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shadowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const wakeRef = useRef<(() => void) | null>(null);

  const resolvedRightReserve =
    typeof rightReservePx === 'number'
      ? rightReservePx
      : hasRightButton
      ? 62
      : 34;

  const modeRef = useRef({
    isFocused,
    hasValue,
    resolvedRightReserve,
    variant,
    isLongInput,
  });

  modeRef.current = {
    isFocused,
    hasValue,
    resolvedRightReserve,
    variant,
    isLongInput,
  };

  useEffect(() => {
    wakeRef.current?.();
  }, [isFocused, hasValue, isLongInput]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let cachedStageWidth = Math.max(240, stageEl.clientWidth || 440);
    const runners: RunnerState[] = [
      {
        x: Math.round(cachedStageWidth * 0.2),
        dir: 1,
        speed: 44,
        y: 0,
        vy: 0,
        jumpTimer: 1.9,
        pauseTimer: 0,
        dockSide: variant === 'composer' ? 'right' : 'left',
        dockOffset: variant === 'composer' ? resolvedRightReserve + 44 : 10,
        lastTransform: '',
        lastDocked: '',
        lastJumping: '',
        lastFlip: 0,
        lastShadowScale: '',
        lastShadowOpacity: '',
      },
      {
        x: Math.round(cachedStageWidth * 0.52),
        dir: -1,
        speed: 58,
        y: 0,
        vy: 0,
        jumpTimer: 1.1,
        pauseTimer: 0,
        dockSide: 'right',
        dockOffset: resolvedRightReserve,
        lastTransform: '',
        lastDocked: '',
        lastJumping: '',
        lastFlip: 0,
        lastShadowScale: '',
        lastShadowOpacity: '',
      },
      {
        x: Math.round(cachedStageWidth * 0.74),
        dir: -1,
        speed: 36,
        y: 0,
        vy: 0,
        jumpTimer: 2.8,
        pauseTimer: 0,
        dockSide: 'right',
        dockOffset: resolvedRightReserve + 22,
        lastTransform: '',
        lastDocked: '',
        lastJumping: '',
        lastFlip: 0,
        lastShadowScale: '',
        lastShadowOpacity: '',
      },
    ];

    const applyTransforms = (dockedArr: boolean[]) => {
      for (let i = 0; i < runners.length; i++) {
        const r = runners[i];
        const carrier = carrierRefs.current[i];
        const flip = flipRefs.current[i];
        const shadow = shadowRefs.current[i];

        if (carrier) {
          const nextTransform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(
            1
          )}px, 0)`;
          if (r.lastTransform !== nextTransform) {
            r.lastTransform = nextTransform;
            carrier.style.transform = nextTransform;
          }
          const nextDocked = dockedArr[i] ? 'true' : 'false';
          if (r.lastDocked !== nextDocked) {
            r.lastDocked = nextDocked;
            carrier.dataset.docked = nextDocked;
          }
          const nextJumping = r.y < -1.5 ? 'true' : 'false';
          if (r.lastJumping !== nextJumping) {
            r.lastJumping = nextJumping;
            carrier.dataset.jumping = nextJumping;
          }
        }
        if (flip && r.lastFlip !== r.dir) {
          r.lastFlip = r.dir;
          flip.style.transform = `scaleX(${r.dir})`;
        }
        if (shadow) {
          const scale = Math.max(0.55, 1 + r.y / 28).toFixed(2);
          const opacity = Math.max(0.22, 0.58 + r.y / 32).toFixed(2);
          if (r.lastShadowScale !== scale) {
            r.lastShadowScale = scale;
            shadow.style.transform = `scaleX(${scale})`;
          }
          if (r.lastShadowOpacity !== opacity) {
            r.lastShadowOpacity = opacity;
            shadow.style.opacity = opacity;
          }
        }
      }
    };

    if (prefersReducedMotion) {
      applyTransforms([true, true, true]);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let isViewportVisible = true;
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !isViewportVisible || document.hidden) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const stageW = cachedStageWidth;
      const {
        isFocused: focused,
        hasValue: typing,
        resolvedRightReserve: reserveR,
        variant: currentVariant,
        isLongInput: longMsg,
      } = modeRef.current;

      if (longMsg) return;

      const calmMode = focused || typing;
      const minX = 14;
      const maxX = Math.max(minX + 36, stageW - reserveR);
      const dockedArr = [false, false, false];
      let allSettled = calmMode;

      for (let i = 0; i < runners.length; i++) {
        const r = runners[i];

        if (calmMode) {
          let targetX: number;
          if (currentVariant === 'composer') {
            // In chat composer mode, dock cleanly in the empty right corner beside action buttons
            targetX = Math.max(minX, stageW - reserveR - i * 22);
          } else {
            targetX =
              r.dockSide === 'left'
                ? r.dockOffset
                : Math.max(minX, stageW - reserveR - (i === 2 ? 22 : 0));
          }

          const diff = targetX - r.x;
          if (Math.abs(diff) > 1.2) {
            r.dir = diff >= 0 ? 1 : -1;
            r.x += diff * Math.min(1, dt * 6.5);
            allSettled = false;
          } else {
            r.x = targetX;
            r.dir =
              currentVariant === 'composer'
                ? -1
                : r.dockSide === 'left'
                ? 1
                : -1;
            dockedArr[i] = true;
          }

          // Settle any mid-air jump cleanly onto the bottom platform
          if (r.y < 0 || r.vy !== 0) {
            allSettled = false;
            r.vy += 420 * dt;
            r.y += r.vy * dt;
            if (r.y >= 0) {
              r.y = 0;
              r.vy = 0;
            }
          }
        } else {
          allSettled = false;
          // Normal playful patrol across the miniature platform
          if (r.pauseTimer > 0) {
            r.pauseTimer -= dt;
            dockedArr[i] = true;
          } else {
            r.x += r.dir * r.speed * dt;
            if (r.x >= maxX) {
              r.x = maxX;
              r.dir = -1;
              r.pauseTimer = 0.16;
            } else if (r.x <= minX) {
              r.x = minX;
              r.dir = 1;
              r.pauseTimer = 0.16;
            } else if (Math.random() < 0.002) {
              r.dir = r.dir === 1 ? -1 : 1;
              r.pauseTimer = 0.24;
            }
          }

          // Occasional cute hop / jump
          r.jumpTimer -= dt;
          if (r.jumpTimer <= 0 && r.y === 0) {
            r.vy = i === 1 ? -112 : -94;
            r.jumpTimer = 2.0 + Math.random() * 2.5;
          }

          if (r.y < 0 || r.vy !== 0) {
            r.vy += 380 * dt;
            r.y += r.vy * dt;
            if (r.y >= 0) {
              r.y = 0;
              r.vy = 0;
            }
          }
        }
      }

      applyTransforms(dockedArr);
      if (!allSettled) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (disposed || rafId !== 0 || !isViewportVisible || document.hidden) return;
      if (modeRef.current.isLongInput) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    wakeRef.current = scheduleTick;

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width;
        if (typeof w === 'number' && w > 0) {
          cachedStageWidth = Math.max(220, Math.round(w));
          scheduleTick();
        }
      });
      resizeObserver.observe(stageEl);
    }

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          isViewportVisible = entries[0]?.isIntersecting ?? true;
          if (isViewportVisible) {
            scheduleTick();
          } else if (rafId !== 0) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        { threshold: 0 }
      );
      intersectionObserver.observe(stageEl);
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        scheduleTick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    scheduleTick();
    return () => {
      disposed = true;
      wakeRef.current = null;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [resolvedRightReserve, variant]);

  const pipBodyGradId = `pipBody-${uid}`;
  const pipGoldGradId = `pipGold-${uid}`;
  const mochiGradId = `mochi-${uid}`;
  const foxGradId = `fox-${uid}`;

  const stageOpacityClass = isLongInput
    ? 'opacity-0'
    : isFocused || hasValue
    ? 'opacity-35'
    : 'opacity-100';

  return (
    <div
      ref={stageRef}
      aria-hidden="true"
      className={`studymate-minigame-stage pointer-events-none select-none ${stageOpacityClass}`}
    >
      {/* Miniature glowing champagne-gold platform track */}
      <div className="studymate-minigame-platform" />

      {/* Character 1: Pip — Crimson & Champagne-Gold Pocket Bot */}
      <div
        ref={(el) => {
          carrierRefs.current[0] = el;
        }}
        className="studymate-minigame-carrier"
      >
        <div
          ref={(el) => {
            shadowRefs.current[0] = el;
          }}
          className="studymate-char-shadow"
        />
        <div
          ref={(el) => {
            flipRefs.current[0] = el;
          }}
          className="studymate-minigame-flip"
        >
          <div className="studymate-char-stride studymate-char-stride-1">
            <svg
              viewBox="0 0 28 28"
              className="w-[21px] h-[21px] overflow-visible drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
            >
              <defs>
                <radialGradient id={pipBodyGradId} cx="35%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#FF7E9D" />
                  <stop offset="52%" stopColor="#B82348" />
                  <stop offset="100%" stopColor="#570B20" />
                </radialGradient>
                <linearGradient id={pipGoldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFF1D8" />
                  <stop offset="100%" stopColor="#D69E60" />
                </linearGradient>
              </defs>
              <line x1="14" y1="5.5" x2="14" y2="2" stroke="#F2D2A9" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="14" cy="1.8" r="1.7" fill={`url(#${pipGoldGradId})`} />
              <rect x="8.5" y="21.5" width="4.2" height="4.2" rx="2.1" fill="#8C1736" className="char-leg-b" />
              <rect x="6" y="5.5" width="16" height="16.5" rx="7.5" fill={`url(#${pipBodyGradId})`} stroke="#F2D2A9" strokeWidth="0.9" />
              <ellipse cx="10.8" cy="8.5" rx="3.2" ry="1.4" fill="rgba(255,255,255,0.34)" transform="rotate(-18 10.8 8.5)" />
              <rect x="8.4" y="9.2" width="12.2" height="6.2" rx="3.1" fill="#1F0712" stroke="#F2D2A9" strokeWidth="0.65" />
              <circle cx="12.4" cy="12.3" r="1.3" fill="#FFE7BA" />
              <circle cx="17.2" cy="12.3" r="1.3" fill="#FFE7BA" />
              <rect x="4.4" y="14.2" width="3" height="4.8" rx="1.5" fill={`url(#${pipGoldGradId})`} className="char-arm-swing" />
              <rect x="14.5" y="21.5" width="4.5" height="4.2" rx="2.1" fill={`url(#${pipGoldGradId})`} className="char-leg-a" />
            </svg>
          </div>
        </div>
      </div>

      {/* Character 2: Mochi — Champagne-Gold Scholar Buddy */}
      <div
        ref={(el) => {
          carrierRefs.current[1] = el;
        }}
        className="studymate-minigame-carrier"
      >
        <div
          ref={(el) => {
            shadowRefs.current[1] = el;
          }}
          className="studymate-char-shadow"
        />
        <div
          ref={(el) => {
            flipRefs.current[1] = el;
          }}
          className="studymate-minigame-flip"
        >
          <div className="studymate-char-stride studymate-char-stride-2">
            <svg
              viewBox="0 0 28 28"
              className="w-[20px] h-[20px] overflow-visible drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
            >
              <defs>
                <radialGradient id={mochiGradId} cx="34%" cy="30%" r="72%">
                  <stop offset="0%" stopColor="#FFFBF4" />
                  <stop offset="48%" stopColor="#F4D3A8" />
                  <stop offset="100%" stopColor="#B88148" />
                </radialGradient>
              </defs>
              <ellipse cx="10.2" cy="24.2" rx="2.6" ry="1.8" fill="#8C1736" className="char-leg-b" />
              <ellipse cx="14" cy="15.5" rx="8.4" ry="7.6" fill={`url(#${mochiGradId})`} stroke="#FFF0D8" strokeWidth="0.7" />
              <path d="M7.5 9.2 L14 6.2 L20.5 9.2 L14 11.4 Z" fill="#A61D42" stroke="#F2D2A9" strokeWidth="0.75" />
              <line x1="18.6" y1="9.6" x2="19.6" y2="12.5" stroke="#F2D2A9" strokeWidth="1" strokeLinecap="round" />
              <circle cx="12.5" cy="15.2" r="1.25" fill="#250914" />
              <circle cx="17.3" cy="15.2" r="1.25" fill="#250914" />
              <circle cx="12.9" cy="14.7" r="0.45" fill="#FFFFFF" />
              <circle cx="17.7" cy="14.7" r="0.45" fill="#FFFFFF" />
              <ellipse cx="10.3" cy="17.2" rx="1.4" ry="0.8" fill="rgba(214,62,98,0.48)" />
              <ellipse cx="19.1" cy="17.2" rx="1.4" ry="0.8" fill="rgba(214,62,98,0.48)" />
              <ellipse cx="17" cy="24.2" rx="2.7" ry="1.8" fill="#B82348" className="char-leg-a" />
            </svg>
          </div>
        </div>
      </div>

      {/* Character 3: Bramble — Velvet-Berry Mini Fox Buddy */}
      <div
        ref={(el) => {
          carrierRefs.current[2] = el;
        }}
        className="studymate-minigame-carrier"
      >
        <div
          ref={(el) => {
            shadowRefs.current[2] = el;
          }}
          className="studymate-char-shadow"
        />
        <div
          ref={(el) => {
            flipRefs.current[2] = el;
          }}
          className="studymate-minigame-flip"
        >
          <div className="studymate-char-stride studymate-char-stride-3">
            <svg
              viewBox="0 0 28 28"
              className="w-[20px] h-[20px] overflow-visible drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
            >
              <defs>
                <radialGradient id={foxGradId} cx="35%" cy="30%" r="72%">
                  <stop offset="0%" stopColor="#FF9BB2" />
                  <stop offset="50%" stopColor="#C92E55" />
                  <stop offset="100%" stopColor="#5D0D24" />
                </radialGradient>
              </defs>
              <path
                d="M7.2 19.8 C3.5 19.5, 3 15.2, 6.2 14.5 C8.2 14.2, 9 17.5, 8.6 19.8 Z"
                fill="#F2D2A9"
                className="char-arm-swing"
              />
              <path d="M9.2 9.8 L8 4.4 L12.4 7.8 Z" fill="#8E1637" stroke="#F2D2A9" strokeWidth="0.65" />
              <path d="M15.8 7.8 L19.8 4.4 L18.8 9.8 Z" fill="#B82348" stroke="#F2D2A9" strokeWidth="0.65" />
              <rect x="9.6" y="21.5" width="3.4" height="4" rx="1.7" fill="#6F0F2A" className="char-leg-b" />
              <ellipse cx="14" cy="15.2" rx="7.6" ry="7.2" fill={`url(#${foxGradId})`} stroke="#F2D2A9" strokeWidth="0.75" />
              <ellipse cx="16.4" cy="17.8" rx="4.2" ry="2.7" fill="#FFF3E6" />
              <circle cx="18.2" cy="16.8" r="0.95" fill="#250914" />
              <circle cx="12.8" cy="13.8" r="1.2" fill="#FFF7EE" />
              <circle cx="17.2" cy="13.8" r="1.2" fill="#FFF7EE" />
              <circle cx="13.1" cy="13.8" r="0.65" fill="#1F0712" />
              <circle cx="17.5" cy="13.8" r="0.65" fill="#1F0712" />
              <rect x="15.2" y="21.5" width="3.6" height="4" rx="1.8" fill="#F2D2A9" className="char-leg-a" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
});
