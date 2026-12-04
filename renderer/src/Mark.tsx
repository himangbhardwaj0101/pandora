export function Mark({ size = 20, color = 'var(--primary-base)' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox='0 0 24 24' aria-hidden='true'>
      <path d='M12 1.5C13 8 16 11 22.5 12C16 13 13 16 12 22.5C11 16 8 13 1.5 12C8 11 11 8 12 1.5Z' fill={color} />
    </svg>
  );
}
