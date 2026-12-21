import amber from '@/assets/backgrounds/amber.webp';
import amberThumb from '@/assets/backgrounds/amber-thumb.webp';
import aurora from '@/assets/backgrounds/aurora.webp';
import auroraThumb from '@/assets/backgrounds/aurora-thumb.webp';
import forest from '@/assets/backgrounds/forest.webp';
import forestThumb from '@/assets/backgrounds/forest-thumb.webp';
import nebula from '@/assets/backgrounds/nebula.webp';
import nebulaThumb from '@/assets/backgrounds/nebula-thumb.webp';
import ocean from '@/assets/backgrounds/ocean.webp';
import oceanThumb from '@/assets/backgrounds/ocean-thumb.webp';
import type { BackgroundId } from '../types';

export const backgrounds: Record<BackgroundId, { image: string; thumb: string }> = {
  aurora: { image: aurora, thumb: auroraThumb },
  ocean: { image: ocean, thumb: oceanThumb },
  forest: { image: forest, thumb: forestThumb },
  nebula: { image: nebula, thumb: nebulaThumb },
  amber: { image: amber, thumb: amberThumb },
};
