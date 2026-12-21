export interface PlatformBadgeDefinition {
  key: string;
  label: string;
  shortLabel: string;
  icon: string;
  iconType?: 'text' | 'playstation' | 'xbox' | 'nintendo' | 'pc' | 'steam' | 'apple' | 'linux' | 'ios' | 'android' | 'web';
  className: string;
}

const PLATFORM_BADGES: PlatformBadgeDefinition[] = [
  { key: 'playstation-5', label: 'PlayStation 5', shortLabel: 'PS5', icon: 'playstation', iconType: 'playstation', className: 'border-[#2f6bff]/30 bg-[#11204d] text-[#8db1ff]' },
  { key: 'playstation-4', label: 'PlayStation 4', shortLabel: 'PS4', icon: 'playstation', iconType: 'playstation', className: 'border-[#2f6bff]/30 bg-[#11204d] text-[#8db1ff]' },
  { key: 'playstation-3', label: 'PlayStation 3', shortLabel: 'PS3', icon: 'playstation', iconType: 'playstation', className: 'border-[#2f6bff]/30 bg-[#11204d] text-[#8db1ff]' },
  { key: 'playstation-2', label: 'PlayStation 2', shortLabel: 'PS2', icon: 'playstation', iconType: 'playstation', className: 'border-[#2f6bff]/30 bg-[#11204d] text-[#8db1ff]' },
  { key: 'playstation-vita', label: 'PlayStation Vita', shortLabel: 'Vita', icon: 'playstation', iconType: 'playstation', className: 'border-[#2f6bff]/30 bg-[#11204d] text-[#8db1ff]' },
  { key: 'psp', label: 'PSP', shortLabel: 'PSP', icon: 'playstation', iconType: 'playstation', className: 'border-[#2f6bff]/30 bg-[#11204d] text-[#8db1ff]' },
  { key: 'xbox-series', label: 'Xbox Series X|S', shortLabel: 'XSX', icon: 'xbox', iconType: 'xbox', className: 'border-[#3cb371]/30 bg-[#10281a] text-[#86ebb1]' },
  { key: 'xbox-one', label: 'Xbox One', shortLabel: 'XB1', icon: 'xbox', iconType: 'xbox', className: 'border-[#3cb371]/30 bg-[#10281a] text-[#86ebb1]' },
  { key: 'xbox-360', label: 'Xbox 360', shortLabel: '360', icon: 'xbox', iconType: 'xbox', className: 'border-[#3cb371]/30 bg-[#10281a] text-[#86ebb1]' },
  { key: 'xbox', label: 'Xbox', shortLabel: 'Xbox', icon: 'xbox', iconType: 'xbox', className: 'border-[#3cb371]/30 bg-[#10281a] text-[#86ebb1]' },
  { key: 'nintendo-switch-2', label: 'Nintendo Switch 2', shortLabel: 'SW2', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#ff6257]/30 bg-[#3a1714] text-[#ffb1aa]' },
  { key: 'nintendo-switch', label: 'Nintendo Switch', shortLabel: 'Switch', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#ff6257]/30 bg-[#3a1714] text-[#ffb1aa]' },
  { key: 'wii-u', label: 'Wii U', shortLabel: 'Wii U', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#52b7ff]/30 bg-[#102437] text-[#9bdcff]' },
  { key: 'wii', label: 'Wii', shortLabel: 'Wii', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#52b7ff]/30 bg-[#102437] text-[#9bdcff]' },
  { key: 'gamecube', label: 'GameCube', shortLabel: 'GC', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#7d6dff]/30 bg-[#19163e] text-[#c3bcff]' },
  { key: 'nintendo-3ds', label: 'Nintendo 3DS', shortLabel: '3DS', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#ff6257]/30 bg-[#3a1714] text-[#ffb1aa]' },
  { key: 'nintendo-ds', label: 'Nintendo DS', shortLabel: 'DS', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#ff6257]/30 bg-[#3a1714] text-[#ffb1aa]' },
  { key: 'game-boy-advance', label: 'Game Boy Advance', shortLabel: 'GBA', icon: 'nintendo', iconType: 'nintendo', className: 'border-[#7d6dff]/30 bg-[#19163e] text-[#c3bcff]' },
  { key: 'pc', label: 'PC', shortLabel: 'PC', icon: 'pc', iconType: 'pc', className: 'border-white/10 bg-[#1b1f2b] text-[#d7deef]' },
  { key: 'steam', label: 'Steam', shortLabel: 'Steam', icon: 'steam', iconType: 'steam', className: 'border-[#6aa7ff]/30 bg-[#132139] text-[#afcdff]' },
  { key: 'mac', label: 'macOS', shortLabel: 'Mac', icon: 'apple', iconType: 'apple', className: 'border-white/10 bg-[#252933] text-[#d9dde5]' },
  { key: 'linux', label: 'Linux', shortLabel: 'Linux', icon: 'linux', iconType: 'linux', className: 'border-[#ffd36b]/30 bg-[#382b11] text-[#ffe29e]' },
  { key: 'ios', label: 'iOS', shortLabel: 'iOS', icon: 'ios', iconType: 'ios', className: 'border-white/10 bg-[#252933] text-[#d9dde5]' },
  { key: 'android', label: 'Android', shortLabel: 'Android', icon: 'android', iconType: 'android', className: 'border-[#74db6e]/30 bg-[#142b12] text-[#b8ffb3]' },
  { key: 'web', label: 'Web', shortLabel: 'Web', icon: 'web', iconType: 'web', className: 'border-[#58d4d0]/30 bg-[#112b2b] text-[#9ef2ef]' }
];

function normalizePlatformName(platform: string) {
  return platform.trim().toLowerCase();
}

export function getPlatformBadge(platform: string): PlatformBadgeDefinition {
  const normalized = normalizePlatformName(platform);

  if (normalized.includes('playstation 5') || normalized === 'ps5') return PLATFORM_BADGES[0];
  if (normalized.includes('playstation 4') || normalized === 'ps4') return PLATFORM_BADGES[1];
  if (normalized.includes('playstation 3') || normalized === 'ps3') return PLATFORM_BADGES[2];
  if (normalized.includes('playstation 2') || normalized === 'ps2') return PLATFORM_BADGES[3];
  if (normalized.includes('playstation vita') || normalized.includes('ps vita')) return PLATFORM_BADGES[4];
  if (normalized === 'psp') return PLATFORM_BADGES[5];
  if (normalized.includes('xbox series')) return PLATFORM_BADGES[6];
  if (normalized.includes('xbox one')) return PLATFORM_BADGES[7];
  if (normalized.includes('xbox 360')) return PLATFORM_BADGES[8];
  if (normalized === 'xbox') return PLATFORM_BADGES[9];
  if (normalized.includes('switch 2')) return PLATFORM_BADGES[10];
  if (normalized.includes('nintendo switch') || normalized === 'switch') return PLATFORM_BADGES[11];
  if (normalized.includes('wii u')) return PLATFORM_BADGES[12];
  if (normalized === 'wii') return PLATFORM_BADGES[13];
  if (normalized.includes('gamecube')) return PLATFORM_BADGES[14];
  if (normalized.includes('3ds')) return PLATFORM_BADGES[15];
  if (normalized.includes('nintendo ds') || normalized === 'ds') return PLATFORM_BADGES[16];
  if (normalized.includes('game boy advance') || normalized === 'gba') return PLATFORM_BADGES[17];
  if (normalized.includes('steam')) return PLATFORM_BADGES[19];
  if (normalized.includes('windows') || normalized === 'pc' || normalized.includes('dos')) return PLATFORM_BADGES[18];
  if (normalized.includes('mac') || normalized.includes('os x')) return PLATFORM_BADGES[20];
  if (normalized.includes('linux')) return PLATFORM_BADGES[21];
  if (normalized === 'ios') return PLATFORM_BADGES[22];
  if (normalized === 'android') return PLATFORM_BADGES[23];
  if (normalized.includes('web') || normalized.includes('browser')) return PLATFORM_BADGES[24];

  return {
    key: normalized.replace(/[^a-z0-9]+/g, '-'),
    label: platform,
    shortLabel: platform.length > 10 ? platform.slice(0, 10) : platform,
    icon: 'G',
    className: 'border-white/10 bg-[#20232d] text-[#d6dbea]'
  };
}
