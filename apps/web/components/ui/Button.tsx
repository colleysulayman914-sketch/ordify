import Link from 'next/link';
import type { ReactNode } from 'react';

type ButtonProps = {
  children: ReactNode;
  href?: string;
  variant?: 'primary' | 'outline';
  type?: 'button' | 'submit';
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
};

export function Button({
  children,
  href,
  variant = 'primary',
  type = 'button',
  className = '',
  onClick,
  disabled,
}: ButtonProps) {
  const styles =
    variant === 'primary' ? 'btn-primary' : 'btn-outline';

  if (href !== undefined) {
    return (
      <Link href={href} className={`${styles} ${className}`}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={`${styles} ${className}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
