import { memo, useEffect, useId, useState } from 'react';
import type { RobotMood } from '../types';

interface RobotMascotProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  mood?: RobotMood;
  idlePlayCycle?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<RobotMascotProps['size']>, string> = {
  xs: 'w-10 h-10 p-1',
  sm: 'w-14 h-14 p-1.5',
  md: 'w-32 h-32 sm:w-40 sm:h-40 p-2',
  lg: 'w-56 h-56 sm:w-72 sm:h-72 p-2.5',
};

const MOOD_BODY_CLASS: Record<RobotMood, string> = {
  idle: 'robot-float',
  greeting: 'robot-mood-greeting',
  listening: 'robot-mood-listening',
  thinking: 'robot-mood-thinking',
  speaking: 'robot-mood-speaking',
  happy: 'robot-mood-happy',
  excited: 'robot-mood-excited',
  walking: 'robot-mood-walking',
  dancing: 'robot-mood-dancing',
};

/**
 * Purely visual animated StudyMate AI robot mascot rendered in burgundy,
 * crimson, and champagne-gold. Supports expressive mood states synchronized
 * with voice, chat, and welcome interactions while staying pointer-events-none.
 */
export const RobotMascot = memo(function RobotMascot({
  size = 'md',
  mood = 'idle',
  idlePlayCycle = true,
  className = '',
}: RobotMascotProps) {
  const uid = useId().replace(/:/g, '');
  const [ambientMood, setAmbientMood] = useState<RobotMood>('idle');

  // When idle and ambient cycle is enabled, occasionally wave, walk, or dance playfully
  useEffect(() => {
    if (!idlePlayCycle || mood !== 'idle') {
      setAmbientMood('idle');
      return;
    }

    const sequence: RobotMood[] = ['idle', 'dancing', 'idle', 'walking', 'happy', 'idle'];
    let idx = 0;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      idx = (idx + 1) % sequence.length;
      setAmbientMood(sequence[idx]);
    }, 4200);

    return () => window.clearInterval(timer);
  }, [mood, idlePlayCycle]);

  const effectiveMood: RobotMood = mood === 'idle' ? ambientMood : mood;
  const isSpeaking = effectiveMood === 'speaking';
  const isListening = effectiveMood === 'listening';
  const isThinking = effectiveMood === 'thinking';
  const isGreeting = effectiveMood === 'greeting' || effectiveMood === 'excited';
  const isHappy = effectiveMood === 'happy' || effectiveMood === 'greeting' || effectiveMood === 'excited';
  const isMoving = effectiveMood === 'walking' || effectiveMood === 'dancing';

  const haloGradId = `haloGrad-${uid}`;
  const shellGradId = `botShell-${uid}`;
  const goldGradId = `botGold-${uid}`;
  const crimsonGradId = `botCrimson-${uid}`;
  const visorGradId = `botVisor-${uid}`;

  return (
    <div
      aria-hidden="true"
      data-robot-mood={effectiveMood}
      className={`relative inline-flex items-center justify-center rounded-full studymate-mascot-aura select-none pointer-events-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {/* Subtle rotating champagne-gold orbital accent ring */}
      <svg
        viewBox="0 0 200 200"
        className={`absolute inset-0 w-full h-full opacity-80 ${
          isThinking || isListening || isSpeaking
            ? 'robot-halo-ring-fast'
            : 'robot-halo-ring'
        }`}
        fill="none"
      >
        <circle
          cx="100"
          cy="100"
          r="94"
          stroke={`url(#${haloGradId})`}
          strokeWidth={isListening || isSpeaking ? '2.2' : '1.5'}
          strokeDasharray={isListening ? '12 8' : '18 14 6 14'}
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id={haloGradId} x1="0" y1="0" x2="200" y2="200" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F2D2A9" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#C82850" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#FCEBD7" stopOpacity="0.9" />
          </linearGradient>
        </defs>
      </svg>

      {/* Inner deep burgundy stage + floating vector robot */}
      <div className="relative w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#2A0B18] via-[#1B0711] to-[#11040B] border border-[#F2D2A9]/30 flex items-center justify-center shadow-inner">
        {/* Ambient radial crimson-gold spotlight behind mascot */}
        <div
          className="absolute inset-0 opacity-85 transition-opacity duration-300"
          style={{
            background: isListening
              ? 'radial-gradient(circle at 50% 42%, rgba(255, 110, 146, 0.36) 0%, rgba(164, 28, 62, 0.45) 50%, transparent 78%)'
              : isSpeaking
              ? 'radial-gradient(circle at 50% 42%, rgba(242, 210, 169, 0.36) 0%, rgba(184, 35, 72, 0.42) 50%, transparent 78%)'
              : 'radial-gradient(circle at 50% 42%, rgba(242, 210, 169, 0.22) 0%, rgba(164, 28, 62, 0.35) 48%, transparent 78%)',
          }}
        />

        <svg
          viewBox="0 0 180 184"
          className={`relative w-[86%] h-[86%] ${MOOD_BODY_CLASS[effectiveMood]} drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]`}
          fill="none"
        >
          <defs>
            <linearGradient id={shellGradId} x1="40" y1="30" x2="140" y2="155" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF7F0" />
              <stop offset="55%" stopColor="#F2DFD5" />
              <stop offset="100%" stopColor="#D7B8B0" />
            </linearGradient>
            <linearGradient id={goldGradId} x1="40" y1="20" x2="145" y2="145" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCEBD7" />
              <stop offset="50%" stopColor="#E5B887" />
              <stop offset="100%" stopColor="#C48852" />
            </linearGradient>
            <linearGradient id={crimsonGradId} x1="50" y1="80" x2="130" y2="155" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#C82850" />
              <stop offset="100%" stopColor="#741029" />
            </linearGradient>
            <linearGradient id={visorGradId} x1="54" y1="54" x2="126" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#260A18" />
              <stop offset="100%" stopColor="#12040B" />
            </linearGradient>
          </defs>

          {/* Soft hover shadow beneath bot */}
          <ellipse cx="90" cy="166" rx="34" ry="6" fill="#090206" fillOpacity="0.58" />

          {/* Listening acoustic ripples around headphone pods */}
          {isListening && (
            <g>
              <circle cx="40" cy="74" r="14" stroke="#F2D2A9" strokeWidth="1.5" className="robot-ear-ripple" />
              <circle cx="140" cy="74" r="14" stroke="#F2D2A9" strokeWidth="1.5" className="robot-ear-ripple" />
            </g>
          )}

          {/* Expressive sparkles for greeting/excited/happy states */}
          {(isGreeting || effectiveMood === 'dancing') && (
            <g>
              <path
                d="M28 40 L30.5 34 L33 40 L39 42.5 L33 45 L30.5 51 L28 45 L22 42.5 Z"
                fill="#FCEBD7"
                className="robot-antenna-fast"
              />
              <circle cx="152" cy="44" r="2.8" fill="#F2D2A9" className="robot-antenna" />
            </g>
          )}

          {/* Animated Head Assembly (tilts attentively when listening or idle) */}
          <g className={isListening ? 'robot-head-listening' : 'robot-head-idle'}>
            {/* Antenna stem & glowing champagne beacon */}
            <line
              x1="90"
              y1="24"
              x2="90"
              y2="39"
              stroke={`url(#${goldGradId})`}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle
              cx="90"
              cy="20"
              r="6"
              fill={`url(#${goldGradId})`}
              className={isThinking || isListening ? 'robot-antenna-fast' : 'robot-antenna'}
            />
            <circle
              cx="90"
              cy="20"
              r="11"
              fill={isListening ? '#FF7597' : '#F2D2A9'}
              fillOpacity="0.28"
              className={isThinking || isListening ? 'robot-antenna-fast' : 'robot-antenna'}
            />

            {/* Ear / Headphone Caps */}
            <rect
              x="38"
              y="61"
              width="12"
              height="26"
              rx="6"
              fill={`url(#${crimsonGradId})`}
              stroke="#F2D2A9"
              strokeWidth="1.5"
            />
            <rect
              x="130"
              y="61"
              width="12"
              height="26"
              rx="6"
              fill={`url(#${crimsonGradId})`}
              stroke="#F2D2A9"
              strokeWidth="1.5"
            />

            {/* Head Shell */}
            <rect
              x="47"
              y="38"
              width="86"
              height="64"
              rx="28"
              fill={`url(#${shellGradId})`}
              stroke={`url(#${goldGradId})`}
              strokeWidth="2.5"
            />

            {/* Visor Screen */}
            <rect
              x="56"
              y="50"
              width="68"
              height="40"
              rx="18"
              fill={`url(#${visorGradId})`}
              stroke="rgba(242,210,169,0.38)"
              strokeWidth="1.2"
            />

            {/* Visor Glass Glint */}
            <path
              d="M64 56 C76 53, 98 53, 112 56"
              stroke="#FCEBD7"
              strokeOpacity="0.28"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Expressive Eyes based on mood */}
            {isHappy ? (
              <g>
                <path
                  d="M68 72 Q75.5 63 83 72"
                  stroke="#FCEBD7"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M97 72 Q104.5 63 112 72"
                  stroke="#FCEBD7"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </g>
            ) : (
              <g className={isThinking ? 'robot-eye-thinking' : ''}>
                <rect
                  x="70"
                  y="63"
                  width="11"
                  height={isListening ? '15' : '13'}
                  rx="5.5"
                  fill={`url(#${goldGradId})`}
                  className={isThinking ? '' : 'robot-eye'}
                />
                <rect
                  x="99"
                  y="63"
                  width="11"
                  height={isListening ? '15' : '13'}
                  rx="5.5"
                  fill={`url(#${goldGradId})`}
                  className={isThinking ? '' : 'robot-eye'}
                />
                <circle cx="73.5" cy="67" r="2" fill="#FFFFFF" fillOpacity="0.92" />
                <circle cx="102.5" cy="67" r="2" fill="#FFFFFF" fillOpacity="0.92" />
              </g>
            )}

            {/* Mouth / Speaking Equalizer */}
            {isSpeaking ? (
              <g>
                <rect x="77" y="79" width="3.5" height="7" rx="1.7" fill="#F2D2A9" className="robot-speak-bar" style={{ animationDelay: '0ms' }} />
                <rect x="83" y="78" width="3.5" height="9" rx="1.7" fill="#FCEBD7" className="robot-speak-bar" style={{ animationDelay: '90ms' }} />
                <rect x="89" y="77" width="3.5" height="10" rx="1.7" fill="#F2D2A9" className="robot-speak-bar" style={{ animationDelay: '180ms' }} />
                <rect x="95" y="78" width="3.5" height="9" rx="1.7" fill="#FCEBD7" className="robot-speak-bar" style={{ animationDelay: '110ms' }} />
                <rect x="101" y="79" width="3.5" height="7" rx="1.7" fill="#F2D2A9" className="robot-speak-bar" style={{ animationDelay: '40ms' }} />
              </g>
            ) : isThinking ? (
              <g>
                <circle cx="83" cy="82" r="1.8" fill="#F2D2A9" opacity="0.9" />
                <circle cx="90" cy="82" r="1.8" fill="#FCEBD7" opacity="0.9" />
                <circle cx="97" cy="82" r="1.8" fill="#F2D2A9" opacity="0.9" />
              </g>
            ) : (
              <path
                d={isHappy ? 'M80 79 Q90 88 100 79' : 'M83 80 Q90 86 97 80'}
                stroke="#F2D2A9"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            )}
          </g>

          {/* Neck Collar */}
          <rect x="77" y="100" width="26" height="8" rx="4" fill={`url(#${goldGradId})`} />

          {/* Left Waving / Greeting Arm */}
          <g className={isGreeting ? 'robot-arm-greeting' : 'robot-arm-wave'}>
            <rect
              x="31"
              y="108"
              width="15"
              height="30"
              rx="7.5"
              fill={`url(#${shellGradId})`}
              stroke={`url(#${goldGradId})`}
              strokeWidth="2"
            />
            <circle cx="38.5" cy="113" r="3" fill={`url(#${crimsonGradId})`} />
          </g>

          {/* Right Arm */}
          <g className={effectiveMood === 'dancing' ? 'robot-arm-wave' : ''}>
            <rect
              x="134"
              y="112"
              width="15"
              height="30"
              rx="7.5"
              fill={`url(#${shellGradId})`}
              stroke={`url(#${goldGradId})`}
              strokeWidth="2"
            />
            <circle cx="141.5" cy="117" r="3" fill={`url(#${crimsonGradId})`} />
          </g>

          {/* Torso */}
          <rect
            x="52"
            y="107"
            width="76"
            height="44"
            rx="20"
            fill={`url(#${shellGradId})`}
            stroke={`url(#${goldGradId})`}
            strokeWidth="2.5"
          />

          {/* Cute Boots / Hover Pads (animate stride when walking or dancing) */}
          <rect
            x="66"
            y="151"
            width="16"
            height="10"
            rx="5"
            fill={`url(#${crimsonGradId})`}
            stroke="#F2D2A9"
            strokeWidth="1.4"
            className={isMoving ? 'char-leg-b' : ''}
          />
          <rect
            x="98"
            y="151"
            width="16"
            height="10"
            rx="5"
            fill={`url(#${crimsonGradId})`}
            stroke="#F2D2A9"
            strokeWidth="1.4"
            className={isMoving ? 'char-leg-a' : ''}
          />

          {/* Crimson Chest Emblem */}
          <rect
            x="66"
            y="117"
            width="48"
            height="24"
            rx="12"
            fill={`url(#${crimsonGradId})`}
            stroke="#F2D2A9"
            strokeWidth="1.5"
          />
          <circle
            cx="80"
            cy="129"
            r="3"
            fill={isListening ? '#FF9EB5' : '#FCEBD7'}
          />
          <rect
            x="88"
            y="127"
            width="18"
            height="4"
            rx="2"
            fill="#F2D2A9"
            fillOpacity="0.9"
          />
        </svg>
      </div>
    </div>
  );
});
