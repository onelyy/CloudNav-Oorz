import React from 'react';
import Icon from './Icon';

/**
 * 统一的「链接图标」渲染（2026-11-15 加）
 *
 * icon 字段仍然是一个字符串，兼容三种写法：
 *   1. `lucide:Bot#3b82f6`  内置图标 + 主题色（新功能，选内置图标时写入）
 *   2. `https://…` / `data:…`  图片地址（原有行为，包含上传的 base64）
 *   3. 空 → 用标题首字母 + 按标题哈希取色（比原来的灰块好认）
 */
interface LinkIconProps {
  icon?: string;
  /** 标题，用首字母兜底、也参与取色 */
  title?: string;
  size?: number;
  className?: string;
}

/** 12 个主题色，够用又不花哨 */
export const ICON_COLORS = [
  '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316',
  '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#0ea5e9', '#64748b',
];

const colorOf = (seed: string) => {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return ICON_COLORS[h % ICON_COLORS.length];
};

export const isLucideIcon = (v?: string): boolean => !!v && v.startsWith('lucide:');

export const parseLucideIcon = (v: string): { name: string; color?: string } => {
  const body = v.slice('lucide:'.length);
  const [name, color] = body.split('#');
  return { name: name || 'Link', color: color ? `#${color}` : undefined };
};

export const buildLucideIcon = (name: string, color?: string): string =>
  `lucide:${name}${color ? `#${color.replace('#', '')}` : ''}`;

const LinkIcon: React.FC<LinkIconProps> = ({ icon, title = '', size = 20, className = '' }) => {
  if (isLucideIcon(icon)) {
    const { name, color } = parseLucideIcon(icon as string);
    return (
      <span
        className={`inline-flex items-center justify-center ${className}`}
        style={{ color: color || colorOf(title || name), width: size, height: size }}
      >
        <Icon name={name} size={Math.round(size * 0.9)} />
      </span>
    );
  }

  if (icon) {
    return (
      <img
        src={icon}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className={className}
        style={{ width: size, height: size, objectFit: 'contain' }}
      />
    );
  }

  const ch = (title.trim().charAt(0) || '?').toUpperCase();
  return (
    <span
      className={`inline-flex items-center justify-center font-bold text-white ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(4, Math.round(size * 0.25)),
        background: colorOf(title),
        fontSize: Math.round(size * 0.55),
        lineHeight: 1,
      }}
    >
      {ch}
    </span>
  );
};

export default LinkIcon;
