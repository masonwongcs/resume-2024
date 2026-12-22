import { Gaegu } from 'next/font/google';

const gaegu = Gaegu({
  subsets: ['latin'],
  weight: '700',
  variable: '--font-gaegu'
});

export default function DaydoodleLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={gaegu.variable}>{children}</div>;
}
