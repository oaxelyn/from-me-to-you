import type { Ref } from 'react';
import { useEffect, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { playBloomSound, playTapSound } from '../lib/sound';

type FlowerSpecies =
  | 'roseBlush'
  | 'rosePeach'
  | 'roseLavender'
  | 'tulipWhite'
  | 'tulipPink'
  | 'tulipOrange'
  | 'tulipLavender'
  | 'lisianthusWhite'
  | 'lisianthusPurple'
  | 'gerberaYellow'
  | 'sunflower'
  | 'lilyWhite'
  | 'staticePurple';

type FillerKind =
  | 'eucalyptusLeaves'
  | 'freshEucalyptus'
  | 'silverDollarEucalyptus'
  | 'babysBreath'
  | 'chamomile'
  | 'pinkWax'
  | 'solidago'
  | 'whiteStock';

interface FlowerPlacement {
  species: FlowerSpecies;
  x: number;
  y: number;
  scale: number;
  rotate: number;
  delayMs: number;
  layer: 'back' | 'mid' | 'front';
  stemEndX?: number;
}

interface FillerPlacement {
  kind: FillerKind;
  x: number;
  y: number;
  scale: number;
  rotate: number;
  delayMs: number;
}

interface BouquetRecipe {
  key: 'marco' | 'miya' | 'rebel' | 'miki' | 'sauth';
  subtitle: string;
  wrapOuter: string;
  wrapInner: string;
  wrapFold: string;
  ribbonColor: string;
  ribbonDeep: string;
  ingredients: string[];
  fillers: FillerPlacement[];
  flowers: FlowerPlacement[];
}

const BOUQUET_RECIPES: Record<BouquetRecipe['key'], BouquetRecipe> = {
  marco: {
    key: 'marco',
    subtitle: 'kalem, lembut, klasik — dirangkai khusus buat Marco',
    wrapOuter: '#E8DDC9',
    wrapInner: '#FBF8F2',
    wrapFold: '#D4B996',
    ribbonColor: '#80664F',
    ribbonDeep: '#5C4735',
    ingredients: [
      '3 blush pink roses',
      '2 white tulips',
      '2 white lisianthus',
      "baby's breath",
      'eucalyptus leaves',
    ],
    fillers: [
      { kind: 'eucalyptusLeaves', x: 112, y: 266, scale: 1.04, rotate: -34, delayMs: 120 },
      { kind: 'eucalyptusLeaves', x: 348, y: 264, scale: 1.02, rotate: 32, delayMs: 180 },
      { kind: 'eucalyptusLeaves', x: 224, y: 158, scale: 0.92, rotate: -8, delayMs: 220 },
      { kind: 'babysBreath', x: 138, y: 182, scale: 0.96, rotate: -22, delayMs: 280 },
      { kind: 'babysBreath', x: 322, y: 184, scale: 0.96, rotate: 20, delayMs: 340 },
      { kind: 'babysBreath', x: 232, y: 256, scale: 0.85, rotate: 6, delayMs: 380 },
    ],
    flowers: [
      // 2 white tulips
      { species: 'tulipWhite', x: 162, y: 148, scale: 0.96, rotate: -18, delayMs: 420, layer: 'back' },
      { species: 'tulipWhite', x: 298, y: 152, scale: 0.96, rotate: 18, delayMs: 520, layer: 'back' },
      // 2 white lisianthus
      { species: 'lisianthusWhite', x: 132, y: 226, scale: 0.94, rotate: -22, delayMs: 620, layer: 'mid' },
      { species: 'lisianthusWhite', x: 328, y: 228, scale: 0.94, rotate: 22, delayMs: 720, layer: 'mid' },
      // 3 blush pink roses (focal trio)
      { species: 'roseBlush', x: 230, y: 178, scale: 1.08, rotate: -4, delayMs: 840, layer: 'front' },
      { species: 'roseBlush', x: 182, y: 242, scale: 1.0, rotate: -14, delayMs: 960, layer: 'front' },
      { species: 'roseBlush', x: 280, y: 242, scale: 1.0, rotate: 14, delayMs: 1080, layer: 'front' },
    ],
  },

  miya: {
    key: 'miya',
    subtitle: 'cerah, manis, rame warnanya — khusus buat Miya',
    wrapOuter: '#ECE1CE',
    wrapInner: '#FBF8F2',
    wrapFold: '#DEC9AA',
    ribbonColor: '#A67C52',
    ribbonDeep: '#80664F',
    ingredients: [
      '3 pink tulips',
      '2 yellow gerbera daisies',
      '2 peach roses',
      'white chamomile',
      'pink wax flowers',
    ],
    fillers: [
      { kind: 'pinkWax', x: 112, y: 238, scale: 1.0, rotate: -32, delayMs: 140 },
      { kind: 'pinkWax', x: 348, y: 236, scale: 1.0, rotate: 30, delayMs: 200 },
      { kind: 'chamomile', x: 142, y: 168, scale: 0.94, rotate: -18, delayMs: 260 },
      { kind: 'chamomile', x: 318, y: 170, scale: 0.94, rotate: 18, delayMs: 320 },
      { kind: 'chamomile', x: 230, y: 262, scale: 0.88, rotate: 4, delayMs: 380 },
    ],
    flowers: [
      // 3 pink tulips
      { species: 'tulipPink', x: 230, y: 126, scale: 1.0, rotate: 0, delayMs: 420, layer: 'back' },
      { species: 'tulipPink', x: 158, y: 162, scale: 0.94, rotate: -20, delayMs: 520, layer: 'back' },
      { species: 'tulipPink', x: 304, y: 164, scale: 0.94, rotate: 20, delayMs: 620, layer: 'back' },
      // 2 yellow gerbera daisies
      { species: 'gerberaYellow', x: 140, y: 232, scale: 0.98, rotate: -14, delayMs: 740, layer: 'mid' },
      { species: 'gerberaYellow', x: 320, y: 232, scale: 0.98, rotate: 14, delayMs: 850, layer: 'mid' },
      // 2 peach roses
      { species: 'rosePeach', x: 196, y: 220, scale: 1.04, rotate: -8, delayMs: 970, layer: 'front' },
      { species: 'rosePeach', x: 266, y: 224, scale: 1.02, rotate: 10, delayMs: 1080, layer: 'front' },
    ],
  },

  rebel: {
    key: 'rebel',
    subtitle: 'paling cerah & rame energinya — lu bgt sih ini rebel',
    wrapOuter: '#E6D8C0',
    wrapInner: '#FBF8F2',
    wrapFold: '#D4B996',
    ribbonColor: '#80664F',
    ribbonDeep: '#5C4735',
    ingredients: [
      '3 yellow gerbera daisies',
      '2 orange tulips',
      '2 sunflowers',
      'white chamomile',
      'solidago',
    ],
    fillers: [
      { kind: 'solidago', x: 106, y: 234, scale: 1.05, rotate: -34, delayMs: 130 },
      { kind: 'solidago', x: 354, y: 234, scale: 1.05, rotate: 34, delayMs: 190 },
      { kind: 'solidago', x: 230, y: 134, scale: 0.95, rotate: 2, delayMs: 250 },
      { kind: 'chamomile', x: 144, y: 172, scale: 0.94, rotate: -20, delayMs: 310 },
      { kind: 'chamomile', x: 318, y: 174, scale: 0.94, rotate: 20, delayMs: 370 },
    ],
    flowers: [
      // 2 orange tulips
      { species: 'tulipOrange', x: 170, y: 146, scale: 0.98, rotate: -18, delayMs: 440, layer: 'back' },
      { species: 'tulipOrange', x: 292, y: 146, scale: 0.98, rotate: 18, delayMs: 540, layer: 'back' },
      // 2 sunflowers
      { species: 'sunflower', x: 176, y: 212, scale: 1.05, rotate: -10, delayMs: 660, layer: 'mid' },
      { species: 'sunflower', x: 284, y: 212, scale: 1.05, rotate: 10, delayMs: 780, layer: 'mid' },
      // 3 yellow gerbera daisies
      { species: 'gerberaYellow', x: 230, y: 172, scale: 0.94, rotate: 0, delayMs: 900, layer: 'front' },
      { species: 'gerberaYellow', x: 134, y: 254, scale: 0.9, rotate: -18, delayMs: 1000, layer: 'front' },
      { species: 'gerberaYellow', x: 324, y: 254, scale: 0.9, rotate: 18, delayMs: 1100, layer: 'front' },
    ],
  },

  miki: {
    key: 'miki',
    subtitle: 'kalem tapi manis nuansa ungu-putih — pas buat Miki',
    wrapOuter: '#E7DEC9',
    wrapInner: '#FBF8F2',
    wrapFold: '#CFC4A9',
    ribbonColor: '#77785C',
    ribbonDeep: '#585942',
    ingredients: [
      '3 white lisianthus',
      '2 lavender tulips',
      '2 purple statice',
      'white stock flowers',
      'silver dollar eucalyptus',
    ],
    fillers: [
      { kind: 'silverDollarEucalyptus', x: 108, y: 264, scale: 1.05, rotate: -34, delayMs: 120 },
      { kind: 'silverDollarEucalyptus', x: 352, y: 262, scale: 1.05, rotate: 34, delayMs: 180 },
      { kind: 'whiteStock', x: 184, y: 146, scale: 0.96, rotate: -14, delayMs: 250 },
      { kind: 'whiteStock', x: 278, y: 146, scale: 0.96, rotate: 14, delayMs: 310 },
      { kind: 'silverDollarEucalyptus', x: 230, y: 268, scale: 0.88, rotate: 4, delayMs: 360 },
    ],
    flowers: [
      // 2 lavender tulips
      { species: 'tulipLavender', x: 146, y: 170, scale: 0.98, rotate: -22, delayMs: 440, layer: 'back' },
      { species: 'tulipLavender', x: 314, y: 170, scale: 0.98, rotate: 22, delayMs: 540, layer: 'back' },
      // 2 purple statice
      { species: 'staticePurple', x: 126, y: 232, scale: 1.0, rotate: -20, delayMs: 650, layer: 'mid' },
      { species: 'staticePurple', x: 334, y: 232, scale: 1.0, rotate: 20, delayMs: 750, layer: 'mid' },
      // 3 white lisianthus
      { species: 'lisianthusWhite', x: 230, y: 162, scale: 1.06, rotate: 0, delayMs: 870, layer: 'front' },
      { species: 'lisianthusWhite', x: 184, y: 238, scale: 1.0, rotate: -12, delayMs: 980, layer: 'front' },
      { species: 'lisianthusWhite', x: 276, y: 238, scale: 1.0, rotate: 12, delayMs: 1090, layer: 'front' },
    ],
  },

  sauth: {
    key: 'sauth',
    subtitle: 'ungu manis + lily putih biar ga bete mulu — khusus buat Sauth',
    wrapOuter: '#E9DFCC',
    wrapInner: '#FBF8F2',
    wrapFold: '#D6C4A4',
    ribbonColor: '#80664F',
    ribbonDeep: '#5C4735',
    ingredients: [
      '3 lavender roses',
      '2 white lilies',
      '2 purple lisianthus',
      "baby's breath",
      'fresh eucalyptus leaves',
    ],
    fillers: [
      { kind: 'freshEucalyptus', x: 110, y: 264, scale: 1.06, rotate: -34, delayMs: 120 },
      { kind: 'freshEucalyptus', x: 350, y: 264, scale: 1.06, rotate: 34, delayMs: 180 },
      { kind: 'freshEucalyptus', x: 230, y: 148, scale: 0.94, rotate: -4, delayMs: 240 },
      { kind: 'babysBreath', x: 142, y: 178, scale: 0.95, rotate: -20, delayMs: 300 },
      { kind: 'babysBreath', x: 318, y: 178, scale: 0.95, rotate: 20, delayMs: 360 },
    ],
    flowers: [
      // 2 white lilies
      { species: 'lilyWhite', x: 158, y: 162, scale: 1.02, rotate: -18, delayMs: 440, layer: 'back' },
      { species: 'lilyWhite', x: 304, y: 162, scale: 1.02, rotate: 18, delayMs: 560, layer: 'back' },
      // 2 purple lisianthus
      { species: 'lisianthusPurple', x: 134, y: 232, scale: 0.96, rotate: -18, delayMs: 680, layer: 'mid' },
      { species: 'lisianthusPurple', x: 326, y: 232, scale: 0.96, rotate: 18, delayMs: 790, layer: 'mid' },
      // 3 lavender roses
      { species: 'roseLavender', x: 230, y: 180, scale: 1.08, rotate: 0, delayMs: 910, layer: 'front' },
      { species: 'roseLavender', x: 182, y: 244, scale: 1.0, rotate: -14, delayMs: 1020, layer: 'front' },
      { species: 'roseLavender', x: 278, y: 244, scale: 1.0, rotate: 14, delayMs: 1120, layer: 'front' },
    ],
  },
};

function getRecipeForProfile(profileId: number, profileName: string): BouquetRecipe {
  const normalized = profileName.trim().toLowerCase();
  if (normalized.includes('marco') || profileId === 1) return BOUQUET_RECIPES.marco;
  if (normalized.includes('miya') || profileId === 2) return BOUQUET_RECIPES.miya;
  if (normalized.includes('rebel') || profileId === 3) return BOUQUET_RECIPES.rebel;
  if (normalized.includes('miki') || profileId === 4) return BOUQUET_RECIPES.miki;
  if (normalized.includes('sauth') || profileId === 5) return BOUQUET_RECIPES.sauth;
  if (normalized.includes('kaleo') || profileId === 6) {
    return {
      ...BOUQUET_RECIPES.miki,
      subtitle: 'hangat & tulus — dirangkai khusus buat Kaleo',
    };
  }
  if (normalized.includes('sebas') || normalized.includes('dey') || profileId === 7) {
    return {
      ...BOUQUET_RECIPES.marco,
      subtitle: 'tenang & lapang — dirangkai khusus buat Dey',
    };
  }
  if (normalized.includes('sandiego') || profileId === 8) {
    return {
      ...BOUQUET_RECIPES.sauth,
      subtitle: 'ceria & selalu dikenang — dirangkai khusus buat Sandiego',
    };
  }
  return {
    ...BOUQUET_RECIPES.marco,
    subtitle: `dirangkai khusus buat ${profileName}`,
  };
}

export function getBouquetRecipeInfo(profileId: number, profileName: string): {
  subtitle: string;
  ingredients: string[];
} {
  const r = getRecipeForProfile(profileId, profileName);
  return { subtitle: r.subtitle, ingredients: r.ingredients };
}

function RoseArtwork({
  outer,
  mid,
  inner,
  stroke,
  delayMs,
}: {
  outer: string;
  mid: string;
  inner: string;
  stroke: string;
  delayMs: number;
}) {
  return (
    <g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse
            key={deg}
            cx="0"
            cy="-16"
            rx="16"
            ry="13"
            transform={`rotate(${deg})`}
            fill={outer}
            stroke={stroke}
            strokeWidth="1.15"
          />
        ))}
      </g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs + 110}ms` }}
      >
        {[30, 120, 210, 300].map((deg) => (
          <ellipse
            key={deg}
            cx="0"
            cy="-10"
            rx="12.5"
            ry="10"
            transform={`rotate(${deg})`}
            fill={mid}
            stroke={stroke}
            strokeWidth="1.05"
          />
        ))}
      </g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs + 200}ms` }}
      >
        <circle cx="0" cy="0" r="10.5" fill={inner} stroke={stroke} strokeWidth="1" />
        <path
          d="M-5.5 -1 C-5.5 -5.5 0 -7 4 -4.5 C7.5 -2 6 4.5 1 5.5 C-3 6 -5.5 2 -3.5 -1.5 C-1.5 -4.5 2.5 -2.5 1.5 1"
          fill="none"
          stroke={stroke}
          strokeWidth="1.15"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function TulipArtwork({
  main,
  shade,
  highlight,
  stroke,
  delayMs,
}: {
  main: string;
  shade: string;
  highlight: string;
  stroke: string;
  delayMs: number;
}) {
  return (
    <g>
      {/* Green calyx & top stem */}
      <path d="M0 15 L0 29" stroke="#6E8F72" strokeWidth="3.2" strokeLinecap="round" />
      <path
        d="M-7 17 C-3 13 3 13 7 17 C3 22 -3 22 -7 17 Z"
        fill="#7DA081"
        stroke="#4F6B52"
        strokeWidth="0.9"
      />
      {/* Left & Right cupped petals */}
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        <path
          d="M-2 17 C-19 14 -21 -8 -11 -22 C-5 -15 -1 -4 -1 17 Z"
          fill={shade}
          stroke={stroke}
          strokeWidth="1.15"
        />
        <path
          d="M2 17 C19 14 21 -8 11 -22 C5 -15 1 -4 1 17 Z"
          fill={shade}
          stroke={stroke}
          strokeWidth="1.15"
        />
      </g>
      {/* Center plump tulip cup */}
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs + 100}ms` }}
      >
        <path
          d="M0 18 C-13 17 -14 -7 0 -24 C14 -7 13 17 0 18 Z"
          fill={main}
          stroke={stroke}
          strokeWidth="1.2"
        />
        <path
          d="M-4 -10 C-2 -15 0 -17 2 -14"
          fill="none"
          stroke={highlight}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function LisianthusArtwork({
  outer,
  inner,
  stroke,
  delayMs,
}: {
  outer: string;
  inner: string;
  stroke: string;
  delayMs: number;
}) {
  return (
    <g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <path
            key={deg}
            d="M0 0 C-11 -9 -14 -23 -3 -26 C1 -24 4 -27 8 -23 C14 -16 9 -6 0 0 Z"
            transform={`rotate(${deg})`}
            fill={outer}
            stroke={stroke}
            strokeWidth="1.1"
          />
        ))}
      </g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs + 110}ms` }}
      >
        {[30, 102, 174, 246, 318].map((deg) => (
          <path
            key={deg}
            d="M0 0 C-8 -6 -10 -16 0 -18 C10 -16 8 -6 0 0 Z"
            transform={`rotate(${deg})`}
            fill={inner}
            stroke={stroke}
            strokeWidth="0.95"
          />
        ))}
        <circle cx="0" cy="0" r="5" fill="#C9D68A" stroke="#768A4C" strokeWidth="0.9" />
        <circle cx="0" cy="0" r="2.2" fill="#E8E8A6" />
      </g>
    </g>
  );
}

function GerberaArtwork({ delayMs }: { delayMs: number }) {
  return (
    <g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {Array.from({ length: 16 }).map((_, i) => (
          <ellipse
            key={i}
            cx="0"
            cy="-19"
            rx="4.3"
            ry="12.5"
            transform={`rotate(${i * 22.5})`}
            fill="#F9D95E"
            stroke="#C99B24"
            strokeWidth="0.9"
          />
        ))}
      </g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs + 100}ms` }}
      >
        {Array.from({ length: 12 }).map((_, i) => (
          <ellipse
            key={i}
            cx="0"
            cy="-14"
            rx="3.6"
            ry="9.2"
            transform={`rotate(${i * 30 + 11})`}
            fill="#F2BF35"
            stroke="#BA891A"
            strokeWidth="0.85"
          />
        ))}
      </g>
      <circle cx="0" cy="0" r="8.5" fill="#9E6A26" stroke="#6E4414" strokeWidth="1" />
      <circle cx="0" cy="0" r="5" fill="#D59A3A" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <circle
          key={deg}
          cx={Math.cos((deg * Math.PI) / 180) * 6}
          cy={Math.sin((deg * Math.PI) / 180) * 6}
          r="0.9"
          fill="#FCE58D"
        />
      ))}
    </g>
  );
}

function SunflowerArtwork({ delayMs }: { delayMs: number }) {
  return (
    <g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {Array.from({ length: 16 }).map((_, i) => (
          <path
            key={i}
            d="M0 -8 C-4.2 -16 -3.8 -28 0 -33 C3.8 -28 4.2 -16 0 -8 Z"
            transform={`rotate(${i * 22.5})`}
            fill="#F7C73B"
            stroke="#BF8A16"
            strokeWidth="0.9"
          />
        ))}
      </g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs + 100}ms` }}
      >
        {Array.from({ length: 14 }).map((_, i) => (
          <path
            key={i}
            d="M0 -7 C-3.6 -14 -3.2 -23 0 -27 C3.2 -23 3.6 -14 0 -7 Z"
            transform={`rotate(${i * (360 / 14) + 12})`}
            fill="#ECA824"
            stroke="#B67A12"
            strokeWidth="0.8"
          />
        ))}
      </g>
      <circle cx="0" cy="0" r="12.5" fill="#4E3122" stroke="#362015" strokeWidth="1.2" />
      <circle cx="0" cy="0" r="8.5" fill="#63402C" />
      {Array.from({ length: 9 }).map((_, i) => {
        const angle = i * 2.39996;
        const r = 2.2 * Math.sqrt(i + 1);
        return (
          <circle
            key={i}
            cx={Math.cos(angle) * r}
            cy={Math.sin(angle) * r}
            r="1.1"
            fill="#D49A3E"
          />
        );
      })}
    </g>
  );
}

function WhiteLilyArtwork({ delayMs }: { delayMs: number }) {
  return (
    <g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <path
              d="M0 0 C-7.5 -9 -8.5 -23 0 -30 C8.5 -23 7.5 -9 0 0 Z"
              fill="#FDFBFF"
              stroke="#B49EC9"
              strokeWidth="1.1"
            />
            <path d="M0 -4 L0 -20" stroke="#D5DF9C" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        ))}
      </g>
      <g
        className="bouquet-petal-layer"
        style={{ animationDelay: `${delayMs + 130}ms` }}
      >
        {[15, 75, 135, 195, 255, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <path
              d="M0 0 C-1.5 -5 1 -9 0 -12"
              fill="none"
              stroke="#84A265"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            <ellipse cx="0" cy="-12.5" rx="2.1" ry="1.1" fill="#E39D3B" />
          </g>
        ))}
        <circle cx="0" cy="0" r="3" fill="#BBD088" />
      </g>
    </g>
  );
}

function PurpleStaticeArtwork({ delayMs }: { delayMs: number }) {
  const clusters = [
    { cx: 0, cy: -14 },
    { cx: -11, cy: -7 },
    { cx: 11, cy: -8 },
    { cx: -7, cy: 4 },
    { cx: 8, cy: 4 },
    { cx: 0, cy: -2 },
  ];
  return (
    <g>
      <path d="M0 24 L0 -6 M0 6 L-10 -5 M0 4 L10 -6" stroke="#6E8D70" strokeWidth="2.2" strokeLinecap="round" />
      <g className="bouquet-petal-layer" style={{ animationDelay: `${delayMs}ms` }}>
        {clusters.map((c, idx) => (
          <g key={idx} transform={`translate(${c.cx}, ${c.cy})`}>
            <circle cx="-3" cy="-2" r="4.6" fill="#7D54B2" stroke="#533380" strokeWidth="0.8" />
            <circle cx="3" cy="-1.5" r="4.5" fill="#956BCA" stroke="#533380" strokeWidth="0.8" />
            <circle cx="0" cy="2.5" r="4.4" fill="#B48CE0" stroke="#533380" strokeWidth="0.8" />
            <circle cx="0" cy="-1" r="1.4" fill="#FDFBFF" />
          </g>
        ))}
      </g>
    </g>
  );
}

function renderFlower(species: FlowerSpecies, delayMs: number) {
  switch (species) {
    case 'roseBlush':
      return (
        <RoseArtwork
          outer="#F6C5D3"
          mid="#EE9FB5"
          inner="#E37F9D"
          stroke="#A85C76"
          delayMs={delayMs}
        />
      );
    case 'rosePeach':
      return (
        <RoseArtwork
          outer="#FAD0BC"
          mid="#F4AD8E"
          inner="#E78D69"
          stroke="#A65E42"
          delayMs={delayMs}
        />
      );
    case 'roseLavender':
      return (
        <RoseArtwork
          outer="#D7BEF3"
          mid="#B993E6"
          inner="#986CD1"
          stroke="#643E94"
          delayMs={delayMs}
        />
      );
    case 'tulipWhite':
      return (
        <TulipArtwork
          main="#FDFBFF"
          shade="#EAE3F2"
          highlight="#FFFFFF"
          stroke="#9B8AAE"
          delayMs={delayMs}
        />
      );
    case 'tulipPink':
      return (
        <TulipArtwork
          main="#F494B6"
          shade="#DF739A"
          highlight="#FCE0EA"
          stroke="#9E4869"
          delayMs={delayMs}
        />
      );
    case 'tulipOrange':
      return (
        <TulipArtwork
          main="#F59652"
          shade="#DE7431"
          highlight="#FFD4B0"
          stroke="#9F4E1C"
          delayMs={delayMs}
        />
      );
    case 'tulipLavender':
      return (
        <TulipArtwork
          main="#BE99EB"
          shade="#9F74D6"
          highlight="#EDE0FC"
          stroke="#623C94"
          delayMs={delayMs}
        />
      );
    case 'lisianthusWhite':
      return (
        <LisianthusArtwork
          outer="#FDFBFF"
          inner="#EFEAF7"
          stroke="#9B8BAE"
          delayMs={delayMs}
        />
      );
    case 'lisianthusPurple':
      return (
        <LisianthusArtwork
          outer="#A577DC"
          inner="#C7A6EE"
          stroke="#59358A"
          delayMs={delayMs}
        />
      );
    case 'gerberaYellow':
      return <GerberaArtwork delayMs={delayMs} />;
    case 'sunflower':
      return <SunflowerArtwork delayMs={delayMs} />;
    case 'lilyWhite':
      return <WhiteLilyArtwork delayMs={delayMs} />;
    case 'staticePurple':
      return <PurpleStaticeArtwork delayMs={delayMs} />;
  }
}

function renderFiller(kind: FillerKind) {
  switch (kind) {
    case 'eucalyptusLeaves':
    case 'freshEucalyptus': {
      const leafMain = kind === 'freshEucalyptus' ? '#79A47D' : '#85AA8C';
      const leafAlt = kind === 'freshEucalyptus' ? '#92BA95' : '#9DC0A3';
      const stemStroke = '#597C5E';
      return (
        <g>
          <path d="M0 78 Q-2 30 2 -34" stroke={stemStroke} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          {[
            { y: 44, side: -1, rot: -38, fill: leafMain },
            { y: 26, side: 1, rot: 36, fill: leafAlt },
            { y: 8, side: -1, rot: -34, fill: leafAlt },
            { y: -10, side: 1, rot: 32, fill: leafMain },
            { y: -26, side: -1, rot: -26, fill: leafMain },
          ].map((l, idx) => (
            <ellipse
              key={idx}
              cx={l.side * 12}
              cy={l.y}
              rx="11"
              ry="6"
              transform={`rotate(${l.rot} ${l.side * 12} ${l.y})`}
              fill={l.fill}
              stroke={stemStroke}
              strokeWidth="1"
            />
          ))}
          <ellipse cx="2" cy="-41" rx="5.5" ry="9" fill={leafAlt} stroke={stemStroke} strokeWidth="1" />
        </g>
      );
    }

    case 'silverDollarEucalyptus':
      return (
        <g>
          <path d="M0 78 Q3 30 -1 -34" stroke="#64837A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {[
            { x: -11, y: 46, r: 9.5, fill: '#97B5AC' },
            { x: 11, y: 28, r: 9.5, fill: '#ADC8C0' },
            { x: -10, y: 10, r: 8.8, fill: '#A8C2BA' },
            { x: 10, y: -8, r: 8.5, fill: '#92B0A7' },
            { x: -7, y: -24, r: 7.4, fill: '#B5CFC7' },
            { x: 1, y: -38, r: 6.5, fill: '#9FBDB4' },
          ].map((coin, idx) => (
            <circle
              key={idx}
              cx={coin.x}
              cy={coin.y}
              r={coin.r}
              fill={coin.fill}
              stroke="#5A7870"
              strokeWidth="1"
            />
          ))}
        </g>
      );

    case 'babysBreath':
      return (
        <g>
          <path
            d="M0 70 L0 10 M0 32 L-18 -8 M0 26 L18 -12 M-9 10 L-20 4 M9 8 L20 2 M0 12 L-6 -22 M0 12 L8 -20"
            stroke="#7A967D"
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
          />
          {[
            [-18, -8],
            [-22, 4],
            [-7, -23],
            [8, -21],
            [18, -12],
            [21, 2],
            [0, -4],
            [-10, 12],
            [10, 10],
          ].map(([cx, cy], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy})`}>
              <circle cx="-2.2" cy="-1.5" r="2.6" fill="#FDFBFF" stroke="#D5C8E4" strokeWidth="0.7" />
              <circle cx="2.2" cy="-1.5" r="2.6" fill="#FDFBFF" stroke="#D5C8E4" strokeWidth="0.7" />
              <circle cx="0" cy="2" r="2.6" fill="#FDFBFF" stroke="#D5C8E4" strokeWidth="0.7" />
              <circle cx="0" cy="0" r="1.1" fill="#F2DFA6" />
            </g>
          ))}
        </g>
      );

    case 'chamomile':
      return (
        <g>
          <path
            d="M0 72 L0 12 M0 30 L-16 -2 M0 24 L16 -4"
            stroke="#6C8C68"
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
          />
          {[
            [-16, -2, 0.9],
            [16, -4, 0.9],
            [0, -14, 1],
          ].map(([cx, cy, s], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy}) scale(${s})`}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <ellipse
                  key={deg}
                  cx="0"
                  cy="-7.5"
                  rx="2.3"
                  ry="5"
                  transform={`rotate(${deg})`}
                  fill="#FDFBFF"
                  stroke="#CEC2DC"
                  strokeWidth="0.75"
                />
              ))}
              <circle cx="0" cy="0" r="4" fill="#F2C744" stroke="#B7891A" strokeWidth="0.75" />
            </g>
          ))}
        </g>
      );

    case 'pinkWax':
      return (
        <g>
          <path
            d="M0 72 L0 8 M0 36 L-15 6 M0 28 L16 0 M0 16 L-10 -14 M0 14 L11 -16"
            stroke="#6B8B6C"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
          {[
            [-15, 6],
            [16, 0],
            [-10, -14],
            [11, -16],
            [0, -24],
          ].map(([cx, cy], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy})`}>
              {[0, 72, 144, 216, 288].map((deg) => (
                <circle
                  key={deg}
                  cx={Math.cos((deg * Math.PI) / 180) * 4}
                  cy={Math.sin((deg * Math.PI) / 180) * 4}
                  r="3.2"
                  fill="#F7C2D8"
                  stroke="#CE7A9D"
                  strokeWidth="0.7"
                />
              ))}
              <circle cx="0" cy="0" r="2.2" fill="#B84B7A" />
            </g>
          ))}
        </g>
      );

    case 'solidago':
      return (
        <g>
          <path
            d="M0 72 Q2 28 0 -22 M0 30 L-13 -4 M0 22 L13 -6 M0 6 L-9 -16 M0 4 L9 -18"
            stroke="#6C8B5C"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
          {[
            [0, -26],
            [-5, -20],
            [5, -20],
            [-9, -15],
            [9, -15],
            [-13, -6],
            [13, -7],
            [-5, -8],
            [6, -9],
            [0, -13],
            [-15, 2],
            [14, 1],
          ].map(([cx, cy], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy})`}>
              <circle cx="0" cy="0" r="3.6" fill="#F2CE44" stroke="#C49A1C" strokeWidth="0.6" />
              <circle cx="-1.5" cy="-1.2" r="1.4" fill="#FBE57A" />
            </g>
          ))}
        </g>
      );

    case 'whiteStock':
      return (
        <g>
          <path d="M0 72 L0 -32" stroke="#6E8E70" strokeWidth="2.2" strokeLinecap="round" />
          {[
            [0, -34, 0.78],
            [-7, -23, 0.88],
            [7, -21, 0.88],
            [-8, -9, 0.95],
            [8, -7, 0.95],
            [-6, 5, 1],
            [6, 7, 1],
            [0, 14, 0.95],
          ].map(([cx, cy, sc], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy}) scale(${sc})`}>
              {[0, 90, 180, 270].map((deg) => (
                <circle
                  key={deg}
                  cx={Math.cos((deg * Math.PI) / 180) * 3.8}
                  cy={Math.sin((deg * Math.PI) / 180) * 3.8}
                  r="4"
                  fill="#FDFBFF"
                  stroke="#B8A9CB"
                  strokeWidth="0.8"
                />
              ))}
              <circle cx="0" cy="0" r="1.8" fill="#E3E6AC" />
            </g>
          ))}
        </g>
      );
  }
}

export function BouquetIllustration({
  profileId,
  profileName,
  animate = true,
  svgRef,
  className = 'w-full h-auto max-h-[420px] mx-auto overflow-visible',
}: {
  profileId: number;
  profileName: string;
  animate?: boolean;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}) {
  const recipe = getRecipeForProfile(profileId, profileName);
  const backFlowers = recipe.flowers.filter((f) => f.layer === 'back');
  const midFlowers = recipe.flowers.filter((f) => f.layer === 'mid');
  const frontFlowers = recipe.flowers.filter((f) => f.layer === 'front');

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 460 470"
      className={className}
      role="img"
      aria-label={`Buket bunga khusus untuk ${profileName}: ${recipe.ingredients.join(', ')}`}
    >
      <g className={animate ? 'bouquet-sway' : undefined}>
        {/* Soft archival paper halo behind arrangement */}
        <ellipse cx="230" cy="212" rx="164" ry="152" fill="#E8DDC9" opacity="0.6" />

        {/* Back parchment wrapping wings */}
        <path
          d="M230 432 L86 226 L160 198 L230 228 L300 198 L374 226 Z"
          fill={recipe.wrapOuter}
          stroke="#34271F"
          strokeOpacity="0.18"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M230 432 L114 234 L230 206 L346 234 Z"
          fill={recipe.wrapInner}
          stroke="#34271F"
          strokeOpacity="0.14"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Gathered green stems descending into wrapper */}
        {recipe.flowers.map((fl, idx) => (
          <path
            key={`stem-${idx}`}
            d={`M${fl.x} ${fl.y + 8} Q${(fl.x + 230) / 2} 310 ${230 + (fl.x - 230) * 0.08} 415`}
            stroke="#618264"
            strokeWidth="3.4"
            strokeLinecap="round"
            fill="none"
          />
        ))}

        {/* Botanical Fillers & Foliage Sprigs */}
        {recipe.fillers.map((filler, idx) => (
          <g
            key={`filler-${idx}`}
            transform={`translate(${filler.x}, ${filler.y}) rotate(${filler.rotate}) scale(${filler.scale})`}
          >
            <g
              className={animate ? 'bouquet-foliage' : undefined}
              style={animate ? { animationDelay: `${filler.delayMs}ms` } : undefined}
            >
              {renderFiller(filler.kind)}
            </g>
          </g>
        ))}

        {/* Back Layer Main Flowers */}
        {backFlowers.map((fl, idx) => (
          <g
            key={`back-fl-${idx}`}
            transform={`translate(${fl.x}, ${fl.y}) rotate(${fl.rotate}) scale(${fl.scale})`}
          >
            <g
              className={animate ? 'bouquet-flower' : undefined}
              style={animate ? { animationDelay: `${fl.delayMs}ms` } : undefined}
            >
              {renderFlower(fl.species, animate ? fl.delayMs : 0)}
            </g>
          </g>
        ))}

        {/* Mid Layer Main Flowers */}
        {midFlowers.map((fl, idx) => (
          <g
            key={`mid-fl-${idx}`}
            transform={`translate(${fl.x}, ${fl.y}) rotate(${fl.rotate}) scale(${fl.scale})`}
          >
            <g
              className={animate ? 'bouquet-flower' : undefined}
              style={animate ? { animationDelay: `${fl.delayMs}ms` } : undefined}
            >
              {renderFlower(fl.species, animate ? fl.delayMs : 0)}
            </g>
          </g>
        ))}

        {/* Front Layer Focal Flowers */}
        {frontFlowers.map((fl, idx) => (
          <g
            key={`front-fl-${idx}`}
            transform={`translate(${fl.x}, ${fl.y}) rotate(${fl.rotate}) scale(${fl.scale})`}
          >
            <g
              className={animate ? 'bouquet-flower' : undefined}
              style={animate ? { animationDelay: `${fl.delayMs}ms` } : undefined}
            >
              {renderFlower(fl.species, animate ? fl.delayMs : 0)}
            </g>
          </g>
        ))}

        {/* Front Overlapping Wrap Fold */}
        <path
          d="M114 274 L214 316 L230 434 L126 306 Z"
          fill={recipe.wrapFold}
          stroke="#34271F"
          strokeOpacity="0.18"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          d="M346 274 L246 316 L230 434 L334 306 Z"
          fill={recipe.wrapOuter}
          stroke="#34271F"
          strokeOpacity="0.18"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          d="M168 304 L230 330 L292 304 L230 434 Z"
          fill={recipe.wrapInner}
          stroke="#34271F"
          strokeOpacity="0.15"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Satin Ribbon Wrap & Bow */}
        <path
          d="M188 336 Q230 352 272 336 L266 352 Q230 366 194 352 Z"
          fill={recipe.ribbonColor}
          stroke="#34271F"
          strokeOpacity="0.22"
          strokeWidth="1.1"
        />
        {/* Ribbon tails */}
        <path
          d="M225 352 L198 408 L215 404 L228 360 Z"
          fill={recipe.ribbonDeep}
          stroke="#34271F"
          strokeOpacity="0.22"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <path
          d="M235 352 L262 408 L245 404 L232 360 Z"
          fill={recipe.ribbonColor}
          stroke="#34271F"
          strokeOpacity="0.22"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Bow loops */}
        <path
          d="M226 346 C200 326 178 342 190 360 C200 370 218 358 226 349 Z"
          fill={recipe.ribbonColor}
          stroke="#34271F"
          strokeOpacity="0.24"
          strokeWidth="1.2"
        />
        <path
          d="M234 346 C260 326 282 342 270 360 C260 370 242 358 234 349 Z"
          fill={recipe.ribbonColor}
          stroke="#34271F"
          strokeOpacity="0.24"
          strokeWidth="1.2"
        />
        <rect
          x="221"
          y="339"
          width="18"
          height="15"
          rx="5"
          fill={recipe.ribbonDeep}
          stroke="#34271F"
          strokeOpacity="0.26"
          strokeWidth="1.1"
        />
      </g>
    </svg>
  );
}

export function BouquetIntro({
  profileId,
  profileName,
  onContinue,
}: {
  profileId: number;
  profileName: string;
  onContinue: () => void;
}) {
  const [bloomRun, setBloomRun] = useState(0);
  const recipe = getRecipeForProfile(profileId, profileName);

  useEffect(() => {
    playBloomSound();
  }, [bloomRun, recipe.key]);

  function handleReplayBloom() {
    playTapSound();
    setBloomRun((n) => n + 1);
  }

  function handleContinue() {
    playTapSound();
    onContinue();
  }

  return (
    <main className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 md:py-12 flex flex-col items-center text-center">
      <div className="bouquet-stage-in w-full flex flex-col items-center">
        <span className="ds-badge-lime mb-3">Sebelum buka suratnya</span>
        <h1 className="flex flex-wrap items-center justify-center gap-2 mb-2">
          <span className="font-chunky font-extrabold text-3xl sm:text-5xl text-[#171717]">
            Buket Buat
          </span>
          <span className="mix-chip-yellow font-serif-mix italic font-bold text-2xl sm:text-4xl -rotate-1">
            {profileName}
          </span>
        </h1>
        <p className="font-body text-sm sm:text-base text-[#171717]/75 max-w-md mb-6">
          {recipe.subtitle}
        </p>

        {/* Framed Bouquet Stage */}
        <div className="relative w-full max-w-[440px] mx-auto mb-7">
          <div className="bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[24px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] px-3 sm:px-6 pt-5 pb-4">
            <BouquetIllustration
              key={`${recipe.key}-${bloomRun}`}
              profileId={profileId}
              profileName={profileName}
              animate={true}
            />

            <div className="mt-2 pt-3 border-t border-[#171717]/10">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#A3A3A3] mb-1">
                Isi buket lu
              </p>
              <p className="font-body text-xs sm:text-sm text-[#171717]/80 leading-relaxed">
                {recipe.ingredients.join(' · ')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleReplayBloom}
            className="ds-btn-outline inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Mekarin Lagi</span>
          </button>

          <button
            type="button"
            onClick={handleContinue}
            className="ds-btn-primary inline-flex items-center gap-2 min-h-[46px] px-7 py-2.5 cursor-pointer"
          >
            <span>Lanjut Buka Amplop</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  );
}
