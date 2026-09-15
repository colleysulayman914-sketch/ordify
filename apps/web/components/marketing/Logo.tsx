import Image from 'next/image';
import Link from 'next/link';
import { BRAND_NAME, LOGO_SRC, LOGO_WHITE_SRC } from '@/lib/constants';

type LogoProps = {
  size?: 'nav' | 'auth' | 'footer' | 'sidebar';
  className?: string;
};

const sizes = {
  nav: { height: 36, width: 132 },
  auth: { height: 44, width: 162 },
  footer: { height: 40, width: 147 },
  sidebar: { height: 48, width: 180 },
};

export function Logo({ size = 'nav', className = '' }: LogoProps) {
  const dim = sizes[size];
  const src = size === 'sidebar' ? LOGO_WHITE_SRC : LOGO_SRC;
  return (
    <Link href="/" className={`logo-link ${className}`.trim()}>
      <Image
        src={src}
        alt={BRAND_NAME}
        width={dim.width}
        height={dim.height}
        className="logo-image"
        style={{ height: dim.height, width: 'auto' }}
        priority={size === 'nav' || size === 'sidebar'}
      />
    </Link>
  );
}
