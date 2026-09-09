import Image from 'next/image';
import Link from 'next/link';
import { BRAND_NAME, LOGO_SRC } from '@/lib/constants';

type LogoProps = {
  size?: 'nav' | 'auth' | 'footer';
  className?: string;
};

const sizes = {
  nav: { height: 36, width: 132 },
  auth: { height: 44, width: 162 },
  footer: { height: 40, width: 147 },
};

export function Logo({ size = 'nav', className = '' }: LogoProps) {
  const dim = sizes[size];
  return (
    <Link href="/" className={`logo-link ${className}`.trim()}>
      <Image
        src={LOGO_SRC}
        alt={BRAND_NAME}
        width={dim.width}
        height={dim.height}
        className="logo-image"
        style={{ height: dim.height, width: 'auto' }}
        priority={size === 'nav'}
      />
    </Link>
  );
}
