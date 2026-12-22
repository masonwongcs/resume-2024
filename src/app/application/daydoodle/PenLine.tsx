import styles from './page.module.scss';

export function PenLine() {
  return (
    <svg className={styles.line} viewBox="0 0 680 24" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <path
        d="M0 14c60-3 110 3 170 0 14-1 18-10 30-10s14 11 30 11c70 1 120-4 190-2 12 0 16-7 27-7s15 8 28 8c70 1 140-3 205-1"
        stroke="#211f1f"
        strokeWidth="1.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
